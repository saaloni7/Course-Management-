from typing import Sequence
from uuid import UUID

from sqlalchemy import select

from app.models.assignment import Assignment
from app.repositories.base import BaseRepository


class AssignmentRepository(BaseRepository[Assignment]):
    model = Assignment

    async def list_by_course(
        self, course_id: UUID, *, offset: int = 0, limit: int = 50
    ) -> Sequence[Assignment]:
        stmt = (
            select(Assignment)
            .where(Assignment.course_id == course_id)
            .order_by(Assignment.due_date.asc().nullslast())
            .offset(offset)
            .limit(limit)
        )
        result = await self.session.execute(stmt)
        return result.scalars().all()
