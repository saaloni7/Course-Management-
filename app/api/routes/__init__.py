from fastapi import APIRouter

from app.api.routes import (
    analytics,
    assignments,
    audit_logs,
    auth,
    courses,
    enrollments,
    grades,
    submissions,
    users,
)

api_router = APIRouter()
api_router.include_router(auth.router, prefix="/auth", tags=["auth"])
api_router.include_router(users.router, prefix="/users", tags=["users"])
api_router.include_router(courses.router, prefix="/courses", tags=["courses"])
api_router.include_router(
    enrollments.router, prefix="/enrollments", tags=["enrollments"]
)
api_router.include_router(
    assignments.router, prefix="/assignments", tags=["assignments"]
)
api_router.include_router(grades.router, prefix="/grades", tags=["grades"])
api_router.include_router(
    submissions.router, prefix="/submissions", tags=["submissions"]
)
api_router.include_router(analytics.router, prefix="/analytics", tags=["analytics"])
api_router.include_router(
    audit_logs.router, prefix="/audit-logs", tags=["audit-logs"]
)

__all__ = ["api_router"]
