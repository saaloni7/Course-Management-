from typing import Any, Dict, Optional
from uuid import UUID

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.enums import AuditAction
from app.repositories.audit_log_repository import AuditLogRepository


class AuditLogService:
    """Persists audit trail entries.

    Service is intentionally light: writes happen in the same transaction as
    the action being audited so audits are never lost or orphaned. For heavy
    pipelines, the Celery `record_audit_event` task can be used instead.
    """

    def __init__(self, session: AsyncSession) -> None:
        self.session = session
        self.repo = AuditLogRepository(session)

    async def log(
        self,
        *,
        action: AuditAction,
        entity_type: str,
        entity_id: Optional[str] = None,
        actor_id: Optional[UUID] = None,
        metadata: Optional[Dict[str, Any]] = None,
        ip_address: Optional[str] = None,
        user_agent: Optional[str] = None,
    ) -> None:
        await self.repo.create(
            actor_id=actor_id,
            action=action,
            entity_type=entity_type,
            entity_id=str(entity_id) if entity_id is not None else None,
            metadata_=metadata,
            ip_address=ip_address,
            user_agent=user_agent,
        )
