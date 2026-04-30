from sqlalchemy.ext.asyncio import AsyncSession

from app.config.settings import settings
from app.core.enums import AuditAction, UserRole
from app.core.security import (
    ACCESS_TOKEN_TYPE,
    REFRESH_TOKEN_TYPE,
    create_access_token,
    create_refresh_token,
    decode_token,
    hash_password,
    verify_password,
)
from app.exceptions import (
    DuplicateResourceError,
    InvalidCredentialsError,
    UnauthorizedError,
)
from app.models.user import User
from app.repositories.user_repository import UserRepository
from app.schemas.auth import (
    AccessToken,
    LoginRequest,
    RegisterRequest,
    TokenPair,
)
from app.services.audit_log_service import AuditLogService


class AuthService:
    def __init__(self, session: AsyncSession) -> None:
        self.session = session
        self.users = UserRepository(session)
        self.audit = AuditLogService(session)

    async def register(self, payload: RegisterRequest) -> User:
        email = payload.email.lower()
        if await self.users.email_exists(email):
            raise DuplicateResourceError(
                f"User with email {email} already exists"
            )

        # Self-registration cannot grant ADMIN role.
        role = payload.role if payload.role != UserRole.ADMIN else UserRole.STUDENT
        user = await self.users.create(
            email=email,
            hashed_password=hash_password(payload.password),
            first_name=payload.first_name,
            last_name=payload.last_name,
            role=role,
            is_active=True,
            is_verified=False,
        )
        await self.audit.log(
            action=AuditAction.CREATE,
            entity_type="User",
            entity_id=str(user.id),
            actor_id=user.id,
            metadata={"email": user.email, "role": user.role.value},
        )
        await self.session.commit()
        return user

    async def login(self, payload: LoginRequest) -> tuple[User, TokenPair]:
        user = await self.users.get_by_email(payload.email)
        if user is None or not verify_password(payload.password, user.hashed_password):
            raise InvalidCredentialsError()
        if not user.is_active:
            raise UnauthorizedError("User account is disabled")

        tokens = self._issue_tokens(user)

        await self.audit.log(
            action=AuditAction.LOGIN,
            entity_type="User",
            entity_id=str(user.id),
            actor_id=user.id,
        )
        await self.session.commit()
        return user, tokens

    async def refresh(self, refresh_token: str) -> AccessToken:
        from uuid import UUID

        payload = decode_token(refresh_token, expected_type=REFRESH_TOKEN_TYPE)
        try:
            user_id = UUID(payload["sub"])
        except (KeyError, ValueError) as exc:
            raise UnauthorizedError("Invalid refresh token subject") from exc

        user = await self.users.get(user_id)
        if user is None or not user.is_active:
            raise UnauthorizedError("User no longer valid")

        access = create_access_token(subject=str(user.id), role=user.role.value)
        return AccessToken(
            access_token=access,
            expires_in=settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60,
        )

    async def logout(self, user: User) -> None:
        await self.audit.log(
            action=AuditAction.LOGOUT,
            entity_type="User",
            entity_id=str(user.id),
            actor_id=user.id,
        )
        await self.session.commit()

    @staticmethod
    def _issue_tokens(user: User) -> TokenPair:
        access = create_access_token(subject=str(user.id), role=user.role.value)
        refresh = create_refresh_token(subject=str(user.id))
        return TokenPair(
            access_token=access,
            refresh_token=refresh,
            expires_in=settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60,
        )
