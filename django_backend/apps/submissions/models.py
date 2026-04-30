import uuid

from django.conf import settings
from django.db import models

from apps.assignments.models import Assignment
from apps.common.models import TimestampedModel


def submission_upload_path(instance, filename: str) -> str:
    return f"submissions/{instance.assignment_id}/{instance.student_id}/{filename}"


class SubmissionStatus(models.TextChoices):
    SUBMITTED = "SUBMITTED", "Submitted"
    GRADED = "GRADED", "Graded"
    RETURNED = "RETURNED", "Returned"


class Submission(TimestampedModel):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    assignment = models.ForeignKey(
        Assignment, on_delete=models.CASCADE, related_name="submissions"
    )
    student = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="submissions"
    )
    file = models.FileField(upload_to=submission_upload_path)
    submission_date = models.DateTimeField(auto_now_add=True)
    is_late = models.BooleanField(default=False)
    status = models.CharField(
        max_length=16,
        choices=SubmissionStatus.choices,
        default=SubmissionStatus.SUBMITTED,
        db_index=True,
    )
    feedback = models.TextField(blank=True, default="")

    class Meta:
        ordering = ("-submission_date",)
        constraints = [
            models.UniqueConstraint(
                fields=("assignment", "student"), name="uq_submission_assignment_student"
            ),
        ]
        indexes = [models.Index(fields=["assignment", "status"])]

    def __str__(self) -> str:  # pragma: no cover
        return f"Submission {self.id} for assignment {self.assignment_id}"
