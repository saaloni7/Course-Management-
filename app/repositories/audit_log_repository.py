from typing import Optional, Sequence
from uuid import UUID

from sqlalchemy import func, select

from app.core.enums import AuditAction
from app.models.audit_log import AuditLog
from app.repositories.base import BaseRepository


class AuditLogRepository(BaseRepository[AuditLog]):
    model = AuditLog

    async def list_filtered(
        self,
        *,
        offset: int = 0,
        limit: int = 50,
        actor_id: Optional[UUID] = None,
        action: Optional[AuditAction] = None,
        entity_type: Optional[str] = None,
    ) -> Sequence[AuditLog]:
        stmt = select(AuditLog).order_by(AuditLog.created_at.desc())
        if actor_id is not None:
            stmt = stmt.where(AuditLog.actor_id == actor_id)
        if action is not None:
            stmt = stmt.where(AuditLog.action == action)
        if entity_type is not None:
            stmt = stmt.where(AuditLog.entity_type == entity_type)
        stmt = stmt.offset(offset).limit(limit)
        result = await self.session.execute(stmt)
        return result.scalars().all()

    async def count_filtered(
        self,
        *,
        actor_id: Optional[UUID] = None,
        action: Optional[AuditAction] = None,
        entity_type: Optional[str] = None,
    ) -> int:
        stmt = select(func.count()).select_from(AuditLog)
        if actor_id is not None:
            stmt = stmt.where(AuditLog.actor_id == actor_id)
        if action is not None:
            stmt = stmt.where(AuditLog.action == action)
        if entity_type is not None:
            stmt = stmt.where(AuditLog.entity_type == entity_type)
        result = await self.session.execute(stmt)
        return int(result.scalar_one())
