import {
  Box,
  Button,
  Chip,
  Container,
  Divider,
  LinearProgress,
  List,
  ListItem,
  ListItemText,
  Paper,
  Stack,
  Typography,
} from "@mui/material";
import UploadFileIcon from "@mui/icons-material/UploadFile";
import VisibilityIcon from "@mui/icons-material/Visibility";
import DeleteIcon from "@mui/icons-material/Delete";
import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";

import { LoadingSkeleton } from "@/components/common/LoadingSkeleton";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/hooks/useToast";
import { assignmentService } from "@/services/assignmentService";
import { extractApiError } from "@/services/api";
import { submissionService } from "@/services/submissionService";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { clearSelected, fetchCourseById } from "@/store/slices/coursesSlice";
import {
  enrollInCourse,
  fetchMyEnrollments,
} from "@/store/slices/enrollmentsSlice";
import type { Assignment, Submission } from "@/types";
import { formatDate } from "@/utils/format";

export default function CourseDetailPage() {
  const { courseId = "" } = useParams<{ courseId: string }>();
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const toast = useToast();
  const course = useAppSelector((s) => s.courses.selected);
  const enrollments = useAppSelector((s) => s.enrollments.items);
  const { isStudent, isAuthenticated, user } = useAuth();

  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [assignmentsLoading, setAssignmentsLoading] = useState(false);
  const [enrolling, setEnrolling] = useState(false);
  const [mySubmissions, setMySubmissions] = useState<Submission[]>([]);
  const [uploadingForId, setUploadingForId] = useState<string | null>(null);
  const fileInputs = useRef<Record<string, HTMLInputElement | null>>({});

  useEffect(() => {
    if (courseId) dispatch(fetchCourseById(courseId));
    return () => void dispatch(clearSelected());
  }, [courseId, dispatch]);

  useEffect(() => {
    if (!courseId) return;
    let cancelled = false;
    setAssignmentsLoading(true);
    assignmentService
      .list(courseId)
      .then((items) => !cancelled && setAssignments(items))
      .catch((err) => !cancelled && toast.error(extractApiError(err)))
      .finally(() => !cancelled && setAssignmentsLoading(false));
    return () => {
      cancelled = true;
    };
  }, [courseId, toast]);

  const isEnrolled = useMemo(
    () => enrollments.some((e) => e.course_id === courseId),
    [enrollments, courseId],
  );

  const reloadMySubmissions = async () => {
    if (!user || !isStudent) return;
    try {
      const items = await submissionService.listForStudent(user.id);
      setMySubmissions(items);
    } catch {
      // silent — feature is optional
    }
  };

  useEffect(() => {
    reloadMySubmissions();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, isStudent, courseId]);

  const submissionsByAssignment = useMemo(() => {
    const m = new Map<string, Submission>();
    mySubmissions.forEach((s) => m.set(s.assignment_id, s));
    return m;
  }, [mySubmissions]);

  const handleUploadFile = async (
    assignment: Assignment,
    file: File | null,
  ) => {
    if (!file) return;
    if (file.type !== "application/pdf") {
      toast.error("Please choose a PDF file");
      return;
    }
    setUploadingForId(assignment.id);
    try {
      await submissionService.upload(assignment.id, file);
      toast.success(`Uploaded ${file.name}`);
      reloadMySubmissions();
    } catch (err) {
      toast.error(extractApiError(err));
    } finally {
      setUploadingForId(null);
      const el = fileInputs.current[assignment.id];
      if (el) el.value = "";
    }
  };

  const handleDeleteSubmission = async (sub: Submission) => {
    if (!confirm(`Delete submission "${sub.file_name}"?`)) return;
    try {
      await submissionService.remove(sub.id);
      toast.success("Submission removed");
      reloadMySubmissions();
    } catch (err) {
      toast.error(extractApiError(err));
    }
  };

  const handleViewSubmission = async (sub: Submission) => {
    try {
      const blob = await submissionService.downloadBlob(sub.id);
      const url = URL.createObjectURL(blob);
      window.open(url, "_blank", "noopener,noreferrer");
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (err) {
      toast.error(extractApiError(err));
    }
  };

  const fillRate = useMemo(() => {
    if (!course) return 0;
    if (course.capacity <= 0) return 0;
    return Math.min(100, Math.round((course.enrolled_count / course.capacity) * 100));
  }, [course]);

  const handleEnroll = async () => {
    if (!course) return;
    setEnrolling(true);
    const result = await dispatch(enrollInCourse({ course_id: course.id }));
    if (enrollInCourse.fulfilled.match(result)) {
      toast.success(`Enrolled in ${course.code}`);
      if (user) dispatch(fetchMyEnrollments(user.id));
      dispatch(fetchCourseById(course.id));
    } else if (typeof result.payload === "string") {
      toast.error(result.payload);
    }
    setEnrolling(false);
  };

  if (!course) {
    return (
      <Container maxWidth="lg" sx={{ py: 4 }}>
        <LoadingSkeleton rows={8} height={32} />
      </Container>
    );
  }

  return (
    <Container maxWidth="lg" sx={{ py: { xs: 2, md: 4 } }}>
      <Button onClick={() => navigate(-1)} sx={{ mb: 2 }} size="small">
        ← Back
      </Button>

      <Paper variant="outlined" sx={{ p: { xs: 3, md: 4 } }}>
        <Stack
          direction={{ xs: "column", md: "row" }}
          spacing={3}
          justifyContent="space-between"
          alignItems={{ xs: "flex-start", md: "center" }}
        >
          <Box>
            <Typography variant="overline" color="primary" sx={{ letterSpacing: 1.5 }}>
              {course.code}
            </Typography>
            <Typography variant="h4" sx={{ mb: 1 }}>
              {course.title}
            </Typography>
            <Stack direction="row" spacing={1} flexWrap="wrap">
              <Chip label={`${course.credits} credits`} />
              <Chip color="primary" label={course.status} />
              {course.start_date && <Chip label={`Starts ${formatDate(course.start_date)}`} />}
              {course.end_date && <Chip label={`Ends ${formatDate(course.end_date)}`} />}
            </Stack>
          </Box>

          {isAuthenticated && isStudent && (
            <Button
              variant="contained"
              size="large"
              onClick={handleEnroll}
              disabled={enrolling || isEnrolled || course.status !== "PUBLISHED"}
            >
              {isEnrolled
                ? "Already enrolled"
                : enrolling
                  ? "Enrolling…"
                  : "Enroll in this course"}
            </Button>
          )}
        </Stack>

        <Divider sx={{ my: 3 }} />

        <Typography variant="body1" sx={{ mb: 3, whiteSpace: "pre-wrap" }}>
          {course.description ?? "No description provided."}
        </Typography>

        <Box sx={{ mb: 4 }}>
          <Stack direction="row" justifyContent="space-between" sx={{ mb: 1 }}>
            <Typography variant="subtitle2">Enrollment</Typography>
            <Typography variant="body2" color="text.secondary">
              {course.enrolled_count} / {course.capacity} ·{" "}
              {course.available_seats} seats left
            </Typography>
          </Stack>
          <LinearProgress variant="determinate" value={fillRate} sx={{ height: 8, borderRadius: 4 }} />
        </Box>

        <Typography variant="h6" sx={{ mb: 1.5 }}>
          Assignments
        </Typography>
        {assignmentsLoading ? (
          <LoadingSkeleton rows={3} />
        ) : assignments.length === 0 ? (
          <Typography color="text.secondary">No assignments published yet.</Typography>
        ) : (
          <List dense>
            {assignments.map((assignment) => {
              const sub = submissionsByAssignment.get(assignment.id);
              const uploading = uploadingForId === assignment.id;
              return (
                <ListItem
                  key={assignment.id}
                  divider
                  sx={{ flexWrap: "wrap", py: 1.5 }}
                  secondaryAction={
                    isStudent && isEnrolled ? (
                      <Stack direction="row" spacing={1} alignItems="center">
                        {sub && (
                          <Chip
                            size="small"
                            color="success"
                            label="Submitted"
                            variant="outlined"
                          />
                        )}
                        {sub && (
                          <Button
                            size="small"
                            startIcon={<VisibilityIcon />}
                            onClick={() => handleViewSubmission(sub)}
                          >
                            View
                          </Button>
                        )}
                        <input
                          ref={(el) => {
                            fileInputs.current[assignment.id] = el;
                          }}
                          type="file"
                          accept="application/pdf"
                          hidden
                          onChange={(e) =>
                            handleUploadFile(
                              assignment,
                              e.target.files?.[0] ?? null,
                            )
                          }
                        />
                        <Button
                          size="small"
                          variant="outlined"
                          startIcon={<UploadFileIcon />}
                          disabled={uploading}
                          onClick={() =>
                            fileInputs.current[assignment.id]?.click()
                          }
                        >
                          {uploading ? "Uploading…" : sub ? "Replace PDF" : "Upload PDF"}
                        </Button>
                        {sub && (
                          <Button
                            size="small"
                            color="error"
                            startIcon={<DeleteIcon />}
                            onClick={() => handleDeleteSubmission(sub)}
                          >
                            Remove
                          </Button>
                        )}
                      </Stack>
                    ) : null
                  }
                >
                  <ListItemText
                    primary={assignment.title}
                    secondary={
                      <>
                        Max {assignment.max_points} pts · weight {assignment.weight}
                        {assignment.due_date && ` · due ${formatDate(assignment.due_date)}`}
                        {sub && (
                          <>
                            <br />
                            Your file: <strong>{sub.file_name}</strong> ·{" "}
                            {(sub.size_bytes / 1024).toFixed(1)} KB · uploaded{" "}
                            {formatDate(sub.created_at)}
                          </>
                        )}
                      </>
                    }
                  />
                </ListItem>
              );
            })}
          </List>
        )}
      </Paper>
    </Container>
  );
}
