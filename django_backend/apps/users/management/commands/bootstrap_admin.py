from django.conf import settings
from django.core.management.base import BaseCommand

from apps.users.models import User, UserRole


class Command(BaseCommand):
    help = "Create the initial admin user from settings if it doesn't exist."

    def handle(self, *args, **options):
        email = settings.INITIAL_ADMIN_EMAIL.lower()
        if User.objects.filter(email=email).exists():
            self.stdout.write(self.style.WARNING(f"Admin {email} already exists."))
            return
        user = User.objects.create_superuser(
            email=email,
            password=settings.INITIAL_ADMIN_PASSWORD,
            first_name=settings.INITIAL_ADMIN_FIRST_NAME,
            last_name=settings.INITIAL_ADMIN_LAST_NAME,
            role=UserRole.ADMIN,
        )
        self.stdout.write(self.style.SUCCESS(f"Created admin {user.email} ({user.id})"))
