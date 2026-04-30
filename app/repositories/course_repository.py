from typing import Optional, Sequence
from uuid import UUID

from sqlalchemy import func, select

from app.core.enums import EnrollmentStatus
from app.models.course import Course
from app.models.enrollment import Enrollment
from app.repositories.base import BaseRepository


class CourseRepository(BaseRepository[Course]):
    model = Course

    async def get_by_code(self, code: str) -> Optional[Course]:
        stmt = select(Course).where(Course.code == code.upper())
        result = await self.session.execute(stmt)
        return result.scalar_one_or_none()

    async def list_by_instructor(
        self, instructor_id: UUID, *, offset: int = 0, limit: int = 50
    ) -> Sequence[Course]:
        stmt = (
            select(Course)
            .where(Course.instructor_id == instructor_id)
            .order_by(Course.created_at.desc())
            .offset(offset)
            .limit(limit)
        )
        result = await self.session.execute(stmt)
        return result.scalars().all()

    async def active_enrollment_count(self, course_id: UUID) -> int:
        stmt = (
            select(func.count())
            .select_from(Enrollment)
            .where(
                Enrollment.course_id == course_id,
                Enrollment.status == EnrollmentStatus.ACTIVE,
            )
        )
        result = await self.session.execute(stmt)
        return int(result.scalar_one())
