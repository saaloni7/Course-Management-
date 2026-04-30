from typing import Optional, Sequence
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.orm import selectinload

from app.models.assignment import Assignment
from app.models.enrollment import Enrollment
from app.models.grade import Grade
from app.repositories.base import BaseRepository


class GradeRepository(BaseRepository[Grade]):
    model = Grade

    async def get_by_enrollment_and_assignment(
        self, enrollment_id: UUID, assignment_id: UUID
    ) -> Optional[Grade]:
        stmt = select(Grade).where(
            Grade.enrollment_id == enrollment_id,
            Grade.assignment_id == assignment_id,
        )
        result = await self.session.execute(stmt)
        return result.scalar_one_or_none()

    async def list_by_enrollment(
        self, enrollment_id: UUID
    ) -> Sequence[Grade]:
        stmt = (
            select(Grade)
            .where(Grade.enrollment_id == enrollment_id)
            .options(selectinload(Grade.assignment))
            .order_by(Grade.created_at.desc())
        )
        result = await self.session.execute(stmt)
        return result.scalars().all()

    async def list_for_student_in_course(
        self, student_id: UUID, course_id: UUID
    ) -> Sequence[Grade]:
        stmt = (
            select(Grade)
            .join(Enrollment, Grade.enrollment_id == Enrollment.id)
            .join(Assignment, Grade.assignment_id == Assignment.id)
            .where(
                Enrollment.student_id == student_id,
                Enrollment.course_id == course_id,
            )
            .options(selectinload(Grade.assignment))
        )
        result = await self.session.execute(stmt)
        return result.scalars().all()

    async def list_for_student(self, student_id: UUID) -> Sequence[Grade]:
        stmt = (
            select(Grade)
            .join(Enrollment, Grade.enrollment_id == Enrollment.id)
            .where(Enrollment.student_id == student_id)
            .options(selectinload(Grade.assignment))
        )
        result = await self.session.execute(stmt)
        return result.scalars().all()
