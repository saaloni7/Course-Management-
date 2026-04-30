from django.apps import AppConfig


class GradesConfig(AppConfig):
    default_auto_field = "django.db.models.BigAutoField"
    name = "apps.grades"

    def ready(self) -> None:  # pragma: no cover - import side-effect
        # Register signal handlers for audit + GPA recomputation.
        from apps.grades import signals  # noqa: F401
