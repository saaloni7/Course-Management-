from typing import Optional, Sequence
from uuid import UUID

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.enums import AuditAction, UserRole
from app.exceptions import (
    DuplicateResourceError,
    ForbiddenError,
    ResourceNotFoundError,
)
from app.models.course import Course
from app.models.user import User
from app.repositories.course_repository import CourseRepository
from app.repositories.user_repository import UserRepository
from app.schemas.course import CourseCreate, CourseUpdate
from app.services.audit_log_service import AuditLogService


class CourseService:
    def __init__(self, session: AsyncSession) -> None:
        self.session = session
        self.courses = CourseRepository(session)
        self.users = UserRepository(session)
        self.audit = AuditLogService(session)

    async def get(self, course_id: UUID) -> Course:
        return await self.courses.get_or_404(course_id)

    async def list(
        self,
        *,
        offset: int,
        limit: int,
        instructor_id: Optional[UUID] = None,
    ) -> tuple[Sequence[Course], int]:
        if instructor_id:
            items = await self.courses.list_by_instructor(
                instructor_id, offset=offset, limit=limit
            )
            total = await self.courses.count(filters={"instructor_id": instructor_id})
        else:
            items = await self.courses.list(offset=offset, limit=limit)
            total = await self.courses.count()
        return items, total

    async def create(self, payload: CourseCreate, *, actor: User) -> Course:
        code = payload.code.upper()
        if await self.courses.get_by_code(code):
            raise DuplicateResourceError(f"Course code {code} already exists")

        instructor_id = payload.instructor_id or actor.id
        if actor.role == UserRole.INSTRUCTOR and instructor_id != actor.id:
            raise ForbiddenError("Instructors can only create courses they teach")

        instructor = await self.users.get(instructor_id)
        if instructor is None:
            raise ResourceNotFoundError(f"Instructor {instructor_id} not found")
        if instructor.role not in (UserRole.INSTRUCTOR, UserRole.ADMIN):
            raise ForbiddenError("Assigned user is not an instructor")

        data = payload.model_dump(exclude={"code", "instructor_id"})
        course = await self.courses.create(
            code=code, instructor_id=instructor_id, **data
        )

        await self.audit.log(
            action=AuditAction.CREATE,
            entity_type="Course",
            entity_id=str(course.id),
            actor_id=actor.id,
            metadata={"code": course.code, "instructor_id": str(instructor_id)},
        )
        await self.session.commit()
        return course

    async def update(
        self, course_id: UUID, payload: CourseUpdate, *, actor: User
    ) -> Course:
        course = await self.courses.get_or_404(course_id)
        self._assert_owner_or_admin(course, actor)

        update_data = payload.model_dump(exclude_unset=True)
        await self.courses.update(course, **update_data)

        await self.audit.log(
            action=AuditAction.UPDATE,
            entity_type="Course",
            entity_id=str(course.id),
            actor_id=actor.id,
            metadata={"fields": list(update_data.keys())},
        )
        await self.session.commit()
        return course

    async def delete(self, course_id: UUID, *, actor: User) -> None:
        course = await self.courses.get_or_404(course_id)
        self._assert_owner_or_admin(course, actor)

        await self.courses.delete(course)
        await self.audit.log(
            action=AuditAction.DELETE,
            entity_type="Course",
            entity_id=str(course_id),
            actor_id=actor.id,
        )
        await self.session.commit()

    async def get_with_capacity(self, course_id: UUID) -> tuple[Course, int]:
        course = await self.courses.get_or_404(course_id)
        enrolled = await self.courses.active_enrollment_count(course.id)
        return course, enrolled

    @staticmethod
    def _assert_owner_or_admin(course: Course, actor: User) -> None:
        if actor.role == UserRole.ADMIN:
            return
        if actor.role == UserRole.INSTRUCTOR and course.instructor_id == actor.id:
            return
        raise ForbiddenError("You do not own this course")
