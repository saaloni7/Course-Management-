from __future__ import annotations

from collections import defaultdict
from uuid import UUID

from django.db import transaction

from apps.assignments.models import Assignment
from apps.common.exceptions import (
    InvalidGradeError,
    ResourceNotFoundError,
    UnauthorizedError,
)
from apps.enrollments.models import Enrollment
from apps.grades.models import Grade
from apps.users.models import User, UserRole


class GradeService:
    """GPA formula:
        gpa_percentage = sum(points_earned/max_points * weight) / sum(weight) * 100

    Audit logging and the per-enrollment GPA cache are handled by the
    ``apps.grades.signals`` module so every code path that saves a Grade
    (services, admin, shell) gets the same treatment.
    """

    @staticmethod
    @transaction.atomic
    def record(
        *,
        actor: User,
        enrollment_id: UUID,
        assignment_id: UUID,
        points_earned: float,
        feedback: str | None = None,
    ) -> Grade:
        try:
            enrollment = Enrollment.objects.select_related("course").get(pk=enrollment_id)
        except Enrollment.DoesNotExist as exc:
            raise ResourceNotFoundError(f"Enrollment {enrollment_id} not found") from exc
        try:
            assignment = Assignment.objects.get(pk=assignment_id)
        except Assignment.DoesNotExist as exc:
            raise ResourceNotFoundError(f"Assignment {assignment_id} not found") from exc

        if assignment.course_id != enrollment.course_id:
            raise InvalidGradeError(
                "Assignment does not belong to the enrollment's course"
            )

        if not GradeService._can_grade(enrollment.course, actor):
            raise UnauthorizedError(
                "Only the course instructor or an admin can grade"
            )

        GradeService._validate_points(points_earned, assignment.max_points)

        percentage = (points_earned / assignment.max_points) * 100.0

        # Pull the existing grade explicitly (instead of update_or_create) so we
        # can flag the actor on the instance for the signal handler.
        grade = Grade.objects.filter(
            enrollment=enrollment, assignment=assignment
        ).first()
        if grade is None:
            grade = Grade(enrollment=enrollment, assignment=assignment)

        grade.points_earned = points_earned
        grade.max_points = assignment.max_points
        grade.percentage = round(percentage, 4)
        grade.feedback = feedback or ""
        grade.graded_by = actor
        grade._actor = actor  # consumed by signals.py
        grade.save()
        return grade

    @staticmethod
    @transaction.atomic
    def update(
        *,
        actor: User,
        grade_id: UUID,
        points_earned: float | None = None,
        feedback: str | None = None,
    ) -> Grade:
        """Update an existing grade. Validates marks bounds before saving."""
        try:
            grade = Grade.objects.select_related(
                "assignment", "enrollment", "enrollment__course"
            ).get(pk=grade_id)
        except Grade.DoesNotExist as exc:
            raise ResourceNotFoundError(f"Grade {grade_id} not found") from exc

        if not GradeService._can_grade(grade.enrollment.course, actor):
            raise UnauthorizedError(
                "Only the course instructor or an admin can grade"
            )

        if points_earned is not None:
            GradeService._validate_points(points_earned, grade.assignment.max_points)
            grade.points_earned = points_earned
            grade.percentage = round(
                (points_earned / grade.assignment.max_points) * 100.0, 4
            )
        if feedback is not None:
            grade.feedback = feedback

        grade.graded_by = actor
        grade._actor = actor
        grade.save()
        return grade

    @staticmethod
    def upsert_for_submission(
        *, actor: User, submission, points: float, feedback: str | None = None
    ) -> Grade:
        """Helper called by SubmissionService.grade_submission."""
        try:
            enrollment = Enrollment.objects.get(
                student=submission.student, course=submission.assignment.course
            )
        except Enrollment.DoesNotExist as exc:
            raise ResourceNotFoundError("Student is not enrolled in this course") from exc

        max_points = submission.assignment.max_points
        GradeService._validate_points(points, max_points)
        percentage = (points / max_points) * 100.0

        grade = Grade.objects.filter(
            enrollment=enrollment, assignment=submission.assignment
        ).first()
        if grade is None:
            grade = Grade(enrollment=enrollment, assignment=submission.assignment)

        grade.submission = submission
        grade.points_earned = points
        grade.max_points = max_points
        grade.percentage = round(percentage, 4)
        grade.feedback = feedback or ""
        grade.graded_by = actor
        grade._actor = actor
        grade.save()
        return grade

    @staticmethod
    def get_student_grades(student_id: UUID):
        return (
            Grade.objects.filter(enrollment__student_id=student_id)
            .select_related("assignment", "enrollment", "enrollment__course")
        )

    @staticmethod
    def calculate_gpa(student_id: UUID) -> dict:
        """Returns the student report with cumulative GPA + per-course breakdown."""
        grades = list(GradeService.get_student_grades(student_id))

        per_course_grades: dict[str, list[Grade]] = defaultdict(list)
        course_meta: dict[str, dict] = {}
        for g in grades:
            course = g.enrollment.course
            per_course_grades[str(course.id)].append(g)
            course_meta[str(course.id)] = {
                "course_id": str(course.id),
                "course_code": course.code,
                "course_title": course.title,
                "credits": course.credits,
            }

        total_weighted = 0.0
        total_weight = 0.0
        course_blocks: list[dict] = []
        for course_id, gs in per_course_grades.items():
            c_weighted = 0.0
            c_weight = 0.0
            for g in gs:
                if g.assignment.max_points <= 0:
                    continue
                normalized = (g.points_earned / g.assignment.max_points) * 100.0
                c_weighted += normalized * g.assignment.weight
                c_weight += g.assignment.weight
            course_pct = c_weighted / c_weight if c_weight > 0 else 0.0
            block = {
                **course_meta[course_id],
                "weighted_score": round(c_weighted, 4),
                "total_weight": round(c_weight, 4),
                "course_percentage": round(course_pct, 2),
                "letter_grade": GradeService._letter(course_pct),
                "grades": gs,
            }
            course_blocks.append(block)
            total_weighted += c_weighted
            total_weight += c_weight

        gpa_percentage = total_weighted / total_weight if total_weight > 0 else 0.0

        return {
            "student_id": student_id,
            "gpa_percentage": round(gpa_percentage, 2),
            "letter_grade": GradeService._letter(gpa_percentage),
            "total_weighted_score": round(total_weighted, 4),
            "total_weight": round(total_weight, 4),
            "courses": course_blocks,
        }

    @staticmethod
    def calculate_enrollment_gpa(enrollment: Enrollment) -> float:
        """Per-enrollment GPA, used by the post_save signal to update the cache."""
        weighted = 0.0
        total_weight = 0.0
        for g in Grade.objects.filter(enrollment=enrollment).select_related("assignment"):
            if g.assignment.max_points <= 0:
                continue
            normalized = (g.points_earned / g.assignment.max_points) * 100.0
            weighted += normalized * g.assignment.weight
            total_weight += g.assignment.weight
        return round(weighted / total_weight, 4) if total_weight > 0 else 0.0

    @staticmethod
    def _letter(pct: float) -> str:
        if pct >= 93: return "A"
        if pct >= 90: return "A-"
        if pct >= 87: return "B+"
        if pct >= 83: return "B"
        if pct >= 80: return "B-"
        if pct >= 77: return "C+"
        if pct >= 73: return "C"
        if pct >= 70: return "C-"
        if pct >= 60: return "D"
        return "F"

    @staticmethod
    def _can_grade(course, actor: User) -> bool:
        if actor.role == UserRole.ADMIN:
            return True
        return (
            actor.role == UserRole.INSTRUCTOR and course.instructor_id == actor.id
        )

    @staticmethod
    def _validate_points(points: float, max_points: float) -> None:
        if points < 0 or points > max_points:
            raise InvalidGradeError(
                f"points_earned must be in [0, {max_points}]"
            )
