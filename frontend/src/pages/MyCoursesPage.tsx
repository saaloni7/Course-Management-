import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Box,
  Button,
  Chip,
  Container,
  IconButton,
  List,
  ListItem,
  ListItemText,
  Paper,
  Stack,
  Tooltip,
  Typography,
} from "@mui/material";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import UploadFileIcon from "@mui/icons-material/UploadFile";
import VisibilityIcon from "@mui/icons-material/Visibility";
import DeleteIcon from "@mui/icons-material/Delete";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link as RouterLink } from "react-router-dom";

import { LoadingSkeleton } from "@/components/common/LoadingSkeleton";
import {
  CourseForm,
  type CourseFormValues,
} from "@/components/courses/CourseForm";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/hooks/useToast";
import { assignmentService } from "@/services/assignmentService";
import { courseService } from "@/services/courseService";
import { extractApiError } from "@/services/api";
import { submissionService } from "@/services/submissionService";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { fetchCourses } from "@/store/slices/coursesSlice";
import {
  dropEnrollment,
  fetchMyEnrollments,
} from "@/store/slices/enrollmentsSlice";
import type { Assignment, Course, Submission } from "@/types";
import { formatDate } from "@/utils/format";

const STATUS_COLOR = {
  PENDING: "default",
  ACTIVE: "primary",
  COMPLETED: "success",
  DROPPED: "warning",
} as const;

export default function MyCoursesPage() {
  const dispatch = useAppDispatch();
  const toast = useToast();
  const { user, isInstructor } = useAuth();
  const enrollments = useAppSelector((s) => s.enrollments.items);
  const { items: catalog } = useAppSelector((s) => s.courses);
  const [taughtCourses, setTaughtCourses] = useState<Course[]>([]);
  const [loadingTaught, setLoadingTaught] = useState(false);
  const [droppingId, setDroppingId] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [assignmentsByCourse, setAssignmentsByCourse] = useState<
    Record<string, Assignment[]>
  >({});
  const [mySubmissions, setMySubmissions] = useState<Submission[]>([]);
  const [uploadingForId, setUploadingForId] = useState<string | null>(null);
  const fileInputs = useRef<Record<string, HTMLInputElement | null>>({});

  const reloadTaught = async () => {
    if (!user) return;
    setLoadingTaught(true);
    try {
      const { items } = await courseService.list({
        instructor_id: user.id,
        size: 50,
      });
      setTaughtCourses(items);
    } catch (err) {
      toast.error(extractApiError(err));
    } finally {
      setLoadingTaught(false);
    }
  };

  const handleCreate = async (values: CourseFormValues) => {
    setCreating(true);
    try {
      await courseService.create({
        ...values,
        description: values.description || undefined,
      });
      toast.success(`Course ${values.code.toUpperCase()} created`);
      setCreateOpen(false);
      await reloadTaught();
      dispatch(fetchCourses({ page: 1, size: 100 }));
    } catch (err) {
      toast.error(extractApiError(err));
    } finally {
      setCreating(false);
    }
  };

  useEffect(() => {
    if (!user) return;
    dispatch(fetchMyEnrollments(user.id));
    dispatch(fetchCourses({ page: 1, size: 100 }));
  }, [dispatch, user]);

  const reloadMySubmissions = async () => {
    if (!user) return;
    try {
      const items = await submissionService.listForStudent(user.id);
      setMySubmissions(items);
    } catch {
      // optional feature; ignore
    }
  };

  useEffect(() => {
    reloadMySubmissions();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  useEffect(() => {
    if (enrollments.length === 0) {
      setAssignmentsByCourse({});
      return;
    }
    let cancelled = false;
    Promise.all(
      enrollments.map(async (e) => {
        const items = await assignmentService.list(e.course_id).catch(
          () => [] as Assignment[],
        );
        return [e.course_id, items] as const;
      }),
    ).then((entries) => {
      if (cancelled) return;
      const map: Record<string, Assignment[]> = {};
      entries.forEach(([cid, items]) => {
        map[cid] = items;
      });
      setAssignmentsByCourse(map);
    });
    return () => {
      cancelled = true;
    };
  }, [enrollments]);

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

  useEffect(() => {
    if (!user || !isInstructor) return;
    let cancelled = false;
    setLoadingTaught(true);
    courseService
      .list({ instructor_id: user.id, size: 50 })
      .then(({ items }) => !cancelled && setTaughtCourses(items))
      .catch((err) => !cancelled && toast.error(extractApiError(err)))
      .finally(() => !cancelled && setLoadingTaught(false));
    return () => {
      cancelled = true;
    };
  }, [user, isInstructor, toast]);

  const courseLookup = useMemo(() => {
    const map = new Map<string, Course>();
    catalog.forEach((c) => map.set(c.id, c));
    return map;
  }, [catalog]);

  const handleDrop = async (id: string) => {
    setDroppingId(id);
    const result = await dispatch(dropEnrollment(id));
    if (dropEnrollment.fulfilled.match(result)) {
      toast.success("Enrollment dropped");
    } else if (typeof result.payload === "string") {
      toast.error(result.payload);
    }
    setDroppingId(null);
  };

  return (
    <Container maxWidth="lg" sx={{ py: { xs: 2, md: 4 } }}>
      <Typography variant="h4" sx={{ mb: 1 }}>
        My courses
      </Typography>
      <Typography color="text.secondary" sx={{ mb: 3 }}>
        Courses you&apos;re enrolled in{isInstructor && " or teaching"}.
      </Typography>

      <Typography variant="h6" sx={{ mb: 1.5 }}>
        Enrollments
      </Typography>
      {enrollments.length === 0 ? (
        <Paper variant="outlined" sx={{ p: 4, textAlign: "center", mb: 4 }}>
          <Typography color="text.secondary" gutterBottom>
            You aren&apos;t enrolled in any courses yet.
          </Typography>
          <Button component={RouterLink} to="/courses" variant="contained">
            Browse catalog
          </Button>
        </Paper>
      ) : (
        <Stack spacing={2} sx={{ mb: 8 }}>
          {enrollments.map((enrollment) => {
            const course = courseLookup.get(enrollment.course_id);
            const courseAssignments =
              assignmentsByCourse[enrollment.course_id] ?? [];
            const submittedCount = courseAssignments.filter((a) =>
              submissionsByAssignment.has(a.id),
            ).length;
            return (
              <Accordion
                key={enrollment.id}
                defaultExpanded={courseAssignments.length > 0}
                disableGutters
              >
                <AccordionSummary expandIcon={<ExpandMoreIcon />}>
                  <Stack
                    direction={{ xs: "column", sm: "row" }}
                    spacing={1.5}
                    sx={{ width: "100%", pr: 2 }}
                    alignItems={{ sm: "center" }}
                    justifyContent="space-between"
                  >
                    <Stack direction="row" spacing={1.5} alignItems="center">
                      <Typography variant="overline" color="primary">
                        {course?.code ?? "—"}
                      </Typography>
                      <Typography variant="subtitle1">
                        {course?.title ?? "Course details unavailable"}
                      </Typography>
                    </Stack>
                    <Stack direction="row" spacing={1} alignItems="center">
                      <Chip
                        size="small"
                        color={STATUS_COLOR[enrollment.status]}
                        label={enrollment.status}
                      />
                      <Chip
                        size="small"
                        variant="outlined"
                        label={`${submittedCount}/${courseAssignments.length} submitted`}
                      />
                    </Stack>
                  </Stack>
                </AccordionSummary>
                <AccordionDetails sx={{ pt: 0 }}>
                  <Stack
                    direction="row"
                    spacing={1}
                    sx={{ mb: 1.5 }}
                  >
                    <Button
                      component={RouterLink}
                      to={`/courses/${enrollment.course_id}`}
                      size="small"
                    >
                      Open course page
                    </Button>
                    <Button
                      size="small"
                      color="warning"
                      disabled={droppingId === enrollment.id}
                      onClick={() => handleDrop(enrollment.id)}
                    >
                      {droppingId === enrollment.id ? "Dropping…" : "Drop"}
                    </Button>
                  </Stack>

                  <Typography variant="overline" color="text.secondary">
                    Assignments
                  </Typography>
                  {courseAssignments.length === 0 ? (
                    <Typography color="text.secondary" sx={{ py: 1 }}>
                      No assignments published yet.
                    </Typography>
                  ) : (
                    <List dense>
                      {courseAssignments.map((assignment) => {
                        const sub = submissionsByAssignment.get(assignment.id);
                        const uploading = uploadingForId === assignment.id;
                        return (
                          <ListItem
                            key={assignment.id}
                            divider
                            sx={{ flexWrap: "wrap", py: 1.25, gap: 1 }}
                          >
                            <ListItemText
                              sx={{ flex: "1 1 240px" }}
                              primary={
                                <Stack
                                  direction="row"
                                  spacing={1}
                                  alignItems="center"
                                >
                                  <span>{assignment.title}</span>
                                  {sub && (
                                    <Chip
                                      size="small"
                                      color="success"
                                      variant="outlined"
                                      label="Submitted"
                                    />
                                  )}
                                </Stack>
                              }
                              secondary={
                                <>
                                  Max {assignment.max_points} pts · weight{" "}
                                  {assignment.weight}
                                  {assignment.due_date &&
                                    ` · due ${formatDate(assignment.due_date)}`}
                                  {sub && (
                                    <>
                                      <br />
                                      Your file: <strong>{sub.file_name}</strong>{" "}
                                      · {(sub.size_bytes / 1024).toFixed(1)} KB ·
                                      uploaded {formatDate(sub.created_at)}
                                    </>
                                  )}
                                </>
                              }
                            />
                            <Stack
                              direction="row"
                              spacing={0.5}
                              alignItems="center"
                            >
                              {sub && (
                                <Tooltip title="Open PDF in new tab">
                                  <IconButton
                                    size="small"
                                    onClick={() => handleViewSubmission(sub)}
                                  >
                                    <VisibilityIcon fontSize="small" />
                                  </IconButton>
                                </Tooltip>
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
                                {uploading
                                  ? "Uploading…"
                                  : sub
                                    ? "Replace PDF"
                                    : "Upload PDF"}
                              </Button>
                              {sub && (
                                <Tooltip title="Remove submission">
                                  <IconButton
                                    size="small"
                                    color="error"
                                    onClick={() => handleDeleteSubmission(sub)}
                                  >
                                    <DeleteIcon fontSize="small" />
                                  </IconButton>
                                </Tooltip>
                              )}
                            </Stack>
                          </ListItem>
                        );
                      })}
                    </List>
                  )}
                </AccordionDetails>
              </Accordion>
            );
          })}
        </Stack>
      )}

      {isInstructor && (
        <>
          <Stack
            direction={{ xs: "column", sm: "row" }}
            justifyContent="space-between"
            alignItems={{ sm: "center" }}
            spacing={1}
            sx={{ mb: 1.5 }}
          >
            <Typography variant="h6">Courses you teach</Typography>
            <Button variant="contained" onClick={() => setCreateOpen(true)}>
              + New course
            </Button>
          </Stack>
          {loadingTaught ? (
            <LoadingSkeleton rows={3} />
          ) : taughtCourses.length === 0 ? (
            <Paper variant="outlined" sx={{ p: 4, textAlign: "center" }}>
              <Typography color="text.secondary">
                You aren&apos;t assigned as instructor on any course yet.
              </Typography>
            </Paper>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {taughtCourses.map((course) => (
                <Paper
                  key={course.id}
                  variant="outlined"
                  sx={{ p: 2.5, height: "100%" }}
                >
                  <Stack spacing={1.5}>
                    <Typography variant="overline" color="primary">
                      {course.code}
                    </Typography>
                    <Typography variant="h6" sx={{ minHeight: "3em" }}>
                      {course.title}
                    </Typography>
                    <Box>
                      <Chip size="small" label={course.status} />
                    </Box>
                    <Stack direction="row" spacing={1}>
                      <Button
                        component={RouterLink}
                        to={`/courses/${course.id}`}
                        size="small"
                      >
                        View
                      </Button>
                      <Button
                        component={RouterLink}
                        to={`/courses/${course.id}/manage`}
                        variant="contained"
                        size="small"
                      >
                        Manage
                      </Button>
                    </Stack>
                  </Stack>
                </Paper>
              ))}
            </div>
          )}
        </>
      )}

      <CourseForm
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        onSubmit={handleCreate}
        submitting={creating}
        title="Create a new course"
      />
    </Container>
  );
}
