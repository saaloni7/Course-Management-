from typing import List, Optional
from uuid import UUID

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user
from app.config.database import get_db
from app.core.enums import UserRole
from app.exceptions import ForbiddenError
from app.models.user import User
from app.schemas.common import MessageResponse, PaginationParams
from app.schemas.enrollment import (
    EnrollmentCreate,
    EnrollmentResponse,
    EnrollmentUpdate,
)
from app.services.enrollment_service import EnrollmentService

router = APIRouter()


@router.post(
    "",
    response_model=EnrollmentResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Enroll in a course",
)
async def enroll(
    payload: EnrollmentCreate,
    actor: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_db),
) -> EnrollmentResponse:
    service = EnrollmentService(session)
    enrollment = await service.enroll(payload, actor=actor)
    return EnrollmentResponse.model_validate(enrollment)


@router.get(
    "",
    response_model=List[EnrollmentResponse],
    summary="List enrollments — by student or course",
)
async def list_enrollments(
    student_id: Optional[UUID] = Query(default=None),
    course_id: Optional[UUID] = Query(default=None),
    params: PaginationParams = Depends(),
    actor: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_db),
) -> List[EnrollmentResponse]:
    if not student_id and not course_id:
        # students can list their own; otherwise default to actor scope
        student_id = actor.id

    if student_id and actor.role == UserRole.STUDENT and student_id != actor.id:
        raise ForbiddenError("Students may only view their own enrollments")

    service = EnrollmentService(session)
    if student_id:
        items = await service.list_for_student(
            student_id, offset=params.offset, limit=params.limit
        )
    else:
        items = await service.list_for_course(
            course_id, offset=params.offset, limit=params.limit
        )
    return [EnrollmentResponse.model_validate(e) for e in items]


@router.patch(
    "/{enrollment_id}",
    response_model=EnrollmentResponse,
    summary="Update enrollment status",
)
async def update_enrollment(
    enrollment_id: UUID,
    payload: EnrollmentUpdate,
    actor: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_db),
) -> EnrollmentResponse:
    service = EnrollmentService(session)
    enrollment = await service.update_status(enrollment_id, payload, actor=actor)
    return EnrollmentResponse.model_validate(enrollment)


@router.delete(
    "/{enrollment_id}",
    response_model=MessageResponse,
    summary="Unenroll a student from a course",
)
async def unenroll(
    enrollment_id: UUID,
    actor: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_db),
) -> MessageResponse:
    service = EnrollmentService(session)
    await service.unenroll(enrollment_id, actor=actor)
    return MessageResponse(message="Unenrolled successfully")
