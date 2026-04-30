from rest_framework import serializers

from apps.submissions.models import Submission


class SubmissionUploadSerializer(serializers.Serializer):
    file = serializers.FileField()


class SubmissionSerializer(serializers.ModelSerializer):
    student_name = serializers.SerializerMethodField()
    file_download_link = serializers.SerializerMethodField()

    class Meta:
        model = Submission
        fields = (
            "id",
            "assignment",
            "student",
            "student_name",
            "file",
            "file_download_link",
            "submission_date",
            "is_late",
            "status",
            "feedback",
            "created_at",
            "updated_at",
        )
        read_only_fields = (
            "id",
            "student",
            "student_name",
            "file_download_link",
            "submission_date",
            "is_late",
            "status",
            "feedback",
            "created_at",
            "updated_at",
        )

    def get_student_name(self, obj) -> str:
        student = obj.student
        return f"{student.first_name} {student.last_name}".strip() or student.email

    def get_file_download_link(self, obj) -> str | None:
        if not obj.file:
            return None
        request = self.context.get("request")
        url = obj.file.url
        return request.build_absolute_uri(url) if request else url


class GradeSubmissionSerializer(serializers.Serializer):
    points_earned = serializers.FloatField(min_value=0)
    feedback = serializers.CharField(required=False, allow_blank=True, max_length=2000)
