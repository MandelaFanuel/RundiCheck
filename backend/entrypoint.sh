#!/bin/sh
set -e

: "${DB_HOST:=rundicheck-db}"
: "${DB_PORT:=5432}"
: "${DB_NAME:=rundicheck}"
: "${DB_USER:=postgres}"
: "${DB_PASSWORD:=postgres}"

echo "Waiting for database ${DB_HOST}:${DB_PORT}..."

until PGPASSWORD="$DB_PASSWORD" pg_isready -h "$DB_HOST" -p "$DB_PORT" -U "$DB_USER" -d "$DB_NAME"; do
  echo "Database is unavailable - sleeping"
  sleep 2
done

echo "Database is ready — applying migrations"

python manage.py makemigrations users attendance
python manage.py migrate --noinput
python manage.py collectstatic --noinput

python manage.py shell <<'PY' || true
from django.contrib.auth import get_user_model

User = get_user_model()
admin_email = 'amin@rundinova.gitega.tech'
admin_password = 'RundiNova@:'

admin, created = User.objects.get_or_create(
    username='admin',
    defaults={'email': admin_email, 'first_name': 'Admin'},
)

admin.email = admin_email
admin.first_name = admin.first_name or 'Admin'
admin.is_staff = True
admin.is_superuser = True
admin.is_active = True
admin.set_password(admin_password)
admin.save()

print("Superuser ready: admin / amin@rundinova.gitega.tech")
PY

echo "Starting Daphne ASGI server..."
exec daphne -b 0.0.0.0 -p 8000 rundicheck.asgi:application