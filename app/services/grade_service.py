from typing import Iterable, Optional, Sequence
from uuid import UUID

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.enums import AuditAction, UserRole
from app.exceptions import (
    ForbiddenError,
    InvalidGradeError,
    ResourceNotFoundError,
    ValidationError,
)
from app.models.grade import Grade
from app.models.user import User
from app.repositories.assignment_repository import AssignmentRepository
from app.repositories.course_repository import CourseRepository
from app.repositories.enrollment_repository import EnrollmentRepository
from app.repositories.grade_repository import GradeRepository
from app.repositories.user_repository import UserRepository
from app.schemas.grade import GpaSummary, GradeCreate, GradeResponse, GradeUpdate
from app.services.audit_log_service import AuditLogService


class GradeService:
    """Encapsulates grade entry, validation, and GPA calculation.

    GPA formula:
        gpa_percentage = sum(points / max_points * weight) / sum(weight) * 100
    """

    PASSING_GRADE_THRESHOLD = 60.0

    def __init__(self, session: AsyncSession) -> None:
        self.session = session
        self.grades = GradeRepository(session)
        self.assignments = AssignmentRepository(session)
        self.enrollments = EnrollmentRepository(session)
        self.courses = CourseRepository(session)
        self.users = UserRepository(session)
        self.audit = AuditLogService(session)

    async def get(self, grade_id: UUID) -> Grade:
        return await self.grades.get_or_404(grade_id)

    async def list_for_enrollment(self, enrollment_id: UUID) -> Sequence[Grade]:
        return await self.grades.list_by_enrollment(enrollment_id)

    async def create(self, payload: GradeCreate, *, actor: User) -> Grade:
        enrollment = await self.enrollments.get_or_404(payload.enrollment_id)
        assignment = await self.assignments.get_or_404(payload.assignment_id)

        if assignment.course_id != enrollment.course_id:
            raise ValidationError(
                "Assignment does not belong to the enrollment's course"
            )

        course = await self.courses.get_or_404(enrollment.course_id)
        self._assert_grader(course.instructor_id, actor)

        self._validate_points(payload.points, assignment.max_points)

        if await self.grades.get_by_enrollment_and_assignment(
            enrollment.id, assignment.id
        ):
            raise ValidationError(
                "A grade for this enrollment/assignment already exists"
            )

        grade = await self.grades.create(
            enrollment_id=enrollment.id,
            assignment_id=assignment.id,
            points=payload.points,
            feedback=payload.feedback,
            graded_by_id=actor.id,
        )

        await self.audit.log(
            action=AuditAction.GRADE,
            entity_type="Grade",
            entity_id=str(grade.id),
            actor_id=actor.id,
            metadata={
                "enrollment_id": str(enrollment.id),
                "assignment_id": str(assignment.id),
                "points": payload.points,
                "max_points": assignment.max_points,
            },
        )
        await self.session.commit()

        try:
            from app.tasks.email_tasks import send_grade_notification

            student = await self.users.get(enrollment.student_id)
            if student is not None:
                send_grade_notification.delay(
                    str(grade.id),
                    student.email,
                    student.full_name,
                    assignment.title,
                    float(payload.points),
                    float(assignment.max_points),
                )
        except Exception:  # pragma: no cover
            pass

        return grade

    async def update(
        self, grade_id: UUID, payload: GradeUpdate, *, actor: User
    ) -> Grade:
        grade = await self.grades.get_or_404(grade_id)
        assignment = await self.assignments.get_or_404(grade.assignment_id)
        enrollment = await self.enrollments.get_or_404(grade.enrollment_id)
        course = await self.courses.get_or_404(enrollment.course_id)
        self._assert_grader(course.instructor_id, actor)

        update_data = payload.model_dump(exclude_unset=True)
        if "points" in update_data:
            self._validate_points(update_data["points"], assignment.max_points)

        await self.grades.update(grade, graded_by_id=actor.id, **update_data)

        await self.audit.log(
            action=AuditAction.UPDATE,
            entity_type="Grade",
            entity_id=str(grade.id),
            actor_id=actor.id,
            metadata={"fields": list(update_data.keys())},
        )
        await self.session.commit()
        return grade

    async def delete(self, grade_id: UUID, *, actor: User) -> None:
        grade = await self.grades.get_or_404(grade_id)
        enrollment = await self.enrollments.get_or_404(grade.enrollment_id)
        course = await self.courses.get_or_404(enrollment.course_id)
        self._assert_grader(course.instructor_id, actor)

        await self.grades.delete(grade)
        await self.audit.log(
            action=AuditAction.DELETE,
            entity_type="Grade",
            entity_id=str(grade_id),
            actor_id=actor.id,
        )
        await self.session.commit()

    async def gpa_for_student_in_course(
        self, student_id: UUID, course_id: UUID
    ) -> GpaSummary:
        if (await self.users.get(student_id)) is None:
            raise ResourceNotFoundError(f"Student {student_id} not found")
        grades = await self.grades.list_for_student_in_course(student_id, course_id)
        return self._build_summary(student_id, grades, course_id=course_id)

    async def gpa_for_student(self, student_id: UUID) -> GpaSummary:
        if (await self.users.get(student_id)) is None:
            raise ResourceNotFoundError(f"Student {student_id} not found")
        grades = await self.grades.list_for_student(student_id)
        return self._build_summary(student_id, grades, course_id=None)

    @classmethod
    def _build_summary(
        cls,
        student_id: UUID,
        grades: Iterable[Grade],
        *,
        course_id: Optional[UUID],
    ) -> GpaSummary:
        grades = list(grades)

        total_weighted_score = 0.0
        total_weight = 0.0
        for g in grades:
            assignment = g.assignment
            if assignment is None or assignment.max_points <= 0:
                continue
            normalized = (g.points / assignment.max_points) * 100.0
            total_weighted_score += normalized * assignment.weight
            total_weight += assignment.weight

        gpa_percentage = (
            total_weighted_score / total_weight if total_weight > 0 else 0.0
        )

        return GpaSummary(
            student_id=student_id,
            course_id=course_id,
            total_weighted_score=round(total_weighted_score, 4),
            total_weight=round(total_weight, 4),
            gpa_percentage=round(gpa_percentage, 2),
            letter_grade=cls._letter_grade(gpa_percentage),
            grades=[GradeResponse.model_validate(g) for g in grades],
        )

    @staticmethod
    def _letter_grade(percentage: float) -> str:
        if percentage >= 93:
            return "A"
        if percentage >= 90:
            return "A-"
        if percentage >= 87:
            return "B+"
        if percentage >= 83:
            return "B"
        if percentage >= 80:
            return "B-"
        if percentage >= 77:
            return "C+"
        if percentage >= 73:
            return "C"
        if percentage >= 70:
            return "C-"
        if percentage >= 60:
            return "D"
        return "F"

    @staticmethod
    def _validate_points(points: float, max_points: float) -> None:
        if points < 0 or points > max_points:
            raise InvalidGradeError(
                f"Points {points} must be in [0, {max_points}]"
            )

    @staticmethod
    def _assert_grader(instructor_id: UUID, actor: User) -> None:
        if actor.role == UserRole.ADMIN:
            return
        if actor.role == UserRole.INSTRUCTOR and actor.id == instructor_id:
            return
        raise ForbiddenError("Only the course instructor or an admin may grade")
