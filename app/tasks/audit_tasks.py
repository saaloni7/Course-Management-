import logging
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, Optional

from celery import shared_task
from sqlalchemy import create_engine, delete
from sqlalchemy.orm import Session, sessionmaker

from app.config.settings import settings
from app.core.enums import AuditAction
from app.models.audit_log import AuditLog

logger = logging.getLogger(__name__)


def _sync_session() -> Session:
    engine = create_engine(settings.SYNC_DATABASE_URL, pool_pre_ping=True)
    return sessionmaker(bind=engine, expire_on_commit=False)()


@shared_task(
    bind=True,
    name="app.tasks.audit_tasks.record_audit_event",
    autoretry_for=(Exception,),
    retry_backoff=True,
    max_retries=3,
)
def record_audit_event(
    self,
    *,
    action: str,
    entity_type: str,
    entity_id: Optional[str] = None,
    actor_id: Optional[str] = None,
    metadata: Optional[Dict[str, Any]] = None,
    ip_address: Optional[str] = None,
    user_agent: Optional[str] = None,
) -> dict:
    """Asynchronous audit-log writer for fire-and-forget logging from
    non-transactional contexts."""
    with _sync_session() as session:
        log = AuditLog(
            actor_id=actor_id,
            action=AuditAction(action),
            entity_type=entity_type,
            entity_id=entity_id,
            metadata_=metadata,
            ip_address=ip_address,
            user_agent=user_agent,
        )
        session.add(log)
        session.commit()
    return {"status": "logged", "action": action, "entity_type": entity_type}


@shared_task(
    bind=True,
    name="app.tasks.audit_tasks.purge_old_audit_logs",
)
def purge_old_audit_logs(self, days: int = 365) -> dict:
    """Periodic cleanup task scheduled by Celery beat."""
    cutoff = datetime.now(timezone.utc) - timedelta(days=days)
    with _sync_session() as session:
        result = session.execute(
            delete(AuditLog).where(AuditLog.created_at < cutoff)
        )
        session.commit()
    deleted = int(result.rowcount or 0)
    logger.info("Purged %d audit logs older than %s", deleted, cutoff.isoformat())
    return {"deleted": deleted, "cutoff": cutoff.isoformat()}
