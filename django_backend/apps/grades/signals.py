"""Signals for the grades app.

Two responsibilities:

1. Audit logging — every Grade insert/update emits an ``AuditLog`` entry that
   captures both the previous and the new ``points_earned`` so a tampering
   timeline can be reconstructed.
2. GPA cache — after a grade is saved we recompute and persist the per-
   enrollment GPA on ``Enrollment.current_gpa`` so list endpoints don't have
   to recompute it on every request.
"""
from __future__ import annotations

from django.db.models.signals import post_delete, post_save, pre_save
from django.dispatch import receiver

from apps.audit.services import AuditLogService
from apps.grades.models import Grade
from apps.grades.services import GradeService


@receiver(pre_save, sender=Grade)
def _capture_previous_points(sender, instance: Grade, **kwargs) -> None:
    """Stash the pre-image so post_save can diff it."""
    if instance.pk is None:
        instance._previous_points = None
        return
    try:
        previous = Grade.objects.only("points_earned").get(pk=instance.pk)
        instance._previous_points = previous.points_earned
    except Grade.DoesNotExist:
        instance._previous_points = None


@receiver(post_save, sender=Grade)
def _audit_and_recalc_gpa(sender, instance: Grade, created: bool, **kwargs) -> None:
    actor = getattr(instance, "_actor", None) or instance.graded_by
    previous_points = getattr(instance, "_previous_points", None)

    AuditLogService.log(
        actor=actor,
        action="GRADE",
        entity_type="Grade",
        entity_id=str(instance.id),
        metadata={
            "enrollment_id": str(instance.enrollment_id),
            "assignment_id": str(instance.assignment_id),
            "previous_points": previous_points,
            "new_points": instance.points_earned,
            "max_points": instance.max_points,
            "percentage": instance.percentage,
            "operation": "create" if created else "update",
        },
    )

    enrollment = instance.enrollment
    new_gpa = GradeService.calculate_enrollment_gpa(enrollment)
    if enrollment.current_gpa != new_gpa:
        # update_fields keeps the write narrow and avoids re-firing other
        # post_save handlers attached to Enrollment.
        enrollment.current_gpa = new_gpa
        enrollment.save(update_fields=["current_gpa", "updated_at"])


@receiver(post_delete, sender=Grade)
def _recalc_gpa_on_delete(sender, instance: Grade, **kwargs) -> None:
    enrollment = instance.enrollment
    new_gpa = GradeService.calculate_enrollment_gpa(enrollment)
    if enrollment.current_gpa != new_gpa:
        enrollment.current_gpa = new_gpa
        enrollment.save(update_fields=["current_gpa", "updated_at"])

    AuditLogService.log(
        actor=None,
        action="DELETE",
        entity_type="Grade",
        entity_id=str(instance.id),
        metadata={
            "enrollment_id": str(instance.enrollment_id),
            "assignment_id": str(instance.assignment_id),
            "points_earned": instance.points_earned,
        },
    )
