from uuid import UUID

from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user, require_admin, require_instructor
from app.config.database import get_db
from app.core.enums import UserRole
from app.exceptions import ForbiddenError
from app.models.user import User
from app.schemas.analytics import (
    CourseAnalytics,
    InstructorAnalytics,
    PlatformAnalytics,
    StudentAnalytics,
)
from app.services.analytics_service import AnalyticsService

router = APIRouter()


@router.get(
    "/platform",
    response_model=PlatformAnalytics,
    summary="Platform-wide analytics (admin only)",
)
async def platform_analytics(
    _: User = Depends(require_admin),
    session: AsyncSession = Depends(get_db),
) -> PlatformAnalytics:
    return await AnalyticsService(session).platform()


@router.get(
    "/courses/{course_id}",
    response_model=CourseAnalytics,
    summary="Per-course analytics",
)
async def course_analytics(
    course_id: UUID,
    _: User = Depends(require_instructor),
    session: AsyncSession = Depends(get_db),
) -> CourseAnalytics:
    return await AnalyticsService(session).course(course_id)


@router.get(
    "/instructors/{instructor_id}",
    response_model=InstructorAnalytics,
    summary="Per-instructor analytics",
)
async def instructor_analytics(
    instructor_id: UUID,
    actor: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_db),
) -> InstructorAnalytics:
    if actor.role == UserRole.INSTRUCTOR and actor.id != instructor_id:
        raise ForbiddenError("Instructors may only view their own analytics")
    if actor.role == UserRole.STUDENT:
        raise ForbiddenError("Students may not view instructor analytics")
    return await AnalyticsService(session).instructor(instructor_id)


@router.get(
    "/students/{student_id}",
    response_model=StudentAnalytics,
    summary="Per-student analytics",
)
async def student_analytics(
    student_id: UUID,
    actor: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_db),
) -> StudentAnalytics:
    if actor.role == UserRole.STUDENT and actor.id != student_id:
        raise ForbiddenError("Students may only view their own analytics")
    return await AnalyticsService(session).student(student_id)
