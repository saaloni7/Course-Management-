from rest_framework import status, viewsets
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.common.exceptions import UnauthorizedError
from apps.common.permissions import IsInstructor
from apps.grades.models import Grade
from apps.grades.serializers import (
    GradeCreateSerializer,
    GradeSerializer,
    GradeUpdateSerializer,
    StudentGradeReport,
)
from apps.grades.services import GradeService
from apps.users.models import UserRole


class GradeViewSet(viewsets.ModelViewSet):
    queryset = Grade.objects.select_related(
        "enrollment", "enrollment__course", "assignment"
    ).all()
    serializer_class = GradeSerializer
    http_method_names = ("get", "post", "patch", "delete")
    filterset_fields = ("enrollment", "assignment")

    def get_permissions(self):
        if self.request.method == "GET":
            return [IsAuthenticated()]
        return [IsInstructor()]

    def get_queryset(self):
        qs = super().get_queryset()
        user = self.request.user
        if user.role == UserRole.STUDENT:
            qs = qs.filter(enrollment__student=user)
        elif user.role == UserRole.INSTRUCTOR:
            qs = qs.filter(enrollment__course__instructor=user)
        return qs

    def create(self, request, *args, **kwargs):
        payload = GradeCreateSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        grade = GradeService.record(
            actor=request.user,
            enrollment_id=payload.validated_data["enrollment"],
            assignment_id=payload.validated_data["assignment"],
            points_earned=payload.validated_data["points_earned"],
            feedback=payload.validated_data.get("feedback", ""),
        )
        return Response(GradeSerializer(grade).data, status=status.HTTP_201_CREATED)

    def partial_update(self, request, *args, **kwargs):
        payload = GradeUpdateSerializer(data=request.data, partial=True)
        payload.is_valid(raise_exception=True)
        grade = GradeService.update(
            actor=request.user,
            grade_id=self.get_object().id,
            points_earned=payload.validated_data.get("points_earned"),
            feedback=payload.validated_data.get("feedback"),
        )
        return Response(GradeSerializer(grade).data)


class StudentGradesView(APIView):
    """`GET /grades/students/{id}` returning report grouped by course with GPA on top."""

    permission_classes = (IsAuthenticated,)

    def get(self, request, student_id):
        actor = request.user
        if actor.role == UserRole.STUDENT and str(actor.id) != str(student_id):
            raise UnauthorizedError("Students may only view their own report")
        report = GradeService.calculate_gpa(student_id)
        return Response(StudentGradeReport(report).data)
