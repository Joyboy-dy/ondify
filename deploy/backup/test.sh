#!/bin/bash
# End-to-end test of the backup image, from the repository root (Docker needed):
#   bash deploy/backup/test.sh
# Starts PostgreSQL 17 and a fake R2 (`rclone serve s3`, holding both the backup bucket and a
# storage bucket), runs every mode, then removes everything. Prints one PASS or FAIL per check.
set -u
export MSYS_NO_PATHCONV=1 # Git Bash on Windows: keep /backups and friends untouched
IMG=ondify-backup-test:local NET=obt VOL=obt-backups
cleanup() { docker rm -f obt-pg obt-s3 obt-busy >/dev/null 2>&1; docker volume rm $VOL >/dev/null 2>&1; docker network rm $NET >/dev/null 2>&1; }
trap 'cleanup; docker rmi $IMG >/dev/null 2>&1' EXIT
cleanup
docker build -q -f deploy/backup.Dockerfile --target backup -t $IMG . >/dev/null || exit 1
docker network create $NET >/dev/null
docker volume create $VOL >/dev/null
docker run -d --name obt-pg --network $NET -e POSTGRES_USER=ondify -e POSTGRES_DB=ondify -e POSTGRES_PASSWORD=pw postgres:17-alpine >/dev/null
docker run -d --name obt-s3 --network $NET -u 0 --entrypoint sh $IMG -c \
  "mkdir -p /data/backups /data/ondify/tracks && echo music > /data/ondify/tracks/a.m4a && rclone serve s3 --auth-key testkey,testsecret123 --addr :9000 /data" >/dev/null
# pg_isready answers during the init restart: wait for a real query.
until docker exec obt-pg psql -U ondify ondify -qAtc 'select 1' >/dev/null 2>&1; do sleep 1; done
sleep 3
sql() { docker exec obt-pg psql -U ondify ondify -qAtc "$1"; }
sql "CREATE EXTENSION unaccent; CREATE TABLE _prisma_migrations(id text, finished_at timestamptz, rolled_back_at timestamptz); INSERT INTO _prisma_migrations VALUES ('a',now(),null); CREATE TABLE track(id int primary key, title text); INSERT INTO track SELECT g, unaccent('Beyoncé ' || g) FROM generate_series(1,5000) g;" >/dev/null || exit 1

KEYS=$(docker run --rm --entrypoint age-keygen $IMG 2>&1)
PUB=$(echo "$KEYS" | grep -o 'age1[0-9a-z]*' | head -n1)
PRIV=$(echo "$KEYS" | grep '^AGE-SECRET-KEY-')
run() {
  docker run --rm -i --network $NET -v $VOL:/backups \
    -e PGHOST=obt-pg -e PGUSER=ondify -e PGDATABASE=ondify -e PGPASSWORD=pw \
    -e ONDIFY_BACKUP_S3_BUCKET=backups -e ONDIFY_BACKUP_S3_ENDPOINT=http://obt-s3:9000 \
    -e ONDIFY_BACKUP_S3_ACCESS_KEY_ID=testkey -e ONDIFY_BACKUP_S3_SECRET_ACCESS_KEY=testsecret123 \
    -e S3_BUCKET=ondify -e S3_ENDPOINT=http://obt-s3:9000 \
    -e S3_ACCESS_KEY_ID=testkey -e S3_SECRET_ACCESS_KEY=testsecret123 \
    "$@"
}
FAILED=0
check() { if [ "$2" = "$3" ]; then echo "PASS $1"; else echo "FAIL $1 (got $2, expected $3)"; FAILED=1; fi; }
wipe_local() { docker run --rm -v $VOL:/backups --entrypoint sh $IMG -c 'rm -f /backups/ondify-*.dump'; }

run $IMG once >/dev/null 2>&1;                                         check "no age key, no plaintext copy" $? 1
run -e ONDIFY_BACKUP_AGE_RECIPIENT=$PUB $IMG once >/dev/null 2>&1;     check "encrypted copy read back" $? 0
docker exec obt-s3 sh -c 'ls /data/backups/postgres/dumps/*.dump.age /data/backups/postgres/monthly/*.dump.age' >/dev/null 2>&1
check "dumps and monthly copies" $? 0
docker exec obt-s3 sh -c 'for f in /data/backups/postgres/*/*.dump.age; do head -c 21 "$f" | grep -qx "age-encryption.org/v1" || exit 1; done' >/dev/null 2>&1
check "every off-site dump encrypted" $? 0
run $IMG verify >/dev/null 2>&1;                                       check "restore test" $? 0
run $IMG health >/dev/null 2>&1;                                       check "unhealthy before the storage copy" $? 1
run $IMG mirror >/dev/null 2>&1;                                       check "storage bucket copy" $? 0
run $IMG health >/dev/null 2>&1;                                       check "healthcheck" $? 0
# Lost inside the storage service, as in real life: removed through S3, so the fake R2 forgets
# it too (a file removed from its disk stays in its listing cache).
run --entrypoint rclone $IMG deletefile ":s3,provider=Other,endpoint='http://obt-s3:9000',access_key_id=testkey,secret_access_key=testsecret123:ondify/tracks/a.m4a" >/dev/null 2>&1
docker exec obt-s3 test -f /data/ondify/tracks/a.m4a;                  check "file lost in storage" $? 1
run $IMG restore-files >/dev/null 2>&1
docker exec obt-s3 test -f /data/ondify/tracks/a.m4a;                  check "files put back" $? 0

name=$(run --entrypoint sh $IMG -c 'ls -1t /backups/ondify-*.dump | head -n1 | xargs basename')
sql "DELETE FROM track WHERE id > 10; CREATE TABLE made_after_the_dump(id int)"
docker run -d --name obt-busy --network $NET -e PGPASSWORD=pw postgres:17-alpine psql -h obt-pg -U ondify ondify -c 'SELECT pg_sleep(60)' >/dev/null
sleep 2
run $IMG restore "$name" >/dev/null 2>&1;                              check "restore refused while connected" $? 1
sql "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE query LIKE '%pg_sleep%' AND pid <> pg_backend_pid()" >/dev/null
sleep 1
run $IMG restore "$name" >/dev/null 2>&1;                              check "restore over the live database" $? 0
check "rows back after restore" "$(sql 'SELECT count(*) FROM track')" 5000
check "table newer than the dump gone" "$(sql "SELECT to_regclass('made_after_the_dump') IS NULL")" t
check "no database left behind" "$(sql "SELECT count(*) FROM pg_database WHERE datname LIKE 'ondify\_%'")" 0
run --entrypoint sh $IMG -c 'ls /backups/before-restore-*.dump' >/dev/null 2>&1
check "state kept before restoring" $? 0

wipe_local
echo garbage | run $IMG fetch latest >/dev/null 2>&1;                  check "fetch refuses a bad key" $? 1
wipe_local
echo "$PRIV" | run $IMG fetch latest >/dev/null 2>&1;                  check "fetch, sha256 and decrypt" $? 0
wipe_local
docker exec obt-s3 sh -c 'f=$(ls /data/backups/postgres/dumps/*.dump.age | tail -1); echo x > "$f"'
echo "$PRIV" | run $IMG fetch latest >/dev/null 2>&1;                  check "fetch detects tampering" $? 1
sql "INSERT INTO _prisma_migrations VALUES ('b',null,null)"
run -e ONDIFY_BACKUP_AGE_RECIPIENT=$PUB $IMG once >/dev/null 2>&1
run $IMG verify >/dev/null 2>&1;                                       check "restore test catches a failed migration" $? 1
check "scratch database removed" "$(sql "SELECT count(*) FROM pg_database WHERE datname LIKE '%restore_check'")" 0
exit $FAILED
