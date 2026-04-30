from __future__ import annotations

from uuid import UUID

from django.db import IntegrityError, transaction

from apps.audit.services import AuditLogService
from apps.common.exceptions import (
    CapacityExceededError,
    DuplicateEnrollmentError,
    ResourceNotFoundError,
    UnauthorizedError,
    ValidationFailedError,
)
from apps.courses.models import Course, CourseStatus
from apps.enrollments.models import Enrollment, EnrollmentStatus
from apps.users.models import User, UserRole


class EnrollmentService:
    @staticmethod
    @transaction.atomic
    def enroll(*, actor: User, student_id: UUID | None, course_id: UUID) -> Enrollment:
        target_id = student_id or actor.id

        if actor.role == UserRole.STUDENT and target_id != actor.id:
            raise UnauthorizedError("Students may only enroll themselves")

        try:
            student = User.objects.get(pk=target_id)
        except User.DoesNotExist as exc:
            raise ResourceNotFoundError(f"Student {target_id} not found") from exc

        if student.role != UserRole.STUDENT:
            raise ValidationFailedError("Only STUDENT users can be enrolled")

        try:
            course = Course.objects.select_for_update().get(pk=course_id)
        except Course.DoesNotExist as exc:
            raise ResourceNotFoundError(f"Course {course_id} not found") from exc

        if course.status != CourseStatus.PUBLISHED:
            raise ValidationFailedError("Course is not currently open for enrollment")

        if EnrollmentService.check_duplicate(student.id, course.id):
            raise DuplicateEnrollmentError(
                f"Student {student.id} is already enrolled in {course.code}"
            )

        active_count = EnrollmentService.check_capacity(course)
        if active_count >= course.capacity:
            raise CapacityExceededError(
                f"Course {course.code} is at full capacity ({course.capacity})"
            )

        try:
            enrollment = Enrollment.objects.create(
                student=student, course=course, status=EnrollmentStatus.ACTIVE
            )
        except IntegrityError as exc:
            raise DuplicateEnrollmentError() from exc

        AuditLogService.log(
            actor=actor,
            action="ENROLL",
            entity_type="Enrollment",
            entity_id=str(enrollment.id),
            metadata={"student_id": str(student.id), "course_id": str(course.id)},
        )
        return enrollment

    @staticmethod
    @transaction.atomic
    def manual_enroll(*, actor: User, course: Course, student_id: UUID) -> Enrollment:
        """Instructor-only manual enrollment.

        Skips the ``PUBLISHED``-status guard (instructors can pre-enroll
        students into DRAFT courses) but still enforces capacity and
        duplicate-prevention rules.
        """
        if actor.role not in {UserRole.ADMIN, UserRole.INSTRUCTOR}:
            raise UnauthorizedError("Only instructors or admins can manually enroll")
        if actor.role == UserRole.INSTRUCTOR and course.instructor_id != actor.id:
            raise UnauthorizedError("You can only enroll students into your own courses")

        try:
            student = User.objects.get(pk=student_id)
        except User.DoesNotExist as exc:
            raise ResourceNotFoundError(f"Student {student_id} not found") from exc

        if student.role != UserRole.STUDENT:
            raise ValidationFailedError("Only STUDENT users can be enrolled")

        # Lock the course row so concurrent enrollments can't blow past capacity.
        course = Course.objects.select_for_update().get(pk=course.id)

        if EnrollmentService.check_duplicate(student.id, course.id):
            raise DuplicateEnrollmentError(
                f"Student {student.id} is already enrolled in {course.code}"
            )
        if EnrollmentService.check_capacity(course) >= course.capacity:
            raise CapacityExceededError(
                f"Course {course.code} is at full capacity ({course.capacity})"
            )

        try:
            enrollment = Enrollment.objects.create(
                student=student, course=course, status=EnrollmentStatus.ACTIVE
            )
        except IntegrityError as exc:
            raise DuplicateEnrollmentError() from exc

        AuditLogService.log(
            actor=actor,
            action="ENROLL",
            entity_type="Enrollment",
            entity_id=str(enrollment.id),
            metadata={
                "student_id": str(student.id),
                "course_id": str(course.id),
                "manual": True,
            },
        )
        return enrollment

    @staticmethod
    def check_duplicate(student_id: UUID, course_id: UUID) -> bool:
        return Enrollment.objects.filter(student_id=student_id, course_id=course_id).exists()

    @staticmethod
    def check_capacity(course: Course) -> int:
        return Enrollment.objects.filter(
            course=course, status=EnrollmentStatus.ACTIVE
        ).count()

    @staticmethod
    def update_status(enrollment: Enrollment, *, actor: User, status: str) -> Enrollment:
        EnrollmentService._assert_can_modify(enrollment, actor)
        enrollment.status = status
        enrollment.save(update_fields=["status", "updated_at"])
        AuditLogService.log(
            actor=actor,
            action="UPDATE",
            entity_type="Enrollment",
            entity_id=str(enrollment.id),
            metadata={"new_status": status},
        )
        return enrollment

    @staticmethod
    def withdraw(enrollment: Enrollment, *, actor: User) -> None:
        EnrollmentService._assert_can_modify(enrollment, actor)
        enr_id = str(enrollment.id)
        enrollment.delete()
        AuditLogService.log(
            actor=actor, action="DELETE", entity_type="Enrollment", entity_id=enr_id
        )

    @staticmethod
    def _assert_can_modify(enrollment: Enrollment, actor: User) -> None:
        if actor.role == UserRole.ADMIN:
            return
        if actor.role == UserRole.STUDENT and enrollment.student_id == actor.id:
            return
        if (
            actor.role == UserRole.INSTRUCTOR
            and enrollment.course.instructor_id == actor.id
        ):
            return
        raise UnauthorizedError("You may not modify this enrollment")
