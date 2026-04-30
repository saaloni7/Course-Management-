from typing import Sequence
from uuid import UUID

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.enums import AuditAction, UserRole
from app.exceptions import ForbiddenError
from app.models.assignment import Assignment
from app.models.user import User
from app.repositories.assignment_repository import AssignmentRepository
from app.repositories.course_repository import CourseRepository
from app.schemas.assignment import AssignmentCreate, AssignmentUpdate
from app.services.audit_log_service import AuditLogService


class AssignmentService:
    def __init__(self, session: AsyncSession) -> None:
        self.session = session
        self.assignments = AssignmentRepository(session)
        self.courses = CourseRepository(session)
        self.audit = AuditLogService(session)

    async def get(self, assignment_id: UUID) -> Assignment:
        return await self.assignments.get_or_404(assignment_id)

    async def list_for_course(
        self, course_id: UUID, *, offset: int, limit: int
    ) -> Sequence[Assignment]:
        return await self.assignments.list_by_course(
            course_id, offset=offset, limit=limit
        )

    async def create(self, payload: AssignmentCreate, *, actor: User) -> Assignment:
        course = await self.courses.get_or_404(payload.course_id)
        await self._assert_can_modify_course(course.instructor_id, actor)

        assignment = await self.assignments.create(**payload.model_dump())
        await self.audit.log(
            action=AuditAction.CREATE,
            entity_type="Assignment",
            entity_id=str(assignment.id),
            actor_id=actor.id,
            metadata={"course_id": str(course.id), "title": assignment.title},
        )
        await self.session.commit()
        return assignment

    async def update(
        self, assignment_id: UUID, payload: AssignmentUpdate, *, actor: User
    ) -> Assignment:
        assignment = await self.assignments.get_or_404(assignment_id)
        course = await self.courses.get_or_404(assignment.course_id)
        await self._assert_can_modify_course(course.instructor_id, actor)

        update_data = payload.model_dump(exclude_unset=True)
        await self.assignments.update(assignment, **update_data)

        await self.audit.log(
            action=AuditAction.UPDATE,
            entity_type="Assignment",
            entity_id=str(assignment.id),
            actor_id=actor.id,
            metadata={"fields": list(update_data.keys())},
        )
        await self.session.commit()
        return assignment

    async def delete(self, assignment_id: UUID, *, actor: User) -> None:
        assignment = await self.assignments.get_or_404(assignment_id)
        course = await self.courses.get_or_404(assignment.course_id)
        await self._assert_can_modify_course(course.instructor_id, actor)

        await self.assignments.delete(assignment)
        await self.audit.log(
            action=AuditAction.DELETE,
            entity_type="Assignment",
            entity_id=str(assignment_id),
            actor_id=actor.id,
        )
        await self.session.commit()

    @staticmethod
    async def _assert_can_modify_course(instructor_id: UUID, actor: User) -> None:
        if actor.role == UserRole.ADMIN:
            return
        if actor.role == UserRole.INSTRUCTOR and actor.id == instructor_id:
            return
        raise ForbiddenError("You do not own this course")
