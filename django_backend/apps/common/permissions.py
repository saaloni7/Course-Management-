"""Role-based permission classes."""
from __future__ import annotations

from rest_framework.permissions import BasePermission, SAFE_METHODS


def _role(user) -> str | None:
    return getattr(user, "role", None) if user and user.is_authenticated else None


class IsAdmin(BasePermission):
    """Only ADMIN users."""

    def has_permission(self, request, view) -> bool:
        return _role(request.user) == "ADMIN"


class IsInstructor(BasePermission):
    """ADMIN or INSTRUCTOR."""

    def has_permission(self, request, view) -> bool:
        return _role(request.user) in {"ADMIN", "INSTRUCTOR"}


class IsStudent(BasePermission):
    """Any authenticated user (STUDENT, INSTRUCTOR, ADMIN)."""

    def has_permission(self, request, view) -> bool:
        return bool(request.user and request.user.is_authenticated)


class IsOwnerOrAdmin(BasePermission):
    """Object-level: object's owner or an admin."""

    owner_field = "owner_id"

    def has_object_permission(self, request, view, obj) -> bool:
        if not request.user or not request.user.is_authenticated:
            return False
        if _role(request.user) == "ADMIN":
            return True
        owner_field = getattr(view, "owner_field", self.owner_field)
        owner_id = getattr(obj, owner_field, None)
        return owner_id == request.user.id


class ReadOnlyOrInstructor(BasePermission):
    """GETs allowed for any authenticated user; writes need INSTRUCTOR/ADMIN."""

    def has_permission(self, request, view) -> bool:
        if not request.user or not request.user.is_authenticated:
            return False
        if request.method in SAFE_METHODS:
            return True
        return _role(request.user) in {"ADMIN", "INSTRUCTOR"}


class IsCourseInstructorOrAdmin(BasePermission):
    """Object-level guard for instructor-owned resources.

    Resolves the owning course via the view's ``course_lookup`` callable
    (defaults to ``obj.instructor_id``) so it can be reused across
    Course, Module, Enrollment, Grade etc.
    """

    def has_permission(self, request, view) -> bool:
        return bool(request.user and request.user.is_authenticated)

    def has_object_permission(self, request, view, obj) -> bool:
        if _role(request.user) == "ADMIN":
            return True
        if _role(request.user) != "INSTRUCTOR":
            return False
        resolver = getattr(view, "resolve_instructor_id", None)
        instructor_id = (
            resolver(obj) if callable(resolver) else getattr(obj, "instructor_id", None)
        )
        return instructor_id == request.user.id
