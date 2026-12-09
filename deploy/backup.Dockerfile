# syntax=docker/dockerfile:1.7
#
# The backup service: hourly PostgreSQL dumps (validated, rotated, restore tested every day), an
# encrypted (age) copy read back from Cloudflare R2, and a daily copy of the storage bucket.
# Built by CI (.github/workflows/release.yml), like the other images:
#   docker build -f deploy/backup.Dockerfile --target backup -t ondify-backup .
# Same PostgreSQL major version as the database service: pg_dump must not be older than it.
FROM postgres:17-alpine AS backup
RUN apk add --no-cache rclone age && mkdir /backups && chown 1000:1000 /backups
COPY --chmod=0755 deploy/backup/backup.sh /usr/local/bin/ondify-backup
# A new named volume takes the owner of /backups above, so the script never runs as root.
USER 1000:1000
ENTRYPOINT ["/usr/local/bin/ondify-backup"]
CMD ["loop"]
