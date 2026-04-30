from rest_framework import serializers

from apps.enrollments.models import Enrollment


class EnrollmentSerializer(serializers.ModelSerializer):
    class Meta:
        model = Enrollment
        fields = (
            "id",
            "student",
            "course",
            "status",
            "enrollment_date",
            "created_at",
            "updated_at",
        )
        read_only_fields = ("id", "enrollment_date", "created_at", "updated_at")


class EnrollmentCreateSerializer(serializers.Serializer):
    course = serializers.UUIDField()
    student = serializers.UUIDField(required=False, allow_null=True)


class EnrollmentStatusSerializer(serializers.Serializer):
    status = serializers.ChoiceField(choices=["PENDING", "ACTIVE", "COMPLETED", "DROPPED"])
