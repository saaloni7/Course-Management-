from typing import List, Optional
from uuid import UUID

from fastapi import APIRouter, Depends, File, Form, UploadFile, status
from fastapi.responses import StreamingResponse
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user
from app.config.database import get_db
from app.models.user import User
from app.schemas.common import MessageResponse
from app.schemas.submission import SubmissionResponse
from app.services.submission_service import SubmissionService

router = APIRouter()


@router.post(
    "",
    response_model=SubmissionResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Upload (or replace) a PDF submission for an assignment",
)
async def upload_submission(
    assignment_id: UUID = Form(...),
    file: UploadFile = File(...),
    actor: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_db),
) -> SubmissionResponse:
    file_bytes = await file.read()
    service = SubmissionService(session)
    submission = await service.upload(
        actor=actor,
        assignment_id=assignment_id,
        file_bytes=file_bytes,
        file_name=file.filename or "submission.pdf",
        mime_type=file.content_type or "application/octet-stream",
    )
    return SubmissionResponse.model_validate(submission)


@router.get(
    "",
    response_model=List[SubmissionResponse],
    summary="List submissions; filter by assignment_id (instructor/admin) or student_id",
)
async def list_submissions(
    assignment_id: Optional[UUID] = None,
    student_id: Optional[UUID] = None,
    actor: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_db),
) -> List[SubmissionResponse]:
    service = SubmissionService(session)
    if assignment_id is not None:
        items = await service.list_by_assignment(assignment_id, actor=actor)
    elif student_id is not None:
        items = await service.list_by_student(student_id, actor=actor)
    else:
        # default: show the current user's own submissions
        items = await service.list_by_student(actor.id, actor=actor)
    return [SubmissionResponse.model_validate(s) for s in items]


@router.get(
    "/{submission_id}",
    response_model=SubmissionResponse,
    summary="Get a single submission",
)
async def get_submission(
    submission_id: UUID,
    actor: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_db),
) -> SubmissionResponse:
    service = SubmissionService(session)
    submission = await service.get(submission_id, actor=actor)
    return SubmissionResponse.model_validate(submission)


@router.get(
    "/{submission_id}/file",
    summary="Download the PDF for a submission",
)
async def download_submission(
    submission_id: UUID,
    actor: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_db),
):
    service = SubmissionService(session)
    submission, data = await service.get_file_bytes(submission_id, actor=actor)
    headers = {
        "Content-Disposition": f'inline; filename="{submission.file_name}"',
        "Content-Length": str(len(data)),
    }
    return StreamingResponse(iter([data]), media_type=submission.mime_type, headers=headers)


@router.post(
    "/{submission_id}/analyze",
    response_model=SubmissionResponse,
    summary="Run the AI analyzer on a submission (instructor/admin)",
)
async def analyze_submission(
    submission_id: UUID,
    actor: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_db),
) -> SubmissionResponse:
    service = SubmissionService(session)
    submission = await service.analyze(submission_id, actor=actor)
    return SubmissionResponse.model_validate(submission)


@router.delete(
    "/{submission_id}",
    response_model=MessageResponse,
    summary="Delete a submission (owning student or admin)",
)
async def delete_submission(
    submission_id: UUID,
    actor: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_db),
) -> MessageResponse:
    service = SubmissionService(session)
    await service.delete(submission_id, actor=actor)
    return MessageResponse(message="Submission deleted")
