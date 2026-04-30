from celery import Celery
from celery.schedules import crontab

from app.config.settings import settings

celery_app = Celery(
    "course_management",
    broker=settings.CELERY_BROKER_URL,
    backend=settings.CELERY_RESULT_BACKEND,
    include=[
        "app.tasks.email_tasks",
        "app.tasks.audit_tasks",
    ],
)

celery_app.conf.update(
    task_serializer="json",
    accept_content=["json"],
    result_serializer="json",
    timezone="UTC",
    enable_utc=True,
    task_acks_late=True,
    task_reject_on_worker_lost=True,
    worker_prefetch_multiplier=1,
    task_track_started=True,
    broker_connection_retry_on_startup=True,
    task_default_retry_delay=60,
    task_max_retries=3,
)

celery_app.conf.beat_schedule = {
    "purge-old-audit-logs-daily": {
        "task": "app.tasks.audit_tasks.purge_old_audit_logs",
        "schedule": crontab(hour=2, minute=0),
        "kwargs": {"days": 365},
    },
}
