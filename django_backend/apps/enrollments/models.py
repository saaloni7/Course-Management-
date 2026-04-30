import uuid

from django.conf import settings
from django.db import models

from apps.common.models import TimestampedModel
from apps.courses.models import Course


class EnrollmentStatus(models.TextChoices):
    PENDING = "PENDING", "Pending"
    ACTIVE = "ACTIVE", "Active"
    COMPLETED = "COMPLETED", "Completed"
    DROPPED = "DROPPED", "Dropped"


class Enrollment(TimestampedModel):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    student = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="enrollments"
    )
    course = models.ForeignKey(
        Course, on_delete=models.CASCADE, related_name="enrollments"
    )
    enrollment_date = models.DateTimeField(auto_now_add=True)
    status = models.CharField(
        max_length=16, choices=EnrollmentStatus.choices, default=EnrollmentStatus.ACTIVE, db_index=True
    )
    # Denormalised cache populated by apps.grades signals after every grade write.
    current_gpa = models.FloatField(default=0.0)

    class Meta:
        ordering = ("-enrollment_date",)
        constraints = [
            models.UniqueConstraint(
                fields=("student", "course"), name="uq_enrollment_student_course"
            ),
        ]
        indexes = [models.Index(fields=["course", "status"])]

    def __str__(self) -> str:  # pragma: no cover
        return f"{self.student_id} -> {self.course_id} ({self.status})"
