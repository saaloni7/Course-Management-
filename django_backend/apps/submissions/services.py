from __future__ import annotations

from uuid import UUID

from django.db import IntegrityError, transaction
from django.utils import timezone

from apps.assignments.models import Assignment
from apps.audit.services import AuditLogService
from apps.common.exceptions import (
    DuplicateResourceError,
    InvalidGradeError,
    ResourceNotFoundError,
    UnauthorizedError,
)
from apps.enrollments.models import Enrollment
from apps.grades.services import GradeService
from apps.submissions.models import Submission, SubmissionStatus
from apps.users.models import User, UserRole


class SubmissionService:
    @staticmethod
    @transaction.atomic
    def submit_file(
        *, actor: User, assignment_id: UUID, uploaded_file
    ) -> Submission:
        if actor.role != UserRole.STUDENT:
            raise UnauthorizedError("Only students can submit assignments")

        try:
            assignment = Assignment.objects.select_related("course").get(
                pk=assignment_id
            )
        except Assignment.DoesNotExist as exc:
            raise ResourceNotFoundError(
                f"Assignment {assignment_id} not found"
            ) from exc

        if not Enrollment.objects.filter(
            student=actor, course_id=assignment.course_id
        ).exists():
            raise UnauthorizedError("You are not enrolled in this course")

        is_late = bool(assignment.due_date and timezone.now() > assignment.due_date)

        try:
            submission = Submission.objects.create(
                assignment=assignment,
                student=actor,
                file=uploaded_file,
                is_late=is_late,
                status=SubmissionStatus.SUBMITTED,
            )
        except IntegrityError as exc:
            raise DuplicateResourceError(
                "You have already submitted this assignment"
            ) from exc

        AuditLogService.log(
            actor=actor,
            action="CREATE",
            entity_type="Submission",
            entity_id=str(submission.id),
            metadata={
                "assignment_id": str(assignment.id),
                "is_late": is_late,
            },
        )
        return submission

    @staticmethod
    def get_all_submissions(*, actor: User, assignment_id: UUID):
        try:
            assignment = Assignment.objects.select_related("course").get(
                pk=assignment_id
            )
        except Assignment.DoesNotExist as exc:
            raise ResourceNotFoundError(
                f"Assignment {assignment_id} not found"
            ) from exc

        SubmissionService._assert_can_view(assignment, actor)
        return (
            Submission.objects.filter(assignment_id=assignment.id)
            .select_related("student")
            .order_by("-submission_date")
        )

    @staticmethod
    @transaction.atomic
    def grade_submission(
        *,
        actor: User,
        assignment_id: UUID,
        submission_id: UUID,
        points_earned: float,
        feedback: str,
    ) -> Submission:
        try:
            submission = Submission.objects.select_related(
                "assignment__course", "student"
            ).get(pk=submission_id, assignment_id=assignment_id)
        except Submission.DoesNotExist as exc:
            raise ResourceNotFoundError(
                f"Submission {submission_id} not found"
            ) from exc

        SubmissionService._assert_can_grade(submission.assignment.course, actor)

        max_points = submission.assignment.max_points
        if points_earned < 0 or points_earned > max_points:
            raise InvalidGradeError(
                f"Points {points_earned} must be in [0, {max_points}]"
            )

        submission.feedback = feedback or ""
        submission.status = SubmissionStatus.GRADED
        submission.save(update_fields=["feedback", "status", "updated_at"])

        # Persist a Grade row tied to enrollment + assignment + submission
        GradeService.upsert_for_submission(
            actor=actor,
            submission=submission,
            points=points_earned,
            feedback=feedback,
        )

        AuditLogService.log(
            actor=actor,
            action="GRADE",
            entity_type="Submission",
            entity_id=str(submission.id),
            metadata={
                "assignment_id": str(submission.assignment_id),
                "student_id": str(submission.student_id),
                "points_earned": points_earned,
                "max_points": max_points,
            },
        )
        return submission

    @staticmethod
    def _assert_can_view(assignment: Assignment, actor: User) -> None:
        if actor.role == UserRole.ADMIN:
            return
        if (
            actor.role == UserRole.INSTRUCTOR
            and assignment.course.instructor_id == actor.id
        ):
            return
        raise UnauthorizedError(
            "Only the course instructor or an admin can view all submissions"
        )

    @staticmethod
    def _assert_can_grade(course, actor: User) -> None:
        if actor.role == UserRole.ADMIN:
            return
        if actor.role == UserRole.INSTRUCTOR and course.instructor_id == actor.id:
            return
        raise UnauthorizedError(
            "Only the course instructor or an admin can grade submissions"
        )
