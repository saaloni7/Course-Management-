from rest_framework import serializers

from apps.grades.models import Grade


class GradeSerializer(serializers.ModelSerializer):
    class Meta:
        model = Grade
        fields = (
            "id",
            "enrollment",
            "assignment",
            "submission",
            "points_earned",
            "max_points",
            "percentage",
            "feedback",
            "graded_by",
            "created_at",
            "updated_at",
        )
        read_only_fields = (
            "id",
            "max_points",
            "percentage",
            "graded_by",
            "created_at",
            "updated_at",
        )


class GradeCreateSerializer(serializers.Serializer):
    enrollment = serializers.UUIDField()
    assignment = serializers.UUIDField()
    points_earned = serializers.FloatField(min_value=0)
    feedback = serializers.CharField(required=False, allow_blank=True, max_length=2000)


class GradeUpdateSerializer(serializers.Serializer):
    points_earned = serializers.FloatField(min_value=0, required=False)
    feedback = serializers.CharField(required=False, allow_blank=True, max_length=2000)


class CourseGradeBlock(serializers.Serializer):
    course_id = serializers.UUIDField()
    course_code = serializers.CharField()
    course_title = serializers.CharField()
    credits = serializers.IntegerField()
    weighted_score = serializers.FloatField()
    total_weight = serializers.FloatField()
    course_percentage = serializers.FloatField()
    letter_grade = serializers.CharField()
    grades = GradeSerializer(many=True)


class StudentGradeReport(serializers.Serializer):
    student_id = serializers.UUIDField()
    gpa_percentage = serializers.FloatField()
    letter_grade = serializers.CharField()
    total_weighted_score = serializers.FloatField()
    total_weight = serializers.FloatField()
    courses = CourseGradeBlock(many=True)
