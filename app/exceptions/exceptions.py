from typing import Any, Dict, Optional

from fastapi import status


class AppException(Exception):
    """Base application exception. All custom exceptions inherit from this."""

    status_code: int = status.HTTP_500_INTERNAL_SERVER_ERROR
    error_code: str = "internal_error"
    default_message: str = "An unexpected error occurred"

    def __init__(
        self,
        message: Optional[str] = None,
        details: Optional[Dict[str, Any]] = None,
        *,
        code: Optional[str] = None,
        status_code: Optional[int] = None,
    ) -> None:
        self.message = message or self.default_message
        self.details = details or {}
        if code is not None:
            self.error_code = code
        if status_code is not None:
            self.status_code = status_code
        super().__init__(self.message)


class ResourceNotFoundError(AppException):
    status_code = status.HTTP_404_NOT_FOUND
    error_code = "resource_not_found"
    default_message = "Requested resource was not found"


class DuplicateResourceError(AppException):
    status_code = status.HTTP_409_CONFLICT
    error_code = "duplicate_resource"
    default_message = "Resource already exists"


class DuplicateEnrollmentError(AppException):
    status_code = status.HTTP_409_CONFLICT
    error_code = "duplicate_enrollment"
    default_message = "Student is already enrolled in this course"


class CapacityExceededError(AppException):
    status_code = status.HTTP_409_CONFLICT
    error_code = "capacity_exceeded"
    default_message = "Course capacity has been exceeded"


class InvalidGradeError(AppException):
    status_code = status.HTTP_422_UNPROCESSABLE_ENTITY
    error_code = "invalid_grade"
    default_message = "Grade points must be between 0 and max_points"


class UnauthorizedError(AppException):
    status_code = status.HTTP_401_UNAUTHORIZED
    error_code = "unauthorized"
    default_message = "Authentication credentials are missing or invalid"


class ForbiddenError(AppException):
    status_code = status.HTTP_403_FORBIDDEN
    error_code = "forbidden"
    default_message = "You do not have permission to perform this action"


class InvalidCredentialsError(AppException):
    status_code = status.HTTP_401_UNAUTHORIZED
    error_code = "invalid_credentials"
    default_message = "Invalid email or password"


class ValidationError(AppException):
    status_code = status.HTTP_422_UNPROCESSABLE_ENTITY
    error_code = "validation_error"
    default_message = "Validation failed"
