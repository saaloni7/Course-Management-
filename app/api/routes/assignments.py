from typing import List
from uuid import UUID

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user, require_instructor
from app.config.database import get_db
from app.models.user import User
from app.schemas.assignment import (
    AssignmentCreate,
    AssignmentResponse,
    AssignmentUpdate,
)
from app.schemas.common import MessageResponse, PaginationParams
from app.services.assignment_service import AssignmentService

router = APIRouter()


@router.post(
    "",
    response_model=AssignmentResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Create an assignment (course instructor or admin)",
)
async def create_assignment(
    payload: AssignmentCreate,
    actor: User = Depends(require_instructor),
    session: AsyncSession = Depends(get_db),
) -> AssignmentResponse:
    service = AssignmentService(session)
    assignment = await service.create(payload, actor=actor)
    return AssignmentResponse.model_validate(assignment)


@router.get(
    "",
    response_model=List[AssignmentResponse],
    summary="List assignments for a course",
)
async def list_assignments(
    course_id: UUID = Query(...),
    params: PaginationParams = Depends(),
    _: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_db),
) -> List[AssignmentResponse]:
    service = AssignmentService(session)
    items = await service.list_for_course(
        course_id, offset=params.offset, limit=params.limit
    )
    return [AssignmentResponse.model_validate(a) for a in items]


@router.get(
    "/{assignment_id}",
    response_model=AssignmentResponse,
    summary="Get assignment details",
)
async def get_assignment(
    assignment_id: UUID,
    _: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_db),
) -> AssignmentResponse:
    service = AssignmentService(session)
    assignment = await service.get(assignment_id)
    return AssignmentResponse.model_validate(assignment)


@router.patch(
    "/{assignment_id}",
    response_model=AssignmentResponse,
    summary="Update an assignment",
)
async def update_assignment(
    assignment_id: UUID,
    payload: AssignmentUpdate,
    actor: User = Depends(require_instructor),
    session: AsyncSession = Depends(get_db),
) -> AssignmentResponse:
    service = AssignmentService(session)
    assignment = await service.update(assignment_id, payload, actor=actor)
    return AssignmentResponse.model_validate(assignment)


@router.delete(
    "/{assignment_id}",
    response_model=MessageResponse,
    summary="Delete an assignment",
)
async def delete_assignment(
    assignment_id: UUID,
    actor: User = Depends(require_instructor),
    session: AsyncSession = Depends(get_db),
) -> MessageResponse:
    service = AssignmentService(session)
    await service.delete(assignment_id, actor=actor)
    return MessageResponse(message="Assignment deleted")
