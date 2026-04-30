import uuid

from django.db import models

from apps.common.models import TimestampedModel
from apps.courses.models import Course


class Assignment(TimestampedModel):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    course = models.ForeignKey(
        Course, on_delete=models.CASCADE, related_name="assignments"
    )
    title = models.CharField(max_length=255)
    description = models.TextField(blank=True, default="")
    max_points = models.FloatField(default=100.0)
    weight = models.FloatField(default=1.0)
    due_date = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ("due_date",)
        constraints = [
            models.CheckConstraint(check=models.Q(max_points__gt=0), name="assignment_max_points_positive"),
            models.CheckConstraint(check=models.Q(weight__gte=0), name="assignment_weight_non_negative"),
        ]
        indexes = [models.Index(fields=["course", "due_date"])]

    def __str__(self) -> str:  # pragma: no cover
        return self.title
