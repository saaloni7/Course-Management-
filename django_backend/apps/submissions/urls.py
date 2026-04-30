from django.urls import path

from apps.submissions.views import AssignmentSubmissionView, GradeSubmissionView

# Mounted at /api/v1/submissions/
urlpatterns = [
    path(
        "assignments/<uuid:assignment_id>",
        AssignmentSubmissionView.as_view(),
        name="assignment-submissions",
    ),
    path(
        "assignments/<uuid:assignment_id>/submit",
        AssignmentSubmissionView.as_view(),
        name="assignment-submit",
    ),
    path(
        "assignments/<uuid:assignment_id>/submissions/<uuid:submission_id>/grade",
        GradeSubmissionView.as_view(),
        name="submission-grade",
    ),
]
