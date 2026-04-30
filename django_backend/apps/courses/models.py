import uuid

from django.conf import settings
from django.db import models

from apps.common.models import TimestampedModel


class CourseStatus(models.TextChoices):
    DRAFT = "DRAFT", "Draft"
    PUBLISHED = "PUBLISHED", "Published"
    ARCHIVED = "ARCHIVED", "Archived"


class Course(TimestampedModel):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    code = models.CharField(max_length=20, unique=True, db_index=True)
    title = models.CharField(max_length=255)
    description = models.TextField(blank=True, default="")
    instructor = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name="courses_taught",
    )
    capacity = models.PositiveIntegerField(default=30)
    credits = models.PositiveIntegerField(default=3)
    semester = models.CharField(max_length=32, blank=True, default="")
    status = models.CharField(
        max_length=16, choices=CourseStatus.choices, default=CourseStatus.DRAFT, db_index=True
    )
    start_date = models.DateField(null=True, blank=True)
    end_date = models.DateField(null=True, blank=True)

    class Meta:
        ordering = ("-created_at",)
        indexes = [models.Index(fields=["status", "instructor"])]
        constraints = [
            models.CheckConstraint(check=models.Q(capacity__gte=0), name="course_capacity_non_negative"),
            models.CheckConstraint(check=models.Q(credits__gte=0), name="course_credits_non_negative"),
        ]

    def __str__(self) -> str:  # pragma: no cover
        return f"{self.code} — {self.title}"


class Module(TimestampedModel):
    """A subject / module owned by a single Course."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    course = models.ForeignKey(Course, on_delete=models.CASCADE, related_name="modules")
    title = models.CharField(max_length=255)
    description = models.TextField(blank=True, default="")
    order = models.PositiveIntegerField(default=0)

    class Meta:
        ordering = ("order", "created_at")
        constraints = [
            models.UniqueConstraint(
                fields=("course", "title"), name="uq_module_course_title"
            ),
        ]
        indexes = [models.Index(fields=["course", "order"])]

    def __str__(self) -> str:  # pragma: no cover
        return f"{self.course.code}/{self.title}"
