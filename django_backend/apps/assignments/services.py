from __future__ import annotations

from typing import Any
from uuid import UUID

from apps.assignments.models import Assignment
from apps.audit.services import AuditLogService
from apps.common.exceptions import ResourceNotFoundError, UnauthorizedError
from apps.courses.models import Course
from apps.users.models import User, UserRole


class AssignmentService:
    @staticmethod
    def get(assignment_id: UUID) -> Assignment:
        try:
            return Assignment.objects.select_related("course").get(pk=assignment_id)
        except Assignment.DoesNotExist as exc:
            raise ResourceNotFoundError(f"Assignment {assignment_id} not found") from exc

    @staticmethod
    def by_course(course_id: UUID):
        return Assignment.objects.filter(course_id=course_id).order_by("due_date")

    @staticmethod
    def create(*, actor: User, data: dict[str, Any]) -> Assignment:
        course = data["course"] if isinstance(data.get("course"), Course) else None
        if course is None:
            try:
                course = Course.objects.get(pk=data["course"])
            except Course.DoesNotExist as exc:
                raise ResourceNotFoundError("Course not found") from exc

        AssignmentService._assert_owner(course, actor)
        assignment = Assignment.objects.create(
            course=course,
            title=data["title"],
            description=data.get("description", ""),
            max_points=data.get("max_points", 100.0),
            weight=data.get("weight", 1.0),
            due_date=data.get("due_date"),
        )
        AuditLogService.log(
            actor=actor,
            action="CREATE",
            entity_type="Assignment",
            entity_id=str(assignment.id),
            metadata={"course_id": str(course.id), "title": assignment.title},
        )
        return assignment

    @staticmethod
    def update(assignment: Assignment, *, actor: User, data: dict[str, Any]) -> Assignment:
        AssignmentService._assert_owner(assignment.course, actor)
        for field, value in data.items():
            if field == "course":
                continue
            setattr(assignment, field, value)
        assignment.save()
        AuditLogService.log(
            actor=actor,
            action="UPDATE",
            entity_type="Assignment",
            entity_id=str(assignment.id),
            metadata={"fields": list(data.keys())},
        )
        return assignment

    @staticmethod
    def delete(assignment: Assignment, *, actor: User) -> None:
        AssignmentService._assert_owner(assignment.course, actor)
        aid = str(assignment.id)
        assignment.delete()
        AuditLogService.log(
            actor=actor, action="DELETE", entity_type="Assignment", entity_id=aid
        )

    @staticmethod
    def _assert_owner(course: Course, actor: User) -> None:
        if actor.role == UserRole.ADMIN:
            return
        if actor.role == UserRole.INSTRUCTOR and course.instructor_id == actor.id:
            return
        raise UnauthorizedError("You do not own this course")
