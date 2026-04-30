from math import ceil
from typing import Optional
from uuid import UUID

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user, require_admin
from app.config.database import get_db
from app.core.enums import UserRole
from app.exceptions import ForbiddenError
from app.models.user import User
from app.schemas.common import MessageResponse, PaginatedResponse, PaginationParams
from app.schemas.user import UserCreate, UserResponse, UserUpdate
from app.services.user_service import UserService

router = APIRouter()


@router.get(
    "",
    response_model=PaginatedResponse[UserResponse],
    summary="List users (admin can list anyone; instructors may list students only)",
)
async def list_users(
    params: PaginationParams = Depends(),
    role: Optional[UserRole] = Query(default=None),
    current_user: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_db),
) -> PaginatedResponse[UserResponse]:
    if current_user.role != UserRole.ADMIN:
        if current_user.role == UserRole.INSTRUCTOR and role == UserRole.STUDENT:
            pass  # instructors may browse the student directory
        else:
            raise ForbiddenError("You may not list users")
    service = UserService(session)
    items, total = await service.list(
        offset=params.offset, limit=params.limit, role=role
    )
    return PaginatedResponse[UserResponse](
        items=[UserResponse.model_validate(u) for u in items],
        total=total,
        page=params.page,
        size=params.size,
        pages=max(1, ceil(total / params.size)) if total else 0,
    )


@router.post(
    "",
    response_model=UserResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Create a user (admin only)",
)
async def create_user(
    payload: UserCreate,
    actor: User = Depends(require_admin),
    session: AsyncSession = Depends(get_db),
) -> UserResponse:
    service = UserService(session)
    user = await service.create(payload, actor_id=actor.id)
    return UserResponse.model_validate(user)


@router.get(
    "/{user_id}",
    response_model=UserResponse,
    summary="Get a user by id",
)
async def get_user(
    user_id: UUID,
    current_user: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_db),
) -> UserResponse:
    service = UserService(session)
    user = await service.get(user_id)
    # admins → any; self → own; instructors → any student profile
    is_self = current_user.id == user_id
    is_admin = current_user.role == UserRole.ADMIN
    is_instructor_viewing_student = (
        current_user.role == UserRole.INSTRUCTOR and user.role == UserRole.STUDENT
    )
    if not (is_self or is_admin or is_instructor_viewing_student):
        raise ForbiddenError("You may not view this user's profile")
    return UserResponse.model_validate(user)


@router.patch(
    "/{user_id}",
    response_model=UserResponse,
    summary="Update a user (admin only)",
)
async def update_user(
    user_id: UUID,
    payload: UserUpdate,
    actor: User = Depends(require_admin),
    session: AsyncSession = Depends(get_db),
) -> UserResponse:
    service = UserService(session)
    user = await service.update(user_id, payload, actor_id=actor.id)
    return UserResponse.model_validate(user)


@router.delete(
    "/{user_id}",
    response_model=MessageResponse,
    summary="Delete a user (admin only)",
)
async def delete_user(
    user_id: UUID,
    actor: User = Depends(require_admin),
    session: AsyncSession = Depends(get_db),
) -> MessageResponse:
    service = UserService(session)
    await service.delete(user_id, actor_id=actor.id)
    return MessageResponse(message="User deleted")
