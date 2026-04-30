from typing import Sequence
from uuid import UUID

from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.enums import AuditAction, CourseStatus, EnrollmentStatus, UserRole
from app.exceptions import (
    CapacityExceededError,
    DuplicateEnrollmentError,
    ForbiddenError,
    ResourceNotFoundError,
    ValidationError,
)
from app.models.enrollment import Enrollment
from app.models.user import User
from app.repositories.course_repository import CourseRepository
from app.repositories.enrollment_repository import EnrollmentRepository
from app.repositories.user_repository import UserRepository
from app.schemas.enrollment import EnrollmentCreate, EnrollmentUpdate
from app.services.audit_log_service import AuditLogService


class EnrollmentService:
    def __init__(self, session: AsyncSession) -> None:
        self.session = session
        self.enrollments = EnrollmentRepository(session)
        self.courses = CourseRepository(session)
        self.users = UserRepository(session)
        self.audit = AuditLogService(session)

    async def get(self, enrollment_id: UUID) -> Enrollment:
        return await self.enrollments.get_or_404(enrollment_id)

    async def list_for_student(
        self, student_id: UUID, *, offset: int, limit: int
    ) -> Sequence[Enrollment]:
        return await self.enrollments.list_by_student(
            student_id, offset=offset, limit=limit
        )

    async def list_for_course(
        self, course_id: UUID, *, offset: int, limit: int
    ) -> Sequence[Enrollment]:
        return await self.enrollments.list_by_course(
            course_id, offset=offset, limit=limit
        )

    async def enroll(
        self, payload: EnrollmentCreate, *, actor: User
    ) -> Enrollment:
        student_id = payload.student_id or actor.id

        if actor.role == UserRole.STUDENT and student_id != actor.id:
            raise ForbiddenError("Students can only enroll themselves")

        student = await self.users.get(student_id)
        if student is None:
            raise ResourceNotFoundError(f"Student {student_id} not found")
        if student.role != UserRole.STUDENT:
            raise ValidationError("Only STUDENT users can be enrolled")

        course = await self.courses.get_or_404(payload.course_id)
        if course.status != CourseStatus.PUBLISHED:
            raise ValidationError("Course is not currently open for enrollment")

        existing = await self.enrollments.get_by_student_and_course(
            student_id, course.id
        )
        if existing is not None:
            raise DuplicateEnrollmentError(
                f"Student {student_id} is already enrolled in course {course.id}"
            )

        active_count = await self.courses.active_enrollment_count(course.id)
        if active_count >= course.capacity:
            raise CapacityExceededError(
                f"Course {course.code} is at full capacity ({course.capacity})"
            )

        try:
            enrollment = await self.enrollments.create(
                student_id=student_id,
                course_id=course.id,
                status=EnrollmentStatus.ACTIVE,
            )
        except IntegrityError as exc:
            await self.session.rollback()
            raise DuplicateEnrollmentError() from exc

        await self.audit.log(
            action=AuditAction.ENROLL,
            entity_type="Enrollment",
            entity_id=str(enrollment.id),
            actor_id=actor.id,
            metadata={
                "student_id": str(student_id),
                "course_id": str(course.id),
            },
        )
        await self.session.commit()

        # Fire-and-forget email notification.
        try:
            from app.tasks.email_tasks import send_enrollment_confirmation

            send_enrollment_confirmation.delay(
                str(enrollment.id),
                student.email,
                student.full_name,
                course.code,
                course.title,
            )
        except Exception:  # pragma: no cover — broker outage must not break enrollment
            pass

        return enrollment

    async def update_status(
        self,
        enrollment_id: UUID,
        payload: EnrollmentUpdate,
        *,
        actor: User,
    ) -> Enrollment:
        enrollment = await self.enrollments.get_or_404(enrollment_id)
        self._assert_can_modify(enrollment, actor)

        await self.enrollments.update(enrollment, status=payload.status)
        await self.audit.log(
            action=AuditAction.UPDATE,
            entity_type="Enrollment",
            entity_id=str(enrollment.id),
            actor_id=actor.id,
            metadata={"new_status": payload.status.value},
        )
        await self.session.commit()
        return enrollment

    async def unenroll(self, enrollment_id: UUID, *, actor: User) -> None:
        enrollment = await self.enrollments.get_or_404(enrollment_id)
        self._assert_can_modify(enrollment, actor)

        await self.enrollments.delete(enrollment)
        await self.audit.log(
            action=AuditAction.DELETE,
            entity_type="Enrollment",
            entity_id=str(enrollment_id),
            actor_id=actor.id,
        )
        await self.session.commit()

    async def _assert_can_modify(self, enrollment: Enrollment, actor: User) -> None:
        if actor.role == UserRole.ADMIN:
            return
        if actor.role == UserRole.STUDENT and enrollment.student_id == actor.id:
            return
        if actor.role == UserRole.INSTRUCTOR:
            course = await self.courses.get(enrollment.course_id)
            if course is not None and course.instructor_id == actor.id:
                return
        raise ForbiddenError("You may not modify this enrollment")
