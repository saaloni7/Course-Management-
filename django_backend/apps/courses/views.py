from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import NotFound
from rest_framework.response import Response

from apps.common.permissions import IsCourseInstructorOrAdmin, ReadOnlyOrInstructor
from apps.courses.analytics import build_course_analytics, build_student_performance
from apps.courses.models import Course, Module
from apps.courses.serializers import (
    CourseSerializer,
    ManualEnrollSerializer,
    ModuleSerializer,
    StudentPerformanceSerializer,
)
from apps.courses.services import CourseService, ModuleService
from apps.enrollments.serializers import EnrollmentSerializer
from apps.enrollments.services import EnrollmentService
from apps.users.models import UserRole


class CourseViewSet(viewsets.ModelViewSet):
    queryset = Course.objects.select_related("instructor").prefetch_related("modules").all()
    serializer_class = CourseSerializer
    permission_classes = (ReadOnlyOrInstructor,)
    filterset_fields = ("status", "instructor", "semester")
    search_fields = ("code", "title", "description")
    ordering_fields = ("created_at", "code", "title")

    # Used by IsCourseInstructorOrAdmin for nested object permissions.
    def resolve_instructor_id(self, obj):
        return getattr(obj, "instructor_id", None)

    def get_queryset(self):
        qs = super().get_queryset()
        user = self.request.user
        # Instructors see only their own courses by default; admins see everything.
        if user.is_authenticated and user.role == UserRole.INSTRUCTOR:
            qs = qs.filter(instructor=user)
        elif user.is_authenticated and user.role == UserRole.STUDENT:
            qs = qs.filter(enrollments__student=user).distinct()

        instructor_id = self.request.query_params.get("instructor_id")
        if instructor_id:
            qs = qs.filter(instructor_id=instructor_id)
        return qs

    def perform_create(self, serializer):
        course = CourseService.create(actor=self.request.user, data=serializer.validated_data)
        serializer.instance = course

    def perform_update(self, serializer):
        course = CourseService.update(
            self.get_object(), actor=self.request.user, data=serializer.validated_data
        )
        serializer.instance = course

    def perform_destroy(self, instance):
        CourseService.delete(instance, actor=self.request.user)

    # ----- Instructor dashboard actions -----

    @action(detail=True, methods=["get"], url_path="students")
    def students(self, request, pk=None):
        course = self.get_object()
        CourseService.assert_owner(course, request.user)
        rows = build_student_performance(course)
        return Response(StudentPerformanceSerializer(rows, many=True).data)

    @action(detail=True, methods=["get"], url_path="analytics")
    def analytics(self, request, pk=None):
        course = self.get_object()
        CourseService.assert_owner(course, request.user)
        return Response(build_course_analytics(course))

    @action(detail=True, methods=["post"], url_path="enroll")
    def enroll(self, request, pk=None):
        course = self.get_object()
        payload = ManualEnrollSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        enrollment = EnrollmentService.manual_enroll(
            actor=request.user,
            course=course,
            student_id=payload.validated_data["student"],
        )
        return Response(
            EnrollmentSerializer(enrollment).data, status=status.HTTP_201_CREATED
        )


class ModuleViewSet(viewsets.ModelViewSet):
    """Nested under ``/courses/{course_id}/modules/``."""

    serializer_class = ModuleSerializer
    permission_classes = (IsCourseInstructorOrAdmin,)
    http_method_names = ("get", "post", "patch", "put", "delete")

    def resolve_instructor_id(self, obj):
        # ``obj`` is a Module here; bubble up to its course's instructor.
        return getattr(obj.course, "instructor_id", None)

    def _get_course(self) -> Course:
        try:
            return Course.objects.select_related("instructor").get(
                pk=self.kwargs["course_pk"]
            )
        except Course.DoesNotExist as exc:
            raise NotFound("Course not found") from exc

    def get_queryset(self):
        course = self._get_course()
        # Visibility: admin sees all, instructor sees own, students see modules of
        # courses they are enrolled in.
        user = self.request.user
        if user.role == UserRole.INSTRUCTOR and course.instructor_id != user.id:
            return Module.objects.none()
        if user.role == UserRole.STUDENT and not course.enrollments.filter(
            student=user
        ).exists():
            return Module.objects.none()
        return ModuleService.list_for_course(course)

    def create(self, request, *args, **kwargs):
        course = self._get_course()
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = dict(serializer.validated_data)
        module = ModuleService.create(actor=request.user, course=course, data=data)
        return Response(self.get_serializer(module).data, status=status.HTTP_201_CREATED)

    def update(self, request, *args, **kwargs):
        partial = kwargs.pop("partial", False)
        module = self.get_object()
        serializer = self.get_serializer(module, data=request.data, partial=partial)
        serializer.is_valid(raise_exception=True)
        data = dict(serializer.validated_data)
        module = ModuleService.update(module, actor=request.user, data=data)
        return Response(self.get_serializer(module).data)

    def destroy(self, request, *args, **kwargs):
        ModuleService.delete(self.get_object(), actor=request.user)
        return Response(status=status.HTTP_204_NO_CONTENT)
