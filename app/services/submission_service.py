import os
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Sequence
from uuid import UUID

from sqlalchemy.ext.asyncio import AsyncSession

from app.config.settings import settings
from app.core.enums import UserRole
from app.exceptions import AppException, ForbiddenError, ResourceNotFoundError
from app.models.submission import Submission
from app.models.user import User
from app.repositories.assignment_repository import AssignmentRepository
from app.repositories.course_repository import CourseRepository
from app.repositories.enrollment_repository import EnrollmentRepository
from app.repositories.submission_repository import SubmissionRepository
from app.services.ai_analyzer_service import AIAnalyzerService


ALLOWED_MIME = {"application/pdf"}


class SubmissionService:
    def __init__(self, session: AsyncSession) -> None:
        self.session = session
        self.repo = SubmissionRepository(session)
        self.enrollments = EnrollmentRepository(session)
        self.assignments = AssignmentRepository(session)
        self.courses = CourseRepository(session)

    async def _ensure_actor_can_view(
        self, submission: Submission, actor: User
    ) -> None:
        if actor.role == UserRole.ADMIN:
            return
        if actor.id == submission.student_id:
            return
        # instructors: must own the course this assignment belongs to
        assignment = await self.assignments.get_or_404(submission.assignment_id)
        course = await self.courses.get_or_404(assignment.course_id)
        if actor.role == UserRole.INSTRUCTOR and course.instructor_id == actor.id:
            return
        raise ForbiddenError("You may not access this submission")

    async def upload(
        self,
        *,
        actor: User,
        assignment_id: UUID,
        file_bytes: bytes,
        file_name: str,
        mime_type: str,
    ) -> Submission:
        if mime_type not in ALLOWED_MIME:
            raise AppException(
                "Only PDF uploads are allowed",
                code="invalid_file_type",
                status_code=415,
            )
        if len(file_bytes) > settings.MAX_UPLOAD_BYTES:
            raise AppException(
                f"File exceeds {settings.MAX_UPLOAD_BYTES // (1024 * 1024)} MB limit",
                code="file_too_large",
                status_code=413,
            )
        if len(file_bytes) == 0:
            raise AppException(
                "Uploaded file is empty",
                code="empty_file",
                status_code=422,
            )

        assignment = await self.assignments.get_or_404(assignment_id)
        # confirm the student is enrolled in this assignment's course
        enrollment = await self.enrollments.get_by_student_and_course(
            student_id=actor.id, course_id=assignment.course_id
        )
        if enrollment is None:
            raise ForbiddenError("You are not enrolled in this course")

        upload_dir = Path(settings.UPLOAD_DIR)
        upload_dir.mkdir(parents=True, exist_ok=True)
        safe_ext = ".pdf"
        stored_name = f"{uuid.uuid4().hex}{safe_ext}"
        target = upload_dir / stored_name
        with open(target, "wb") as fh:
            fh.write(file_bytes)

        existing = await self.repo.get_for_enrollment_assignment(
            enrollment.id, assignment_id
        )
        if existing:
            # replace previous file
            try:
                old = Path(existing.file_path)
                if old.exists():
                    os.remove(old)
            except OSError:
                pass
            existing.file_name = file_name
            existing.file_path = str(target)
            existing.mime_type = mime_type
            existing.size_bytes = len(file_bytes)
            existing.ai_summary = None
            existing.ai_strengths = None
            existing.ai_weaknesses = None
            existing.ai_suggested_score = None
            existing.ai_analyzed_at = None
            await self.session.flush()
            await self.session.commit()
            await self.session.refresh(existing)
            return existing

        submission = await self.repo.create(
            enrollment_id=enrollment.id,
            assignment_id=assignment_id,
            student_id=actor.id,
            file_name=file_name,
            file_path=str(target),
            mime_type=mime_type,
            size_bytes=len(file_bytes),
        )
        await self.session.commit()
        return submission

    async def get(self, submission_id: UUID, *, actor: User) -> Submission:
        submission = await self.repo.get_or_404(submission_id)
        await self._ensure_actor_can_view(submission, actor)
        return submission

    async def list_by_assignment(
        self, assignment_id: UUID, *, actor: User
    ) -> Sequence[Submission]:
        assignment = await self.assignments.get_or_404(assignment_id)
        course = await self.courses.get_or_404(assignment.course_id)
        if actor.role == UserRole.STUDENT:
            raise ForbiddenError("Students may not list other students' submissions")
        if actor.role == UserRole.INSTRUCTOR and course.instructor_id != actor.id:
            raise ForbiddenError("You do not own this course")
        return await self.repo.list_by_assignment(assignment_id)

    async def list_by_student(
        self, student_id: UUID, *, actor: User
    ) -> Sequence[Submission]:
        if actor.role == UserRole.STUDENT and actor.id != student_id:
            raise ForbiddenError("Students may only view their own submissions")
        return await self.repo.list_by_student(student_id)

    async def get_file_bytes(self, submission_id: UUID, *, actor: User) -> tuple[Submission, bytes]:
        submission = await self.get(submission_id, actor=actor)
        path = Path(submission.file_path)
        if not path.exists():
            raise ResourceNotFoundError(
                f"Submission file is missing on disk: {submission.file_name}"
            )
        with open(path, "rb") as fh:
            return submission, fh.read()

    async def delete(self, submission_id: UUID, *, actor: User) -> None:
        submission = await self.get(submission_id, actor=actor)
        # only owning student or admin can delete
        if actor.role != UserRole.ADMIN and actor.id != submission.student_id:
            raise ForbiddenError("Only the submitting student or an admin can delete")
        try:
            p = Path(submission.file_path)
            if p.exists():
                os.remove(p)
        except OSError:
            pass
        await self.repo.delete(submission)
        await self.session.commit()

    async def analyze(self, submission_id: UUID, *, actor: User) -> Submission:
        submission = await self.repo.get_or_404(submission_id)
        assignment = await self.assignments.get_or_404(submission.assignment_id)
        course = await self.courses.get_or_404(assignment.course_id)
        if actor.role == UserRole.STUDENT:
            raise ForbiddenError("Students may not run the analyzer")
        if actor.role == UserRole.INSTRUCTOR and course.instructor_id != actor.id:
            raise ForbiddenError("You do not own this course")

        path = Path(submission.file_path)
        if not path.exists():
            raise ResourceNotFoundError(
                f"Submission file is missing on disk: {submission.file_name}"
            )
        with open(path, "rb") as fh:
            pdf_bytes = fh.read()

        analyzer = AIAnalyzerService()
        analysis = await analyzer.analyze(
            pdf_bytes=pdf_bytes,
            assignment_title=assignment.title,
            assignment_description=assignment.description or "",
            max_points=assignment.max_points,
        )
        submission.ai_summary = analysis.summary
        submission.ai_strengths = analysis.strengths
        submission.ai_weaknesses = analysis.weaknesses
        submission.ai_suggested_score = analysis.suggested_score
        submission.ai_analyzed_at = datetime.now(timezone.utc)
        await self.session.flush()
        await self.session.commit()
        await self.session.refresh(submission)
        return submission
