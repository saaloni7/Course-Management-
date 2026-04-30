from datetime import datetime
from typing import Any, Dict, Optional
from uuid import UUID

from pydantic import BaseModel, ConfigDict, model_validator

from app.core.enums import AuditAction


class AuditLogResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    actor_id: Optional[UUID]
    action: AuditAction
    entity_type: str
    entity_id: Optional[str]
    metadata: Optional[Dict[str, Any]] = None
    ip_address: Optional[str]
    user_agent: Optional[str]
    created_at: datetime

    @model_validator(mode="before")
    @classmethod
    def _from_orm(cls, data: Any) -> Any:
        # The ORM column is `metadata_` (Python identifier), but the API
        # exposes it as `metadata`. Map it on the way out.
        if hasattr(data, "metadata_") and not isinstance(data, dict):
            return {
                "id": data.id,
                "actor_id": data.actor_id,
                "action": data.action,
                "entity_type": data.entity_type,
                "entity_id": data.entity_id,
                "metadata": data.metadata_,
                "ip_address": data.ip_address,
                "user_agent": data.user_agent,
                "created_at": data.created_at,
            }
        return data
