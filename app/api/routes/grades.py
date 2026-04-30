from typing import List
from uuid import UUID

from fastapi import APIRouter, Depends, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user, require_instructor
from app.config.database import get_db
from app.core.enums import UserRole
from app.exceptions import ForbiddenError
from app.models.user import User
from app.schemas.common import MessageResponse
from app.schemas.grade import GpaSummary, GradeCreate, GradeResponse, GradeUpdate
from app.services.grade_service import GradeService

router = APIRouter()


@router.post(
    "",
    response_model=GradeResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Create a grade (instructor of course or admin)",
)
async def create_grade(
    payload: GradeCreate,
    actor: User = Depends(require_instructor),
    session: AsyncSession = Depends(get_db),
) -> GradeResponse:
    service = GradeService(session)
    grade = await service.create(payload, actor=actor)
    return GradeResponse.model_validate(grade)


@router.patch(
    "/{grade_id}",
    response_model=GradeResponse,
    summary="Update a grade",
)
async def update_grade(
    grade_id: UUID,
    payload: GradeUpdate,
    actor: User = Depends(require_instructor),
    session: AsyncSession = Depends(get_db),
) -> GradeResponse:
    service = GradeService(session)
    grade = await service.update(grade_id, payload, actor=actor)
    return GradeResponse.model_validate(grade)


@router.delete(
    "/{grade_id}",
    response_model=MessageResponse,
    summary="Delete a grade",
)
async def delete_grade(
    grade_id: UUID,
    actor: User = Depends(require_instructor),
    session: AsyncSession = Depends(get_db),
) -> MessageResponse:
    service = GradeService(session)
    await service.delete(grade_id, actor=actor)
    return MessageResponse(message="Grade deleted")


@router.get(
    "/enrollment/{enrollment_id}",
    response_model=List[GradeResponse],
    summary="List grades for an enrollment",
)
async def list_grades_for_enrollment(
    enrollment_id: UUID,
    _: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_db),
) -> List[GradeResponse]:
    service = GradeService(session)
    items = await service.list_for_enrollment(enrollment_id)
    return [GradeResponse.model_validate(g) for g in items]


@router.get(
    "/gpa/student/{student_id}",
    response_model=GpaSummary,
    summary="Compute the cumulative GPA for a student",
)
async def gpa_for_student(
    student_id: UUID,
    actor: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_db),
) -> GpaSummary:
    if actor.role == UserRole.STUDENT and actor.id != student_id:
        raise ForbiddenError("Students may only view their own GPA")
    service = GradeService(session)
    return await service.gpa_for_student(student_id)


@router.get(
    "/gpa/student/{student_id}/course/{course_id}",
    response_model=GpaSummary,
    summary="Compute GPA for a student within a single course",
)
async def gpa_for_student_in_course(
    student_id: UUID,
    course_id: UUID,
    actor: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_db),
) -> GpaSummary:
    if actor.role == UserRole.STUDENT and actor.id != student_id:
        raise ForbiddenError("Students may only view their own GPA")
    service = GradeService(session)
    return await service.gpa_for_student_in_course(student_id, course_id)
