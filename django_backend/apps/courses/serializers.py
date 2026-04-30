from rest_framework import serializers

from apps.courses.models import Course, Module


class ModuleSerializer(serializers.ModelSerializer):
    class Meta:
        model = Module
        fields = (
            "id",
            "course",
            "title",
            "description",
            "order",
            "created_at",
            "updated_at",
        )
        # ``course`` is sourced from the URL, never the body.
        read_only_fields = ("id", "course", "created_at", "updated_at")


class CourseSerializer(serializers.ModelSerializer):
    enrolled_count = serializers.SerializerMethodField()
    available_seats = serializers.SerializerMethodField()
    modules = ModuleSerializer(many=True, read_only=True)

    class Meta:
        model = Course
        fields = (
            "id",
            "code",
            "title",
            "description",
            "instructor",
            "capacity",
            "credits",
            "semester",
            "status",
            "start_date",
            "end_date",
            "enrolled_count",
            "available_seats",
            "modules",
            "created_at",
            "updated_at",
        )
        read_only_fields = (
            "id",
            "created_at",
            "updated_at",
            "enrolled_count",
            "available_seats",
            "modules",
        )
        extra_kwargs = {"instructor": {"required": False}}

    def get_enrolled_count(self, obj) -> int:
        return getattr(obj, "_enrolled_count", obj.enrollments.filter(status="ACTIVE").count())

    def get_available_seats(self, obj) -> int:
        return max(0, obj.capacity - self.get_enrolled_count(obj))

    def validate_code(self, value: str) -> str:
        return value.upper().strip()


class ManualEnrollSerializer(serializers.Serializer):
    student = serializers.UUIDField()


class StudentPerformanceSerializer(serializers.Serializer):
    """Shape returned by ``GET /courses/{id}/students/``."""

    student_id = serializers.UUIDField()
    email = serializers.EmailField()
    full_name = serializers.CharField()
    enrollment_id = serializers.UUIDField()
    enrollment_status = serializers.CharField()
    enrolled_at = serializers.DateTimeField()
    graded_assignments = serializers.IntegerField()
    average_percentage = serializers.FloatField()
    total_points_earned = serializers.FloatField()
    total_max_points = serializers.FloatField()
    course_gpa = serializers.FloatField()
    letter_grade = serializers.CharField()
