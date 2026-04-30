"""Domain exceptions and DRF exception handler for a uniform error envelope."""
from __future__ import annotations

import logging
from typing import Any

from rest_framework import status
from rest_framework.exceptions import APIException
from rest_framework.response import Response
from rest_framework.views import exception_handler as drf_exception_handler

logger = logging.getLogger(__name__)


class AppException(APIException):
    """Base for all domain-level exceptions. Inherits from APIException so the
    DRF error pipeline picks it up automatically."""

    status_code = status.HTTP_500_INTERNAL_SERVER_ERROR
    default_detail = "An unexpected error occurred"
    default_code = "internal_error"

    def __init__(self, detail: str | None = None, *, details: dict[str, Any] | None = None) -> None:
        super().__init__(detail or self.default_detail, self.default_code)
        self.context = details or {}


class ResourceNotFoundError(AppException):
    status_code = status.HTTP_404_NOT_FOUND
    default_code = "resource_not_found"
    default_detail = "Resource not found"


class DuplicateEnrollmentError(AppException):
    status_code = status.HTTP_409_CONFLICT
    default_code = "duplicate_enrollment"
    default_detail = "Student is already enrolled in this course"


class CapacityExceededError(AppException):
    status_code = status.HTTP_409_CONFLICT
    default_code = "capacity_exceeded"
    default_detail = "Course capacity has been reached"


class DuplicateResourceError(AppException):
    status_code = status.HTTP_409_CONFLICT
    default_code = "duplicate_resource"
    default_detail = "Resource already exists"


class InvalidGradeError(AppException):
    status_code = status.HTTP_400_BAD_REQUEST
    default_code = "invalid_grade"
    default_detail = "Grade points must be between 0 and the assignment's max_points"


class UnauthorizedError(AppException):
    status_code = status.HTTP_403_FORBIDDEN
    default_code = "unauthorized"
    default_detail = "You do not have permission to perform this action"


class ValidationFailedError(AppException):
    status_code = status.HTTP_422_UNPROCESSABLE_ENTITY
    default_code = "validation_failed"
    default_detail = "Validation failed"


def app_exception_handler(exc, context):
    """Wrap DRF responses in `{error: {code, message, details}}` envelope."""
    response = drf_exception_handler(exc, context)

    if isinstance(exc, AppException):
        payload = {
            "error": {
                "code": exc.default_code,
                "message": str(exc.detail) if isinstance(exc.detail, str) else exc.default_detail,
                "details": getattr(exc, "context", {}) or {},
            }
        }
        return Response(payload, status=exc.status_code)

    if response is not None:
        code = "validation_error" if response.status_code == 400 else "error"
        if response.status_code == 401:
            code = "unauthorized"
        elif response.status_code == 403:
            code = "forbidden"
        elif response.status_code == 404:
            code = "not_found"
        elif response.status_code == 409:
            code = "conflict"

        detail = response.data
        if isinstance(detail, dict) and "detail" in detail:
            message = str(detail["detail"])
            details: dict[str, Any] = {}
        else:
            message = "Request failed validation" if response.status_code == 400 else "Request failed"
            details = {"errors": detail} if detail else {}

        response.data = {"error": {"code": code, "message": message, "details": details}}
        return response

    logger.exception("Unhandled exception", exc_info=exc)
    return Response(
        {"error": {"code": "internal_error", "message": "An unexpected error occurred", "details": {}}},
        status=status.HTTP_500_INTERNAL_SERVER_ERROR,
    )
