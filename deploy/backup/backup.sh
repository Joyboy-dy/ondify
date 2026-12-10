#!/bin/sh
# Ondify backups: the PostgreSQL database and a copy of the storage bucket (tracks, images).
#   ondify-backup loop            run forever (see "Schedule" below); the container's command
#   ondify-backup once            one database backup now
#   ondify-backup verify          restore the newest local dump into a scratch database, check it
#   ondify-backup mirror          copy the storage bucket off-site now
#   ondify-backup list            list the off-site dumps
#   ondify-backup fetch <name|latest>
#                                 download an off-site dump into /backups, check its SHA-256 and
#                                 decrypt it with the age private key read on stdin
#   ondify-backup restore <name>  replace the live database with a local dump (api, worker and
#                                 web stopped first); keeps a dump of the current state before
#   ondify-backup restore-files   copy the off-site bucket copy back into the storage bucket
#   ondify-backup keygen          print a new age key pair
#   ondify-backup health          container healthcheck
#
# Schedule (loop): a dump every ONDIFY_BACKUP_INTERVAL_SECONDS (1 h), a restore test and the
# bucket copy once every 24 h.
#
# Local files: /backups/ondify-<UTC timestamp>.dump, written as .partial then renamed only after
# `pg_restore --list` read them. Retention never deletes the newest ONDIFY_BACKUP_KEEP_MIN dumps.
#
# Off-site (Cloudflare R2, enabled by ONDIFY_BACKUP_S3_BUCKET): every dump is encrypted with age
# for ONDIFY_BACKUP_AGE_RECIPIENT (public key; the private key lives only in the password
# manager), uploaded with a .sha256 file, then read back and compared. Retention by the bucket's
# lifecycle rules (docs/deploiement.md):
#   postgres/dumps/       every dump
#   postgres/monthly/     first dump of each UTC month
#   objects/<S3_BUCKET>/  the storage bucket, copied, never deleted
set -eu

DIR=/backups
INTERVAL=${ONDIFY_BACKUP_INTERVAL_SECONDS:-3600}
DAILY=86400
RETENTION_DAYS=${ONDIFY_BACKUP_RETENTION_DAYS:-7}
KEEP_MIN=${ONDIFY_BACKUP_KEEP_MIN:-24}
BUCKET=${ONDIFY_BACKUP_S3_BUCKET:-}
SOURCE_BUCKET=${S3_BUCKET:-}
SCRATCH_DB=ondify_restore_check

log() { echo "[backup] $(date -u +%Y-%m-%dT%H:%M:%SZ) $*"; }

# rclone remotes from the environment (no config file): `offsite:` is the backup bucket,
# `source:` the application's own storage (RustFS, or R2 after a switch), with its S3_* settings.
export RCLONE_CONFIG=/dev/null \
  RCLONE_CONFIG_OFFSITE_TYPE=s3 \
  RCLONE_CONFIG_OFFSITE_PROVIDER=Cloudflare \
  RCLONE_CONFIG_OFFSITE_ENDPOINT="${ONDIFY_BACKUP_S3_ENDPOINT:-}" \
  RCLONE_CONFIG_OFFSITE_ACCESS_KEY_ID="${ONDIFY_BACKUP_S3_ACCESS_KEY_ID:-}" \
  RCLONE_CONFIG_OFFSITE_SECRET_ACCESS_KEY="${ONDIFY_BACKUP_S3_SECRET_ACCESS_KEY:-}" \
  RCLONE_CONFIG_OFFSITE_NO_CHECK_BUCKET=true \
  RCLONE_CONFIG_SOURCE_TYPE=s3 \
  RCLONE_CONFIG_SOURCE_PROVIDER=Other \
  RCLONE_CONFIG_SOURCE_ENDPOINT="${S3_ENDPOINT:-}" \
  RCLONE_CONFIG_SOURCE_REGION="${S3_REGION:-auto}" \
  RCLONE_CONFIG_SOURCE_ACCESS_KEY_ID="${S3_ACCESS_KEY_ID:-}" \
  RCLONE_CONFIG_SOURCE_SECRET_ACCESS_KEY="${S3_SECRET_ACCESS_KEY:-}"

# Optional dead-man switch (healthchecks.io style): GET <url> on success, <url>/fail on failure.
# Never fails the backup itself.
heartbeat() {
  [ -n "${ONDIFY_BACKUP_HEARTBEAT_URL:-}" ] || return 0
  url=$ONDIFY_BACKUP_HEARTBEAT_URL
  [ "$1" = ok ] || url="$url/fail"
  wget -q -T 10 -O /dev/null "$url" 2>/dev/null || log "signal de vie injoignable"
}

require_offsite() {
  [ -n "$BUCKET" ] || { log "ONDIFY_BACKUP_S3_BUCKET non réglé : aucune copie hors serveur"; return 1; }
  [ -n "${ONDIFY_BACKUP_S3_ENDPOINT:-}" ] || { log "ONDIFY_BACKUP_S3_ENDPOINT manquant"; return 1; }
}

# Encrypts $1, uploads it to $2/<name>.age with its SHA-256, then downloads it back and compares:
# the copy only counts once the bucket returns the same bytes.
upload() {
  src=$1 prefix=$2
  name=$(basename "$src").age
  [ -n "${ONDIFY_BACKUP_AGE_RECIPIENT:-}" ] || {
    log "ERREUR : ONDIFY_BACKUP_AGE_RECIPIENT manquant, aucune copie hors serveur en clair"
    return 1
  }
  tmp="$DIR/.upload-$name"
  age -r "$ONDIFY_BACKUP_AGE_RECIPIENT" -o "$tmp" "$src" || { rm -f "$tmp"; return 1; }
  sum=$(sha256sum "$tmp" | cut -d' ' -f1)
  echo "$sum  $name" > "$tmp.sha256"
  remote="offsite:$BUCKET/$prefix/$name"
  if rclone copyto "$tmp" "$remote" && rclone copyto "$tmp.sha256" "$remote.sha256" \
     && [ "$(rclone cat "$remote" | sha256sum | cut -d' ' -f1)" = "$sum" ]; then
    rm -f "$tmp" "$tmp.sha256"
    log "copie hors serveur vérifiée : $prefix/$name"
    return 0
  fi
  rm -f "$tmp" "$tmp.sha256"
  log "ERREUR copie hors serveur : $prefix/$name"
  return 1
}

offsite() {
  [ -n "$BUCKET" ] || return 0
  require_offsite || return 1
  file=$1
  upload "$file" postgres/dumps || return 1
  month=$(date -u +%Y%m)
  if [ "$(cat "$DIR/.last-monthly" 2>/dev/null)" != "$month" ]; then
    upload "$file" postgres/monthly && echo "$month" > "$DIR/.last-monthly" || return 1
  fi
}

# Deletes files matching $1 older than $2 days, always keeping the newest $KEEP_MIN.
prune() {
  ls -1t "$DIR"/$1 2>/dev/null | tail -n +"$((KEEP_MIN + 1))" | while read -r file; do
    if [ -n "$(find "$file" -mtime +"$2" 2>/dev/null)" ]; then
      rm -f -- "$file" && log "supprimée (rétention $2 j) : $(basename "$file")"
    fi
  done
}

# pg_dump into $1, validated before it takes its final name.
dump_to() {
  if pg_dump --format=custom --compress=6 --file="$1.partial" && pg_restore --list "$1.partial" >/dev/null; then
    mv "$1.partial" "$1"
    return 0
  fi
  rm -f "$1.partial"
  return 1
}

backup_once() {
  file="$DIR/ondify-$(date -u +%Y%m%dT%H%M%SZ).dump"
  dump_to "$file" || { log "ERREUR : la sauvegarde a échoué"; return 1; }
  log "sauvegarde OK : $(basename "$file") ($(du -h "$file" | cut -f1))"
  status=0
  offsite "$file" || status=1
  [ "$status" -eq 0 ] && date -u +%s > "$DIR/.last-success"
  prune 'ondify-*.dump' "$RETENTION_DAYS"
  prune 'before-restore-*.dump' "$RETENTION_DAYS"
  return "$status"
}

# Restore test: the newest local dump goes into a scratch database of the same server (never the
# live one), then is checked against the dump itself and the Prisma migrations.
verify() {
  file=$(ls -1t "$DIR"/ondify-*.dump 2>/dev/null | head -n 1)
  [ -n "$file" ] || { log "ERREUR test de restauration : aucune sauvegarde locale"; return 1; }
  name=$(basename "$file")
  psql -X -q -v ON_ERROR_STOP=1 -d postgres -c "DROP DATABASE IF EXISTS $SCRATCH_DB WITH (FORCE)" \
    -c "CREATE DATABASE $SCRATCH_DB" || return 1
  status=0
  if pg_restore --no-owner --single-transaction --exit-on-error --dbname="$SCRATCH_DB" "$file"; then
    expected=$(pg_restore --list "$file" | grep -c ' TABLE DATA ' || true)
    tables=$(psql -X -At -d "$SCRATCH_DB" -c "SELECT count(*) FROM pg_tables WHERE schemaname NOT IN ('pg_catalog','information_schema')")
    migrations=$(psql -X -At -d "$SCRATCH_DB" -c "SELECT count(*) FILTER (WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL) || ' ' || count(*) FILTER (WHERE finished_at IS NULL AND rolled_back_at IS NULL) FROM _prisma_migrations" 2>/dev/null || echo "0 0")
    applied=${migrations% *} failed=${migrations#* }
    if [ "$tables" -ge "$expected" ] && [ "$applied" -gt 0 ] && [ "$failed" -eq 0 ]; then
      log "test de restauration OK : $name ($tables tables, $applied migrations)"
      date -u +%s > "$DIR/.last-verify"
    else
      log "ERREUR test de restauration : $name ($tables/$expected tables, $applied migrations, $failed en échec)"
      status=1
    fi
  else
    log "ERREUR test de restauration : pg_restore a échoué sur $name"
    status=1
  fi
  psql -X -q -d postgres -c "DROP DATABASE IF EXISTS $SCRATCH_DB WITH (FORCE)" || true
  return "$status"
}

# Copies (never deletes) the storage bucket into the backup bucket: a track deleted or replaced
# by mistake stays recoverable. Not encrypted: it holds the music and its images only.
mirror() {
  [ -n "$SOURCE_BUCKET" ] || return 0
  require_offsite || return 1
  if rclone copy --checksum "source:$SOURCE_BUCKET" "offsite:$BUCKET/objects/$SOURCE_BUCKET"; then
    log "copie du stockage OK : $SOURCE_BUCKET"
    date -u +%s > "$DIR/.last-mirror"
    return 0
  fi
  log "ERREUR copie du stockage : $SOURCE_BUCKET"
  return 1
}

restore_files() {
  require_offsite || return 1
  [ -n "$SOURCE_BUCKET" ] || { log "S3_BUCKET manquant"; return 1; }
  rclone mkdir "source:$SOURCE_BUCKET"
  rclone copy --checksum --progress "offsite:$BUCKET/objects/$SOURCE_BUCKET" "source:$SOURCE_BUCKET"
  log "fichiers remis dans le stockage : $SOURCE_BUCKET"
}

fetch() {
  require_offsite || return 1
  want=${1:-latest}
  if [ "$want" = latest ]; then
    want=$(rclone lsf --files-only --include '*.dump.age' "offsite:$BUCKET/postgres/dumps" | sort | tail -n 1)
    [ -n "$want" ] || { log "aucune sauvegarde hors serveur"; return 1; }
  fi
  want=${want%.age}
  prefix=postgres/dumps
  rclone lsf "offsite:$BUCKET/$prefix/$want.age" | grep -q . || prefix=postgres/monthly
  [ -f "$DIR/$want" ] && { log "$DIR/$want existe déjà"; echo "$want"; return 0; }
  key=$(mktemp /tmp/age-key.XXXXXX)
  trap 'rm -f "$key" "$DIR/.fetch-$want.age"' EXIT
  cat > "$key"
  grep -q '^AGE-SECRET-KEY-' "$key" || { log "clé privée age attendue sur l'entrée standard"; return 1; }
  rclone copyto "offsite:$BUCKET/$prefix/$want.age" "$DIR/.fetch-$want.age"
  expected=$(rclone cat "offsite:$BUCKET/$prefix/$want.age.sha256" | cut -d' ' -f1)
  [ "$(sha256sum "$DIR/.fetch-$want.age" | cut -d' ' -f1)" = "$expected" ] \
    || { log "ERREUR : SHA-256 différent, fichier corrompu"; return 1; }
  age -d -i "$key" -o "$DIR/$want.partial" "$DIR/.fetch-$want.age"
  pg_restore --list "$DIR/$want.partial" >/dev/null || { rm -f "$DIR/$want.partial"; log "ERREUR : sauvegarde illisible"; return 1; }
  mv "$DIR/$want.partial" "$DIR/$want"
  log "récupérée et vérifiée : $want"
  echo "$want"
}

# Replaces the live database, so it refuses while the apps are connected, and keeps the current
# state first (local only: an empty database must never become the newest off-site dump).
# The dump goes into a new database that takes the live one's name only once it is complete:
# a failed restore changes nothing, and a table made by a migration newer than the dump is gone
# (left in place, it would stop that migration from running again).
restore() {
  file="$DIR/${1:?nom du fichier dans /backups}"
  [ -f "$file" ] || { log "ERREUR : $file introuvable"; return 1; }
  others=$(psql -X -At -c "SELECT count(*) FROM pg_stat_activity WHERE datname = current_database() AND pid <> pg_backend_pid()")
  [ "$others" -eq 0 ] || {
    log "ERREUR : $others connexion(s) ouvertes. Arrête d'abord api, worker et web (docker compose stop api worker web)."
    return 1
  }
  before="$DIR/before-restore-$(date -u +%Y%m%dT%H%M%SZ).dump"
  dump_to "$before" || { log "ERREUR : impossible de garder l'état actuel, rien n'est restauré"; return 1; }
  log "état actuel gardé : $(basename "$before")"
  fresh="${PGDATABASE}_restoring" old="${PGDATABASE}_replaced"
  admin() { psql -X -q -v ON_ERROR_STOP=1 -d postgres "$@"; }
  admin -c "DROP DATABASE IF EXISTS \"$fresh\" WITH (FORCE)" \
    -c "DROP DATABASE IF EXISTS \"$old\" WITH (FORCE)" -c "CREATE DATABASE \"$fresh\"" || return 1
  if ! pg_restore --no-owner --single-transaction --exit-on-error --dbname="$fresh" "$file" \
     || ! admin --single-transaction -c "ALTER DATABASE \"$PGDATABASE\" RENAME TO \"$old\"" \
          -c "ALTER DATABASE \"$fresh\" RENAME TO \"$PGDATABASE\""; then
    admin -c "DROP DATABASE IF EXISTS \"$fresh\" WITH (FORCE)" || true
    log "ERREUR : restauration impossible depuis $(basename "$file"), la base n'a pas changé"
    return 1
  fi
  admin -c "DROP DATABASE \"$old\"" || log "l'ancienne base reste sous le nom $old : à supprimer à la main"
  log "base restaurée depuis $(basename "$file") ; relance les services (docker compose up -d)"
}

# True when the timestamp file $1 is older than $2 seconds.
due() {
  last=$(cat "$DIR/$1" 2>/dev/null || echo 0)
  [ $(( $(date -u +%s) - last )) -ge "$2" ]
}

case "${1:-loop}" in
  once) backup_once ;;
  verify) verify ;;
  mirror) mirror ;;
  list) require_offsite && rclone lsl "offsite:$BUCKET/postgres" ;;
  fetch) fetch "${2:-latest}" ;;
  restore) restore "${2:-}" ;;
  restore-files) restore_files ;;
  keygen) age-keygen 2>&1 ;;
  health)
    # Healthy when the last complete backup is younger than two intervals, and the last restore
    # test and the last storage copy (when there is one to make) younger than two days.
    due .last-success $((INTERVAL * 2)) && exit 1
    due .last-verify $((DAILY * 2)) && exit 1
    if [ -n "$BUCKET" ] && [ -n "$SOURCE_BUCKET" ] && due .last-mirror $((DAILY * 2)); then exit 1; fi
    exit 0 ;;
  loop)
    log "démarrage : une sauvegarde toutes les ${INTERVAL}s, rétention locale ${RETENTION_DAYS} j (au moins ${KEEP_MIN} fichiers), hors serveur : ${BUCKET:-non réglé}"
    while true; do
      ok=ok
      backup_once || ok=fail
      if due .last-verify "$DAILY"; then verify || ok=fail; fi
      if [ -n "$BUCKET" ] && [ -n "$SOURCE_BUCKET" ] && due .last-mirror "$DAILY"; then mirror || ok=fail; fi
      heartbeat "$ok"
      sleep "$INTERVAL"
    done ;;
  *) echo "usage: ondify-backup [loop|once|verify|mirror|list|fetch <nom|latest>|restore <nom>|restore-files|keygen|health]" >&2; exit 2 ;;
esac
