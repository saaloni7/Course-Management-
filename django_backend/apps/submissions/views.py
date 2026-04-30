from rest_framework import status
from rest_framework.parsers import FormParser, MultiPartParser
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.submissions.serializers import (
    GradeSubmissionSerializer,
    SubmissionSerializer,
    SubmissionUploadSerializer,
)
from apps.submissions.services import SubmissionService


class AssignmentSubmissionView(APIView):
    """`POST /assignments/{id}/submit` and `GET /assignments/{id}/submissions`."""

    permission_classes = (IsAuthenticated,)
    parser_classes = (MultiPartParser, FormParser)

    def post(self, request, assignment_id):
        upload = SubmissionUploadSerializer(data=request.data)
        upload.is_valid(raise_exception=True)
        submission = SubmissionService.submit_file(
            actor=request.user,
            assignment_id=assignment_id,
            uploaded_file=upload.validated_data["file"],
        )
        return Response(
            SubmissionSerializer(submission, context={"request": request}).data,
            status=status.HTTP_201_CREATED,
        )

    def get(self, request, assignment_id):
        items = SubmissionService.get_all_submissions(
            actor=request.user, assignment_id=assignment_id
        )
        return Response(
            SubmissionSerializer(items, many=True, context={"request": request}).data
        )


class GradeSubmissionView(APIView):
    """`PUT /assignments/{aid}/submissions/{sid}/grade`."""

    permission_classes = (IsAuthenticated,)

    def put(self, request, assignment_id, submission_id):
        payload = GradeSubmissionSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        submission = SubmissionService.grade_submission(
            actor=request.user,
            assignment_id=assignment_id,
            submission_id=submission_id,
            points_earned=payload.validated_data["points_earned"],
            feedback=payload.validated_data.get("feedback", ""),
        )
        return Response(
            SubmissionSerializer(submission, context={"request": request}).data
        )
