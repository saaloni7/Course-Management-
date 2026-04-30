from typing import Optional, Sequence
from uuid import UUID

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.enums import AuditAction, UserRole
from app.core.security import hash_password
from app.exceptions import DuplicateResourceError
from app.models.user import User
from app.repositories.user_repository import UserRepository
from app.schemas.user import UserCreate, UserUpdate
from app.services.audit_log_service import AuditLogService


class UserService:
    def __init__(self, session: AsyncSession) -> None:
        self.session = session
        self.users = UserRepository(session)
        self.audit = AuditLogService(session)

    async def get(self, user_id: UUID) -> User:
        return await self.users.get_or_404(user_id)

    async def list(
        self,
        *,
        offset: int,
        limit: int,
        role: Optional[UserRole] = None,
    ) -> tuple[Sequence[User], int]:
        if role is not None:
            items = await self.users.list_by_role(role, offset=offset, limit=limit)
            total = await self.users.count_by_role(role)
        else:
            items = await self.users.list(offset=offset, limit=limit)
            total = await self.users.count()
        return items, total

    async def create(self, payload: UserCreate, *, actor_id: UUID) -> User:
        email = payload.email.lower()
        if await self.users.email_exists(email):
            raise DuplicateResourceError(f"User with email {email} already exists")

        user = await self.users.create(
            email=email,
            hashed_password=hash_password(payload.password),
            first_name=payload.first_name,
            last_name=payload.last_name,
            role=payload.role,
            is_active=True,
        )
        await self.audit.log(
            action=AuditAction.CREATE,
            entity_type="User",
            entity_id=str(user.id),
            actor_id=actor_id,
            metadata={"email": user.email, "role": user.role.value},
        )
        await self.session.commit()
        return user

    async def update(
        self, user_id: UUID, payload: UserUpdate, *, actor_id: UUID
    ) -> User:
        user = await self.users.get_or_404(user_id)
        update_data = payload.model_dump(exclude_unset=True)
        if "password" in update_data:
            update_data["hashed_password"] = hash_password(update_data.pop("password"))

        await self.users.update(user, **update_data)
        await self.audit.log(
            action=AuditAction.UPDATE,
            entity_type="User",
            entity_id=str(user.id),
            actor_id=actor_id,
            metadata={"fields": list(update_data.keys())},
        )
        await self.session.commit()
        return user

    async def delete(self, user_id: UUID, *, actor_id: UUID) -> None:
        user = await self.users.get_or_404(user_id)
        await self.users.delete(user)
        await self.audit.log(
            action=AuditAction.DELETE,
            entity_type="User",
            entity_id=str(user_id),
            actor_id=actor_id,
        )
        await self.session.commit()
