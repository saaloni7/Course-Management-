from rest_framework import viewsets

from apps.assignments.models import Assignment
from apps.assignments.serializers import AssignmentSerializer
from apps.assignments.services import AssignmentService
from apps.common.permissions import ReadOnlyOrInstructor


class AssignmentViewSet(viewsets.ModelViewSet):
    queryset = Assignment.objects.select_related("course").all()
    serializer_class = AssignmentSerializer
    permission_classes = (ReadOnlyOrInstructor,)
    filterset_fields = ("course",)
    search_fields = ("title", "description")
    ordering_fields = ("due_date", "created_at")

    def get_queryset(self):
        qs = super().get_queryset()
        course_id = self.request.query_params.get("course_id") or self.request.query_params.get("course")
        if course_id:
            qs = qs.filter(course_id=course_id)
        return qs

    def perform_create(self, serializer):
        assignment = AssignmentService.create(
            actor=self.request.user, data=serializer.validated_data
        )
        serializer.instance = assignment

    def perform_update(self, serializer):
        assignment = AssignmentService.update(
            self.get_object(), actor=self.request.user, data=serializer.validated_data
        )
        serializer.instance = assignment

    def perform_destroy(self, instance):
        AssignmentService.delete(instance, actor=self.request.user)
