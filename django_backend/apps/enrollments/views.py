from rest_framework import status, viewsets
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from apps.common.exceptions import UnauthorizedError
from apps.enrollments.models import Enrollment
from apps.enrollments.serializers import (
    EnrollmentCreateSerializer,
    EnrollmentSerializer,
    EnrollmentStatusSerializer,
)
from apps.enrollments.services import EnrollmentService
from apps.users.models import UserRole


class EnrollmentViewSet(viewsets.ModelViewSet):
    queryset = Enrollment.objects.select_related("student", "course").all()
    serializer_class = EnrollmentSerializer
    permission_classes = (IsAuthenticated,)
    http_method_names = ("get", "post", "patch", "delete")
    filterset_fields = ("status", "student", "course")
    ordering_fields = ("enrollment_date", "status")

    def get_queryset(self):
        qs = super().get_queryset()
        user = self.request.user
        if user.role == UserRole.STUDENT:
            qs = qs.filter(student=user)
        student_id = self.request.query_params.get("student_id")
        course_id = self.request.query_params.get("course_id")
        if student_id:
            if user.role == UserRole.STUDENT and str(student_id) != str(user.id):
                raise UnauthorizedError("Students may only view their own enrollments")
            qs = qs.filter(student_id=student_id)
        if course_id:
            qs = qs.filter(course_id=course_id)
        return qs

    def create(self, request, *args, **kwargs):
        payload = EnrollmentCreateSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        enrollment = EnrollmentService.enroll(
            actor=request.user,
            student_id=payload.validated_data.get("student"),
            course_id=payload.validated_data["course"],
        )
        return Response(
            EnrollmentSerializer(enrollment).data, status=status.HTTP_201_CREATED
        )

    def partial_update(self, request, *args, **kwargs):
        enrollment = self.get_object()
        payload = EnrollmentStatusSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        enrollment = EnrollmentService.update_status(
            enrollment, actor=request.user, status=payload.validated_data["status"]
        )
        return Response(EnrollmentSerializer(enrollment).data)

    def destroy(self, request, *args, **kwargs):
        EnrollmentService.withdraw(self.get_object(), actor=request.user)
        return Response(status=status.HTTP_204_NO_CONTENT)
