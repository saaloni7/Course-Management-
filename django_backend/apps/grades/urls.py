from django.urls import include, path
from rest_framework.routers import DefaultRouter

from apps.grades.views import GradeViewSet, StudentGradesView

router = DefaultRouter()
router.register("", GradeViewSet, basename="grade")

urlpatterns = [
    path("students/<uuid:student_id>", StudentGradesView.as_view(), name="grades-student-report"),
    path("", include(router.urls)),
]
