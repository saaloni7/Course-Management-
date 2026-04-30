from math import ceil
from typing import Optional
from uuid import UUID

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user, require_instructor
from app.config.database import get_db
from app.models.user import User
from app.schemas.common import MessageResponse, PaginatedResponse, PaginationParams
from app.schemas.course import (
    CourseCreate,
    CourseDetailResponse,
    CourseResponse,
    CourseUpdate,
)
from app.services.course_service import CourseService

router = APIRouter()


@router.get(
    "",
    response_model=PaginatedResponse[CourseResponse],
    summary="List courses",
)
async def list_courses(
    params: PaginationParams = Depends(),
    instructor_id: Optional[UUID] = Query(default=None),
    _: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_db),
) -> PaginatedResponse[CourseResponse]:
    service = CourseService(session)
    items, total = await service.list(
        offset=params.offset, limit=params.limit, instructor_id=instructor_id
    )
    return PaginatedResponse[CourseResponse](
        items=[CourseResponse.model_validate(c) for c in items],
        total=total,
        page=params.page,
        size=params.size,
        pages=max(1, ceil(total / params.size)) if total else 0,
    )


@router.post(
    "",
    response_model=CourseResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Create a course (instructor or admin)",
)
async def create_course(
    payload: CourseCreate,
    actor: User = Depends(require_instructor),
    session: AsyncSession = Depends(get_db),
) -> CourseResponse:
    service = CourseService(session)
    course = await service.create(payload, actor=actor)
    return CourseResponse.model_validate(course)


@router.get(
    "/{course_id}",
    response_model=CourseDetailResponse,
    summary="Get course details with capacity stats",
)
async def get_course(
    course_id: UUID,
    _: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_db),
) -> CourseDetailResponse:
    service = CourseService(session)
    course, enrolled = await service.get_with_capacity(course_id)
    base = CourseResponse.model_validate(course).model_dump()
    return CourseDetailResponse(
        **base,
        enrolled_count=enrolled,
        available_seats=max(0, course.capacity - enrolled),
    )


@router.patch(
    "/{course_id}",
    response_model=CourseResponse,
    summary="Update a course (owner instructor or admin)",
)
async def update_course(
    course_id: UUID,
    payload: CourseUpdate,
    actor: User = Depends(require_instructor),
    session: AsyncSession = Depends(get_db),
) -> CourseResponse:
    service = CourseService(session)
    course = await service.update(course_id, payload, actor=actor)
    return CourseResponse.model_validate(course)


@router.delete(
    "/{course_id}",
    response_model=MessageResponse,
    summary="Delete a course (owner instructor or admin)",
)
async def delete_course(
    course_id: UUID,
    actor: User = Depends(require_instructor),
    session: AsyncSession = Depends(get_db),
) -> MessageResponse:
    service = CourseService(session)
    await service.delete(course_id, actor=actor)
    return MessageResponse(message="Course deleted")
