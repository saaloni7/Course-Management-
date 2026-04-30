from collections import defaultdict
from typing import Dict, List
from uuid import UUID

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.enums import CourseStatus, EnrollmentStatus, UserRole
from app.models.assignment import Assignment
from app.models.course import Course
from app.models.enrollment import Enrollment
from app.models.grade import Grade
from app.models.user import User
from app.schemas.analytics import (
    CourseAnalytics,
    InstructorAnalytics,
    PlatformAnalytics,
    StudentAnalytics,
)
from app.services.grade_service import GradeService


class AnalyticsService:
    def __init__(self, session: AsyncSession) -> None:
        self.session = session
        self.grade_service = GradeService(session)

    async def platform(self) -> PlatformAnalytics:
        total_users = (
            await self.session.execute(select(func.count()).select_from(User))
        ).scalar_one()

        role_counts: Dict[str, int] = defaultdict(int)
        rows = await self.session.execute(select(User.role, func.count()).group_by(User.role))
        for role, count in rows.all():
            role_counts[role.value] = count

        total_courses = (
            await self.session.execute(select(func.count()).select_from(Course))
        ).scalar_one()
        total_published = (
            await self.session.execute(
                select(func.count())
                .select_from(Course)
                .where(Course.status == CourseStatus.PUBLISHED)
            )
        ).scalar_one()

        total_enrollments = (
            await self.session.execute(select(func.count()).select_from(Enrollment))
        ).scalar_one()

        enrollments_by_status: Dict[str, int] = defaultdict(int)
        rows = await self.session.execute(
            select(Enrollment.status, func.count()).group_by(Enrollment.status)
        )
        for status, count in rows.all():
            enrollments_by_status[status.value] = count

        return PlatformAnalytics(
            total_users=int(total_users),
            total_students=role_counts.get(UserRole.STUDENT.value, 0),
            total_instructors=role_counts.get(UserRole.INSTRUCTOR.value, 0),
            total_admins=role_counts.get(UserRole.ADMIN.value, 0),
            total_courses=int(total_courses),
            total_published_courses=int(total_published),
            total_enrollments=int(total_enrollments),
            total_active_enrollments=enrollments_by_status.get(
                EnrollmentStatus.ACTIVE.value, 0
            ),
            enrollments_by_status=dict(enrollments_by_status),
        )

    async def course(self, course_id: UUID) -> CourseAnalytics:
        course = await self.session.get(Course, course_id)
        if course is None:
            from app.exceptions import ResourceNotFoundError

            raise ResourceNotFoundError(f"Course {course_id} not found")

        enrolled = (
            await self.session.execute(
                select(func.count())
                .select_from(Enrollment)
                .where(
                    Enrollment.course_id == course.id,
                    Enrollment.status == EnrollmentStatus.ACTIVE,
                )
            )
        ).scalar_one()

        total_assignments = (
            await self.session.execute(
                select(func.count())
                .select_from(Assignment)
                .where(Assignment.course_id == course.id)
            )
        ).scalar_one()

        avg_score_row = await self.session.execute(
            select(
                func.coalesce(
                    func.avg(Grade.points / Assignment.max_points * 100.0),
                    0.0,
                )
            )
            .select_from(Grade)
            .join(Assignment, Grade.assignment_id == Assignment.id)
            .join(Enrollment, Grade.enrollment_id == Enrollment.id)
            .where(Enrollment.course_id == course.id)
        )
        avg_score = float(avg_score_row.scalar_one() or 0.0)

        fill_rate = (enrolled / course.capacity * 100.0) if course.capacity > 0 else 0.0

        return CourseAnalytics(
            course_id=course.id,
            course_code=course.code,
            course_title=course.title,
            total_enrolled=int(enrolled),
            capacity=course.capacity,
            fill_rate=round(fill_rate, 2),
            total_assignments=int(total_assignments),
            average_score=round(avg_score, 2),
        )

    async def instructor(self, instructor_id: UUID) -> InstructorAnalytics:
        course_ids_rows = await self.session.execute(
            select(Course.id).where(Course.instructor_id == instructor_id)
        )
        course_ids: List[UUID] = [row[0] for row in course_ids_rows.all()]

        course_summaries = [await self.course(cid) for cid in course_ids]
        total_students = sum(c.total_enrolled for c in course_summaries)
        avg_class_size = total_students / len(course_summaries) if course_summaries else 0.0

        return InstructorAnalytics(
            instructor_id=instructor_id,
            courses_taught=len(course_summaries),
            total_students=total_students,
            average_class_size=round(avg_class_size, 2),
            courses=course_summaries,
        )

    async def student(self, student_id: UUID) -> StudentAnalytics:
        enrollments_rows = await self.session.execute(
            select(Enrollment).where(Enrollment.student_id == student_id)
        )
        enrollments = enrollments_rows.scalars().all()

        completed = sum(1 for e in enrollments if e.status == EnrollmentStatus.COMPLETED)

        total_credits_row = await self.session.execute(
            select(func.coalesce(func.sum(Course.credits), 0))
            .select_from(Course)
            .join(Enrollment, Enrollment.course_id == Course.id)
            .where(
                Enrollment.student_id == student_id,
                Enrollment.status == EnrollmentStatus.COMPLETED,
            )
        )
        total_credits = int(total_credits_row.scalar_one() or 0)

        gpa_summary = await self.grade_service.gpa_for_student(student_id)

        return StudentAnalytics(
            student_id=student_id,
            enrolled_courses=len(enrollments),
            completed_courses=completed,
            average_gpa=gpa_summary.gpa_percentage,
            total_credits=total_credits,
        )
