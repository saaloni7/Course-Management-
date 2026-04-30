import uuid

from django.conf import settings
from django.db import models

from apps.assignments.models import Assignment
from apps.common.models import TimestampedModel
from apps.enrollments.models import Enrollment
from apps.submissions.models import Submission


class Grade(TimestampedModel):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    enrollment = models.ForeignKey(
        Enrollment, on_delete=models.CASCADE, related_name="grades"
    )
    assignment = models.ForeignKey(
        Assignment, on_delete=models.CASCADE, related_name="grades"
    )
    submission = models.ForeignKey(
        Submission,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="grade_records",
    )
    points_earned = models.FloatField()
    max_points = models.FloatField()
    percentage = models.FloatField()
    feedback = models.TextField(blank=True, default="")
    graded_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="grades_given",
    )

    class Meta:
        ordering = ("-created_at",)
        constraints = [
            models.UniqueConstraint(
                fields=("enrollment", "assignment"), name="uq_grade_enrollment_assignment"
            ),
            models.CheckConstraint(check=models.Q(points_earned__gte=0), name="grade_points_non_negative"),
        ]
        indexes = [models.Index(fields=["assignment"])]
