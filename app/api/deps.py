from typing import Iterable
from uuid import UUID

from fastapi import Depends, Request
from fastapi.security import OAuth2PasswordBearer
from sqlalchemy.ext.asyncio import AsyncSession

from app.config.database import get_db
from app.config.settings import settings
from app.core.enums import UserRole
from app.core.security import ACCESS_TOKEN_TYPE, decode_token
from app.exceptions import ForbiddenError, UnauthorizedError
from app.models.user import User
from app.repositories.user_repository import UserRepository

oauth2_scheme = OAuth2PasswordBearer(
    tokenUrl=f"{settings.API_V1_PREFIX}/auth/token",
    auto_error=False,
)


async def get_current_user(
    request: Request,
    token: str | None = Depends(oauth2_scheme),
    session: AsyncSession = Depends(get_db),
) -> User:
    if not token:
        raise UnauthorizedError("Missing bearer token")

    payload = decode_token(token, expected_type=ACCESS_TOKEN_TYPE)
    user_id = payload.get("sub")
    if not user_id:
        raise UnauthorizedError("Token missing subject")

    repo = UserRepository(session)
    user = await repo.get(UUID(user_id))
    if user is None:
        raise UnauthorizedError("User no longer exists")
    if not user.is_active:
        raise UnauthorizedError("User account is disabled")

    request.state.current_user_id = str(user.id)
    return user


def require_roles(*allowed: UserRole):
    """Dependency factory for role-based access control."""
    allowed_set: Iterable[UserRole] = set(allowed)

    async def _checker(user: User = Depends(get_current_user)) -> User:
        if user.role not in allowed_set:
            raise ForbiddenError(
                f"Requires role(s): {', '.join(r.value for r in allowed_set)}"
            )
        return user

    return _checker


require_admin = require_roles(UserRole.ADMIN)
require_instructor = require_roles(UserRole.INSTRUCTOR, UserRole.ADMIN)
require_student = require_roles(UserRole.STUDENT, UserRole.INSTRUCTOR, UserRole.ADMIN)
