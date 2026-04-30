from typing import Optional, Sequence
from uuid import UUID

from sqlalchemy import select

from app.models.submission import Submission
from app.repositories.base import BaseRepository


class SubmissionRepository(BaseRepository[Submission]):
    model = Submission

    async def get_for_enrollment_assignment(
        self, enrollment_id: UUID, assignment_id: UUID
    ) -> Optional[Submission]:
        stmt = select(Submission).where(
            Submission.enrollment_id == enrollment_id,
            Submission.assignment_id == assignment_id,
        )
        result = await self.session.execute(stmt)
        return result.scalar_one_or_none()

    async def list_by_assignment(self, assignment_id: UUID) -> Sequence[Submission]:
        stmt = (
            select(Submission)
            .where(Submission.assignment_id == assignment_id)
            .order_by(Submission.created_at.desc())
        )
        result = await self.session.execute(stmt)
        return result.scalars().all()

    async def list_by_student(self, student_id: UUID) -> Sequence[Submission]:
        stmt = (
            select(Submission)
            .where(Submission.student_id == student_id)
            .order_by(Submission.created_at.desc())
        )
        result = await self.session.execute(stmt)
        return result.scalars().all()
