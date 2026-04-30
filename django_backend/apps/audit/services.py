from __future__ import annotations

from typing import Any

from apps.audit.models import AuditAction, AuditLog


class AuditLogService:
    @staticmethod
    def log(
        *,
        actor=None,
        action: str,
        entity_type: str,
        entity_id: str | None = None,
        metadata: dict[str, Any] | None = None,
        ip_address: str | None = None,
        user_agent: str | None = None,
    ) -> AuditLog:
        return AuditLog.objects.create(
            actor=actor if actor and getattr(actor, "is_authenticated", False) else None,
            action=action,
            entity_type=entity_type,
            entity_id=str(entity_id) if entity_id is not None else "",
            metadata=metadata,
            ip_address=ip_address,
            user_agent=(user_agent or "")[:255],
        )

    @staticmethod
    def get_logs(
        *, action: str | None = None, entity_type: str | None = None, actor=None
    ):
        qs = AuditLog.objects.all()
        if action:
            qs = qs.filter(action=AuditAction(action))
        if entity_type:
            qs = qs.filter(entity_type=entity_type)
        if actor is not None:
            qs = qs.filter(actor=actor)
        return qs
