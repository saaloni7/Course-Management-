from __future__ import annotations

from typing import Any
from uuid import UUID

from django.db import IntegrityError

from apps.audit.services import AuditLogService
from apps.common.exceptions import (
    DuplicateResourceError,
    ResourceNotFoundError,
    UnauthorizedError,
)
from apps.courses.models import Course, Module
from apps.users.models import User, UserRole


class CourseService:
    @staticmethod
    def get(course_id: UUID) -> Course:
        try:
            return Course.objects.select_related("instructor").get(pk=course_id)
        except Course.DoesNotExist as exc:
            raise ResourceNotFoundError(f"Course {course_id} not found") from exc

    @staticmethod
    def get_by_instructor(instructor_id: UUID):
        return Course.objects.filter(instructor_id=instructor_id).order_by("-created_at")

    @staticmethod
    def create(*, actor: User, data: dict[str, Any]) -> Course:
        instructor_id = data.pop("instructor", None) or actor.id
        if isinstance(instructor_id, User):
            instructor_id = instructor_id.id

        if actor.role == UserRole.INSTRUCTOR and instructor_id != actor.id:
            raise UnauthorizedError("Instructors can only create their own courses")

        try:
            instructor = User.objects.get(pk=instructor_id)
        except User.DoesNotExist as exc:
            raise ResourceNotFoundError(f"Instructor {instructor_id} not found") from exc

        if instructor.role not in {UserRole.INSTRUCTOR, UserRole.ADMIN}:
            raise UnauthorizedError("Assigned user is not an instructor")

        try:
            course = Course.objects.create(instructor=instructor, **data)
        except IntegrityError as exc:
            raise DuplicateResourceError(f"Course code {data.get('code')} already exists") from exc

        AuditLogService.log(
            actor=actor,
            action="CREATE",
            entity_type="Course",
            entity_id=str(course.id),
            metadata={"code": course.code, "instructor_id": str(instructor.id)},
        )
        return course

    @staticmethod
    def update(course: Course, *, actor: User, data: dict[str, Any]) -> Course:
        CourseService._assert_owner(course, actor)
        for field, value in data.items():
            setattr(course, field, value)
        course.save()
        AuditLogService.log(
            actor=actor,
            action="UPDATE",
            entity_type="Course",
            entity_id=str(course.id),
            metadata={"fields": list(data.keys())},
        )
        return course

    @staticmethod
    def delete(course: Course, *, actor: User) -> None:
        CourseService._assert_owner(course, actor)
        course_id = str(course.id)
        course.delete()
        AuditLogService.log(
            actor=actor, action="DELETE", entity_type="Course", entity_id=course_id
        )

    @staticmethod
    def check_capacity(course: Course) -> int:
        from apps.enrollments.models import Enrollment, EnrollmentStatus

        return Enrollment.objects.filter(course=course, status=EnrollmentStatus.ACTIVE).count()

    @staticmethod
    def assert_owner(course: Course, actor: User) -> None:
        """Public alias used by views and other services."""
        CourseService._assert_owner(course, actor)

    @staticmethod
    def _assert_owner(course: Course, actor: User) -> None:
        if actor.role == UserRole.ADMIN:
            return
        if actor.role == UserRole.INSTRUCTOR and course.instructor_id == actor.id:
            return
        raise UnauthorizedError("You do not own this course")


class ModuleService:
    @staticmethod
    def list_for_course(course: Course):
        return Module.objects.filter(course=course).order_by("order", "created_at")

    @staticmethod
    def create(*, actor: User, course: Course, data: dict[str, Any]) -> Module:
        CourseService.assert_owner(course, actor)
        try:
            module = Module.objects.create(course=course, **data)
        except IntegrityError as exc:
            raise DuplicateResourceError(
                f"Module '{data.get('title')}' already exists for this course"
            ) from exc
        AuditLogService.log(
            actor=actor,
            action="CREATE",
            entity_type="Module",
            entity_id=str(module.id),
            metadata={"course_id": str(course.id), "title": module.title},
        )
        return module

    @staticmethod
    def update(module: Module, *, actor: User, data: dict[str, Any]) -> Module:
        CourseService.assert_owner(module.course, actor)
        for field, value in data.items():
            setattr(module, field, value)
        module.save()
        AuditLogService.log(
            actor=actor,
            action="UPDATE",
            entity_type="Module",
            entity_id=str(module.id),
            metadata={"fields": list(data.keys())},
        )
        return module

    @staticmethod
    def delete(module: Module, *, actor: User) -> None:
        CourseService.assert_owner(module.course, actor)
        module_id = str(module.id)
        course_id = str(module.course_id)
        module.delete()
        AuditLogService.log(
            actor=actor,
            action="DELETE",
            entity_type="Module",
            entity_id=module_id,
            metadata={"course_id": course_id},
        )
