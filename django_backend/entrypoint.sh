#!/usr/bin/env bash
set -euo pipefail

echo "==> Generating migrations"
python manage.py makemigrations users courses enrollments assignments submissions grades audit --no-input

echo "==> Applying migrations"
python manage.py migrate --no-input

echo "==> Bootstrapping initial admin"
python manage.py bootstrap_admin || true

echo "==> Collecting static files"
python manage.py collectstatic --no-input || true

echo "==> Starting server"
exec "$@"
