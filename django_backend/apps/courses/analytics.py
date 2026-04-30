"""Course-level analytics for the instructor dashboard.

All numbers are computed from currently-active enrollments and the grades
attached to those enrollments. Each chart payload is shaped so the frontend
can drop it straight into Chart.js / Recharts.
"""
from __future__ import annotations

from collections import defaultdict
from typing import Any

from django.db.models import Avg, Count, Max, Min, Sum

from apps.courses.models import Course
from apps.enrollments.models import Enrollment, EnrollmentStatus
from apps.grades.models import Grade
from apps.grades.services import GradeService


def _student_label(student) -> str:
    return student.full_name or student.email


def build_course_analytics(course: Course) -> dict[str, Any]:
    enrollments = list(
        Enrollment.objects.filter(course=course, status=EnrollmentStatus.ACTIVE)
        .select_related("student")
    )
    enrollment_ids = [e.id for e in enrollments]

    grades = list(
        Grade.objects.filter(enrollment_id__in=enrollment_ids)
        .select_related("assignment", "enrollment", "enrollment__student")
        .order_by("created_at")
    )

    # ---- bar chart: average percentage per student ----
    by_enrollment: dict[Any, list[Grade]] = defaultdict(list)
    for g in grades:
        by_enrollment[g.enrollment_id].append(g)

    bar_chart: list[dict[str, Any]] = []
    for enrollment in enrollments:
        student_grades = by_enrollment.get(enrollment.id, [])
        avg_pct = (
            sum(g.percentage for g in student_grades) / len(student_grades)
            if student_grades
            else 0.0
        )
        bar_chart.append(
            {
                "student_id": str(enrollment.student_id),
                "label": _student_label(enrollment.student),
                "average_percentage": round(avg_pct, 2),
                "graded_assignments": len(student_grades),
            }
        )

    # ---- pie chart: distribution of letter grades across all graded assignments ----
    pie_chart: dict[str, int] = defaultdict(int)
    for g in grades:
        pie_chart[GradeService._letter(g.percentage)] += 1

    # ---- line chart: average percentage per day across the cohort ----
    by_day: dict[str, list[float]] = defaultdict(list)
    for g in grades:
        day = g.created_at.date().isoformat()
        by_day[day].append(g.percentage)
    line_chart = [
        {"date": day, "average_percentage": round(sum(vals) / len(vals), 2)}
        for day, vals in sorted(by_day.items())
    ]

    # ---- summary stats ----
    aggregates = Grade.objects.filter(enrollment_id__in=enrollment_ids).aggregate(
        avg=Avg("percentage"),
        highest=Max("percentage"),
        lowest=Min("percentage"),
        graded=Count("id"),
        total_points_earned=Sum("points_earned"),
        total_max_points=Sum("max_points"),
    )
    summary = {
        "total_students": len(enrollments),
        "course_capacity": course.capacity,
        "available_seats": max(0, course.capacity - len(enrollments)),
        "graded_count": aggregates["graded"] or 0,
        "average_marks": round(aggregates["avg"] or 0.0, 2),
        "highest_score": round(aggregates["highest"] or 0.0, 2),
        "lowest_score": round(aggregates["lowest"] or 0.0, 2),
        "total_points_earned": round(aggregates["total_points_earned"] or 0.0, 2),
        "total_max_points": round(aggregates["total_max_points"] or 0.0, 2),
    }

    return {
        "course_id": str(course.id),
        "course_code": course.code,
        "course_title": course.title,
        "summary": summary,
        "bar_chart": bar_chart,
        "pie_chart": [{"grade": k, "count": v} for k, v in sorted(pie_chart.items())],
        "line_chart": line_chart,
    }


def build_student_performance(course: Course) -> list[dict[str, Any]]:
    """Used by ``GET /courses/{id}/students/``.

    Returns one row per active enrollment with that student's per-course GPA.
    """
    rows: list[dict[str, Any]] = []
    enrollments = (
        Enrollment.objects.filter(course=course, status=EnrollmentStatus.ACTIVE)
        .select_related("student")
        .order_by("student__last_name", "student__first_name")
    )

    for enrollment in enrollments:
        grades = list(
            Grade.objects.filter(enrollment=enrollment).select_related("assignment")
        )
        weighted = sum(
            (g.points_earned / g.assignment.max_points) * 100.0 * g.assignment.weight
            for g in grades
            if g.assignment.max_points > 0
        )
        total_weight = sum(g.assignment.weight for g in grades)
        course_gpa = round(weighted / total_weight, 2) if total_weight > 0 else 0.0
        avg_pct = (
            round(sum(g.percentage for g in grades) / len(grades), 2)
            if grades
            else 0.0
        )
        rows.append(
            {
                "student_id": enrollment.student_id,
                "email": enrollment.student.email,
                "full_name": enrollment.student.full_name,
                "enrollment_id": enrollment.id,
                "enrollment_status": enrollment.status,
                "enrolled_at": enrollment.enrollment_date,
                "graded_assignments": len(grades),
                "average_percentage": avg_pct,
                "total_points_earned": round(sum(g.points_earned for g in grades), 2),
                "total_max_points": round(sum(g.max_points for g in grades), 2),
                "course_gpa": course_gpa,
                "letter_grade": GradeService._letter(course_gpa),
            }
        )
    return rows
