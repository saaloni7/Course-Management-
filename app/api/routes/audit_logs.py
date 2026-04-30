from math import ceil
from typing import Optional
from uuid import UUID

from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import require_admin
from app.config.database import get_db
from app.core.enums import AuditAction
from app.repositories.audit_log_repository import AuditLogRepository
from app.schemas.audit_log import AuditLogResponse
from app.schemas.common import PaginatedResponse, PaginationParams

router = APIRouter()


@router.get(
    "",
    response_model=PaginatedResponse[AuditLogResponse],
    summary="List audit log entries (admin only)",
    dependencies=[Depends(require_admin)],
)
async def list_audit_logs(
    params: PaginationParams = Depends(),
    actor_id: Optional[UUID] = Query(default=None),
    action: Optional[AuditAction] = Query(default=None),
    entity_type: Optional[str] = Query(default=None),
    session: AsyncSession = Depends(get_db),
) -> PaginatedResponse[AuditLogResponse]:
    repo = AuditLogRepository(session)
    items = await repo.list_filtered(
        offset=params.offset,
        limit=params.limit,
        actor_id=actor_id,
        action=action,
        entity_type=entity_type,
    )
    total = await repo.count_filtered(
        actor_id=actor_id, action=action, entity_type=entity_type
    )
    return PaginatedResponse[AuditLogResponse](
        items=[AuditLogResponse.model_validate(i) for i in items],
        total=total,
        page=params.page,
        size=params.size,
        pages=max(1, ceil(total / params.size)) if total else 0,
    )
