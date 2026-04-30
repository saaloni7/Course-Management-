import {
  Box,
  Button,
  Chip,
  Container,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  LinearProgress,
  MenuItem,
  Paper,
  Stack,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Tabs,
  TextField,
  Tooltip,
  Typography,
} from "@mui/material";
import DeleteIcon from "@mui/icons-material/Delete";
import EditIcon from "@mui/icons-material/Edit";
import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect, useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { Link as RouterLink, useNavigate, useParams } from "react-router-dom";
import { z } from "zod";

import {
  CourseForm,
  type CourseFormValues,
} from "@/components/courses/CourseForm";
import { LoadingSkeleton } from "@/components/common/LoadingSkeleton";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/hooks/useToast";
import { extractApiError } from "@/services/api";
import { assignmentService } from "@/services/assignmentService";
import { courseService } from "@/services/courseService";
import { enrollmentService } from "@/services/enrollmentService";
import { gradeService } from "@/services/gradeService";
import { submissionService } from "@/services/submissionService";
import { userService } from "@/services/userService";
import type {
  Assignment,
  CourseDetail,
  Enrollment,
  EnrollmentStatus,
  Grade,
  Submission,
  User,
} from "@/types";
import { formatDate, formatPercent, fullName } from "@/utils/format";

const ENROLLMENT_STATUS_OPTIONS: { value: EnrollmentStatus; label: string }[] = [
  { value: "ACTIVE", label: "Active" },
  { value: "PENDING", label: "Pending" },
  { value: "COMPLETED", label: "Completed" },
  { value: "DROPPED", label: "Dropped" },
];

const assignmentSchema = z.object({
  title: z.string().min(1, "Title is required").max(255),
  description: z.string().max(2000).optional().or(z.literal("")),
  max_points: z.coerce.number().gt(0, "Must be > 0"),
  weight: z.coerce.number().min(0, "Must be ≥ 0"),
  due_date: z.string().optional().or(z.literal("")),
});

type AssignmentFormValues = z.infer<typeof assignmentSchema>;

const gradeSchema = z.object({
  points: z.coerce.number().min(0),
  feedback: z.string().max(2000).optional().or(z.literal("")),
});

type GradeFormValues = z.infer<typeof gradeSchema>;

export default function CourseManagePage() {
  const { courseId = "" } = useParams<{ courseId: string }>();
  const navigate = useNavigate();
  const toast = useToast();
  const { user, isAdmin, isInstructor } = useAuth();

  const [tab, setTab] = useState(0);
  const [course, setCourse] = useState<CourseDetail | null>(null);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [enrollments, setEnrollments] = useState<Enrollment[]>([]);
  const [students, setStudents] = useState<Record<string, User>>({});
  const [gradesByEnrollment, setGradesByEnrollment] = useState<Record<string, Grade[]>>(
    {},
  );
  const [loading, setLoading] = useState(true);

  const [editOpen, setEditOpen] = useState(false);
  const [editing, setEditing] = useState(false);

  const [assignmentDialog, setAssignmentDialog] = useState<{
    open: boolean;
    initial?: Assignment;
  }>({ open: false });
  const [savingAssignment, setSavingAssignment] = useState(false);

  const [gradeDialog, setGradeDialog] = useState<{
    open: boolean;
    enrollment: Enrollment | null;
    assignment: Assignment | null;
    existing?: Grade | null;
  }>({ open: false, enrollment: null, assignment: null });
  const [savingGrade, setSavingGrade] = useState(false);

  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [submissionsLoading, setSubmissionsLoading] = useState(false);
  const [analyzingId, setAnalyzingId] = useState<string | null>(null);
  const [detailSubmission, setDetailSubmission] = useState<Submission | null>(
    null,
  );

  const ownsCourse = useMemo(() => {
    if (!course || !user) return false;
    return isAdmin || (isInstructor && course.instructor_id === user.id);
  }, [course, user, isAdmin, isInstructor]);

  const loadAll = async () => {
    if (!courseId) return;
    setLoading(true);
    try {
      const [c, a, e] = await Promise.all([
        courseService.get(courseId),
        assignmentService.list(courseId),
        enrollmentService.list({ course_id: courseId, size: 100 }),
      ]);
      setCourse(c);
      setAssignments(a);
      setEnrollments(e);

      // load student profiles + grades in parallel
      const studentMap: Record<string, User> = {};
      const gradeMap: Record<string, Grade[]> = {};
      await Promise.all(
        e.map(async (enr) => {
          const [u, grades] = await Promise.all([
            userService.get(enr.student_id).catch(() => null),
            gradeService.listForEnrollment(enr.id).catch(() => []),
          ]);
          if (u) studentMap[enr.student_id] = u;
          gradeMap[enr.id] = grades;
        }),
      );
      setStudents(studentMap);
      setGradesByEnrollment(gradeMap);
    } catch (err) {
      toast.error(extractApiError(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [courseId]);

  const loadSubmissions = async (forAssignments: Assignment[]) => {
    if (forAssignments.length === 0) {
      setSubmissions([]);
      return;
    }
    setSubmissionsLoading(true);
    try {
      const lists = await Promise.all(
        forAssignments.map((a) =>
          submissionService.listForAssignment(a.id).catch(() => [] as Submission[]),
        ),
      );
      setSubmissions(lists.flat());
    } finally {
      setSubmissionsLoading(false);
    }
  };

  useEffect(() => {
    loadSubmissions(assignments);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [assignments]);

  const handleAnalyze = async (sub: Submission) => {
    setAnalyzingId(sub.id);
    try {
      const updated = await submissionService.analyze(sub.id);
      setSubmissions((prev) =>
        prev.map((s) => (s.id === updated.id ? updated : s)),
      );
      setDetailSubmission(updated);
      toast.success("Analysis complete");
    } catch (err) {
      toast.error(extractApiError(err));
    } finally {
      setAnalyzingId(null);
    }
  };

  const handleViewSubmissionFile = async (sub: Submission) => {
    try {
      const blob = await submissionService.downloadBlob(sub.id);
      const url = URL.createObjectURL(blob);
      window.open(url, "_blank", "noopener,noreferrer");
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (err) {
      toast.error(extractApiError(err));
    }
  };

  const handleGradeFromSubmission = (sub: Submission) => {
    const enrollment = enrollments.find((e) => e.id === sub.enrollment_id);
    const assignment = assignments.find((a) => a.id === sub.assignment_id);
    if (!enrollment || !assignment) return;
    const existing = (gradesByEnrollment[enrollment.id] ?? []).find(
      (g) => g.assignment_id === assignment.id,
    );
    setGradeDialog({
      open: true,
      enrollment,
      assignment,
      existing: existing ?? null,
    });
  };

  if (loading) {
    return (
      <Container maxWidth="lg" sx={{ py: 4 }}>
        <LoadingSkeleton rows={6} height={32} />
      </Container>
    );
  }
  if (!course) return null;

  const handleEdit = async (values: CourseFormValues) => {
    setEditing(true);
    try {
      await courseService.update(course.id, {
        title: values.title,
        description: values.description || undefined,
        credits: values.credits,
        capacity: values.capacity,
        status: values.status,
      });
      toast.success("Course updated");
      setEditOpen(false);
      loadAll();
    } catch (err) {
      toast.error(extractApiError(err));
    } finally {
      setEditing(false);
    }
  };

  const handleDeleteCourse = async () => {
    if (!confirm(`Delete course ${course.code}? This cannot be undone.`)) return;
    try {
      await courseService.remove(course.id);
      toast.success("Course deleted");
      navigate("/my-courses", { replace: true });
    } catch (err) {
      toast.error(extractApiError(err));
    }
  };

  return (
    <Container maxWidth="lg" sx={{ py: { xs: 2, md: 4 } }}>
      <Button onClick={() => navigate(-1)} size="small" sx={{ mb: 2 }}>
        ← Back
      </Button>

      <Stack
        direction={{ xs: "column", md: "row" }}
        justifyContent="space-between"
        alignItems={{ md: "center" }}
        spacing={2}
        sx={{ mb: 3 }}
      >
        <Box>
          <Typography variant="overline" color="primary" sx={{ letterSpacing: 1.5 }}>
            {course.code}
          </Typography>
          <Typography variant="h4">{course.title}</Typography>
          <Stack direction="row" spacing={1} sx={{ mt: 1 }}>
            <Chip label={course.status} color="primary" size="small" />
            <Chip label={`${course.credits} credits`} size="small" />
            <Chip
              label={`${course.enrolled_count}/${course.capacity} enrolled`}
              size="small"
            />
          </Stack>
        </Box>
        {ownsCourse && (
          <Stack direction="row" spacing={1}>
            <Button
              component={RouterLink}
              to={`/courses/${course.id}`}
              variant="outlined"
            >
              Public view
            </Button>
            <Button variant="contained" onClick={() => setEditOpen(true)}>
              Edit course
            </Button>
            <Button color="error" onClick={handleDeleteCourse}>
              Delete
            </Button>
          </Stack>
        )}
      </Stack>

      <Tabs value={tab} onChange={(_, v) => setTab(v)} sx={{ mb: 2 }}>
        <Tab label={`Assignments (${assignments.length})`} />
        <Tab label={`Students (${enrollments.length})`} />
        <Tab label="Gradebook" />
        <Tab label={`Submissions (${submissions.length})`} />
      </Tabs>

      {tab === 0 && (
        <AssignmentsTab
          assignments={assignments}
          ownsCourse={ownsCourse}
          onCreate={() => setAssignmentDialog({ open: true })}
          onEdit={(a) => setAssignmentDialog({ open: true, initial: a })}
          onDelete={async (a) => {
            if (!confirm(`Delete assignment "${a.title}"?`)) return;
            try {
              await assignmentService.remove(a.id);
              toast.success("Assignment deleted");
              loadAll();
            } catch (err) {
              toast.error(extractApiError(err));
            }
          }}
        />
      )}

      {tab === 1 && (
        <StudentsTab
          enrollments={enrollments}
          students={students}
          assignments={assignments}
          grades={gradesByEnrollment}
          ownsCourse={ownsCourse}
          onStatusChange={async (enr, status) => {
            try {
              await enrollmentService.update(enr.id, { status });
              toast.success(`Updated to ${status}`);
              loadAll();
            } catch (err) {
              toast.error(extractApiError(err));
            }
          }}
          onUnenroll={async (enr) => {
            const name = students[enr.student_id]
              ? fullName(
                  students[enr.student_id].first_name,
                  students[enr.student_id].last_name,
                )
              : enr.student_id;
            if (!confirm(`Remove ${name} from this course?`)) return;
            try {
              await enrollmentService.unenroll(enr.id);
              toast.success("Student removed");
              loadAll();
            } catch (err) {
              toast.error(extractApiError(err));
            }
          }}
        />
      )}

      {tab === 2 && (
        <GradebookTab
          assignments={assignments}
          enrollments={enrollments}
          students={students}
          grades={gradesByEnrollment}
          ownsCourse={ownsCourse}
          onCellClick={(enrollment, assignment, existing) =>
            setGradeDialog({
              open: true,
              enrollment,
              assignment,
              existing: existing ?? null,
            })
          }
        />
      )}

      {tab === 3 && (
        <SubmissionsTab
          assignments={assignments}
          enrollments={enrollments}
          students={students}
          submissions={submissions}
          loading={submissionsLoading}
          analyzingId={analyzingId}
          ownsCourse={ownsCourse}
          onView={handleViewSubmissionFile}
          onAnalyze={handleAnalyze}
          onShowDetail={(s) => setDetailSubmission(s)}
          onGrade={handleGradeFromSubmission}
        />
      )}

      <SubmissionDetailDialog
        submission={detailSubmission}
        assignment={
          detailSubmission
            ? assignments.find((a) => a.id === detailSubmission.assignment_id) ??
              null
            : null
        }
        student={
          detailSubmission ? students[detailSubmission.student_id] ?? null : null
        }
        analyzing={analyzingId === detailSubmission?.id}
        onClose={() => setDetailSubmission(null)}
        onView={() => detailSubmission && handleViewSubmissionFile(detailSubmission)}
        onAnalyze={() => detailSubmission && handleAnalyze(detailSubmission)}
        onGrade={() => detailSubmission && handleGradeFromSubmission(detailSubmission)}
      />

      <CourseForm
        open={editOpen}
        onClose={() => setEditOpen(false)}
        onSubmit={handleEdit}
        initial={course}
        submitting={editing}
        title={`Edit ${course.code}`}
      />

      <AssignmentDialog
        open={assignmentDialog.open}
        initial={assignmentDialog.initial}
        submitting={savingAssignment}
        onClose={() => setAssignmentDialog({ open: false })}
        onSubmit={async (values) => {
          setSavingAssignment(true);
          try {
            const payload = {
              title: values.title,
              description: values.description || undefined,
              max_points: values.max_points,
              weight: values.weight,
              due_date: values.due_date || undefined,
            };
            if (assignmentDialog.initial) {
              await assignmentService.update(
                assignmentDialog.initial.id,
                payload,
              );
              toast.success("Assignment updated");
            } else {
              await assignmentService.create({
                ...payload,
                course_id: course.id,
              });
              toast.success("Assignment created");
            }
            setAssignmentDialog({ open: false });
            loadAll();
          } catch (err) {
            toast.error(extractApiError(err));
          } finally {
            setSavingAssignment(false);
          }
        }}
      />

      <GradeDialog
        open={gradeDialog.open}
        enrollment={gradeDialog.enrollment}
        assignment={gradeDialog.assignment}
        existing={gradeDialog.existing}
        student={
          gradeDialog.enrollment
            ? students[gradeDialog.enrollment.student_id]
            : undefined
        }
        submitting={savingGrade}
        onClose={() =>
          setGradeDialog({ open: false, enrollment: null, assignment: null })
        }
        onSubmit={async (values) => {
          if (!gradeDialog.enrollment || !gradeDialog.assignment) return;
          setSavingGrade(true);
          try {
            if (gradeDialog.existing) {
              await gradeService.update(gradeDialog.existing.id, {
                points: values.points,
                feedback: values.feedback || undefined,
              });
              toast.success("Grade updated");
            } else {
              await gradeService.create({
                enrollment_id: gradeDialog.enrollment.id,
                assignment_id: gradeDialog.assignment.id,
                points: values.points,
                feedback: values.feedback || undefined,
              });
              toast.success("Grade posted");
            }
            setGradeDialog({ open: false, enrollment: null, assignment: null });
            loadAll();
          } catch (err) {
            toast.error(extractApiError(err));
          } finally {
            setSavingGrade(false);
          }
        }}
      />
    </Container>
  );
}

interface AssignmentsTabProps {
  assignments: Assignment[];
  ownsCourse: boolean;
  onCreate: () => void;
  onEdit: (a: Assignment) => void;
  onDelete: (a: Assignment) => void;
}
function AssignmentsTab({
  assignments,
  ownsCourse,
  onCreate,
  onEdit,
  onDelete,
}: AssignmentsTabProps) {
  return (
    <Paper variant="outlined">
      <Stack
        direction="row"
        justifyContent="space-between"
        alignItems="center"
        sx={{ p: 2, borderBottom: "1px solid", borderColor: "divider" }}
      >
        <Typography variant="h6">Assignments</Typography>
        {ownsCourse && (
          <Button variant="contained" onClick={onCreate}>
            + New assignment
          </Button>
        )}
      </Stack>
      {assignments.length === 0 ? (
        <Box sx={{ p: 4, textAlign: "center" }}>
          <Typography color="text.secondary">
            No assignments yet. Create one to get started.
          </Typography>
        </Box>
      ) : (
        <TableContainer sx={{ overflowX: "auto" }}>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>Title</TableCell>
                <TableCell align="right">Max points</TableCell>
                <TableCell align="right">Weight</TableCell>
                <TableCell>Due</TableCell>
                {ownsCourse && <TableCell align="right">Actions</TableCell>}
              </TableRow>
            </TableHead>
            <TableBody>
              {assignments.map((a) => (
                <TableRow key={a.id} hover>
                  <TableCell>{a.title}</TableCell>
                  <TableCell align="right">{a.max_points}</TableCell>
                  <TableCell align="right">{a.weight}</TableCell>
                  <TableCell>{formatDate(a.due_date)}</TableCell>
                  {ownsCourse && (
                    <TableCell align="right">
                      <Tooltip title="Edit">
                        <IconButton size="small" onClick={() => onEdit(a)}>
                          <EditIcon fontSize="small" />
                        </IconButton>
                      </Tooltip>
                      <Tooltip title="Delete">
                        <IconButton
                          size="small"
                          color="error"
                          onClick={() => onDelete(a)}
                        >
                          <DeleteIcon fontSize="small" />
                        </IconButton>
                      </Tooltip>
                    </TableCell>
                  )}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      )}
    </Paper>
  );
}

interface StudentsTabProps {
  enrollments: Enrollment[];
  students: Record<string, User>;
  assignments: Assignment[];
  grades: Record<string, Grade[]>;
  ownsCourse: boolean;
  onStatusChange: (enr: Enrollment, status: EnrollmentStatus) => void;
  onUnenroll: (enr: Enrollment) => void;
}
function StudentsTab({
  enrollments,
  students,
  assignments,
  grades,
  ownsCourse,
  onStatusChange,
  onUnenroll,
}: StudentsTabProps) {
  if (enrollments.length === 0) {
    return (
      <Paper variant="outlined" sx={{ p: 4, textAlign: "center" }}>
        <Typography color="text.secondary">No students enrolled yet.</Typography>
      </Paper>
    );
  }
  const totalAssignments = assignments.length;
  return (
    <Paper variant="outlined">
      <TableContainer sx={{ overflowX: "auto" }}>
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell>Student</TableCell>
              <TableCell>Email</TableCell>
              <TableCell>Status</TableCell>
              <TableCell align="right">Done</TableCell>
              <TableCell align="right">Course %</TableCell>
              <TableCell>Enrolled</TableCell>
              {ownsCourse && <TableCell align="right">Actions</TableCell>}
            </TableRow>
          </TableHead>
          <TableBody>
            {enrollments.map((enr) => {
              const s = students[enr.student_id];
              const enrGrades = grades[enr.id] ?? [];

              // Done = number of assignments with a grade recorded
              const doneCount = enrGrades.length;
              const ratio = totalAssignments
                ? doneCount / totalAssignments
                : 0;

              // Weighted percentage based on grades posted so far
              let weightedScore = 0;
              let totalWeight = 0;
              enrGrades.forEach((g) => {
                const a = assignments.find((x) => x.id === g.assignment_id);
                if (!a || a.max_points <= 0) return;
                const normalized = (g.points / a.max_points) * 100;
                weightedScore += normalized * a.weight;
                totalWeight += a.weight;
              });
              const coursePct =
                totalWeight > 0 ? weightedScore / totalWeight : 0;

              const allDone = totalAssignments > 0 && doneCount === totalAssignments;
              const noneDone = doneCount === 0;
              const doneColor: "success" | "warning" | "error" = allDone
                ? "success"
                : noneDone
                  ? "error"
                  : "warning";

              return (
                <TableRow key={enr.id} hover>
                  <TableCell>
                    {s ? fullName(s.first_name, s.last_name) : enr.student_id}
                  </TableCell>
                  <TableCell>{s?.email ?? "—"}</TableCell>
                  <TableCell>
                    {ownsCourse ? (
                      <TextField
                        select
                        size="small"
                        value={enr.status}
                        onChange={(e) =>
                          onStatusChange(
                            enr,
                            e.target.value as EnrollmentStatus,
                          )
                        }
                        sx={{ minWidth: 140 }}
                      >
                        {ENROLLMENT_STATUS_OPTIONS.map((opt) => (
                          <MenuItem key={opt.value} value={opt.value}>
                            {opt.label}
                          </MenuItem>
                        ))}
                      </TextField>
                    ) : (
                      <Chip size="small" label={enr.status} />
                    )}
                  </TableCell>
                  <TableCell align="right">
                    <Tooltip
                      title={
                        totalAssignments === 0
                          ? "No assignments yet"
                          : allDone
                            ? "All assignments graded"
                            : noneDone
                              ? "Nothing graded yet"
                              : `${totalAssignments - doneCount} pending`
                      }
                    >
                      <Chip
                        size="small"
                        color={doneColor}
                        variant={allDone ? "filled" : "outlined"}
                        label={`${doneCount}/${totalAssignments}`}
                      />
                    </Tooltip>
                  </TableCell>
                  <TableCell align="right">
                    <Box sx={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 0.5 }}>
                      <Typography variant="body2" fontWeight={600}>
                        {totalWeight > 0 ? formatPercent(coursePct, 1) : "—"}
                      </Typography>
                      <LinearProgress
                        variant="determinate"
                        value={Math.min(100, Math.max(0, coursePct))}
                        sx={{
                          width: 80,
                          height: 6,
                          borderRadius: 3,
                          backgroundColor: "#e2e8f0",
                        }}
                      />
                      <Typography variant="caption" color="text.secondary">
                        {Math.round(ratio * 100)}% complete
                      </Typography>
                    </Box>
                  </TableCell>
                  <TableCell>{formatDate(enr.created_at)}</TableCell>
                  {ownsCourse && (
                    <TableCell align="right">
                      <Tooltip title="Remove from course">
                        <IconButton
                          size="small"
                          color="error"
                          onClick={() => onUnenroll(enr)}
                        >
                          <DeleteIcon fontSize="small" />
                        </IconButton>
                      </Tooltip>
                    </TableCell>
                  )}
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </TableContainer>
    </Paper>
  );
}

interface GradebookTabProps {
  assignments: Assignment[];
  enrollments: Enrollment[];
  students: Record<string, User>;
  grades: Record<string, Grade[]>;
  ownsCourse: boolean;
  onCellClick: (
    enrollment: Enrollment,
    assignment: Assignment,
    existing?: Grade,
  ) => void;
}
function GradebookTab({
  assignments,
  enrollments,
  students,
  grades,
  ownsCourse,
  onCellClick,
}: GradebookTabProps) {
  if (enrollments.length === 0 || assignments.length === 0) {
    return (
      <Paper variant="outlined" sx={{ p: 4, textAlign: "center" }}>
        <Typography color="text.secondary">
          {enrollments.length === 0
            ? "Students will appear here once they enroll."
            : "Add assignments to start grading."}
        </Typography>
      </Paper>
    );
  }
  // Pre-compute per-cell grade lookup + class averages
  const cellByEnrAssignment = new Map<string, Grade>();
  enrollments.forEach((enr) => {
    (grades[enr.id] ?? []).forEach((g) => {
      cellByEnrAssignment.set(`${enr.id}:${g.assignment_id}`, g);
    });
  });

  const classAverages = assignments.map((a) => {
    let sum = 0;
    let count = 0;
    enrollments.forEach((enr) => {
      const g = cellByEnrAssignment.get(`${enr.id}:${a.id}`);
      if (g && a.max_points > 0) {
        sum += (g.points / a.max_points) * 100;
        count += 1;
      }
    });
    const pct = count > 0 ? sum / count : null;
    return { assignmentId: a.id, classAvg: pct, gradedCount: count };
  });

  return (
    <Paper variant="outlined">
      <Box sx={{ p: 2, borderBottom: "1px solid", borderColor: "divider" }}>
        <Stack
          direction={{ xs: "column", sm: "row" }}
          spacing={1.5}
          alignItems="center"
        >
          <Box
            sx={{
              width: 14,
              height: 14,
              borderRadius: 1,
              bgcolor: "success.light",
            }}
          />
          <Typography variant="caption" color="text.secondary">
            Graded
          </Typography>
          <Box
            sx={{
              width: 14,
              height: 14,
              borderRadius: 1,
              bgcolor: "grey.200",
              border: "1px dashed",
              borderColor: "grey.400",
              ml: 2,
            }}
          />
          <Typography variant="caption" color="text.secondary">
            Not graded yet
          </Typography>
          <Typography
            variant="caption"
            color="text.secondary"
            sx={{ ml: { sm: "auto" } }}
          >
            Click a cell to post or update a grade.
          </Typography>
        </Stack>
      </Box>
      <TableContainer sx={{ overflowX: "auto" }}>
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell sx={{ minWidth: 180 }}>Student</TableCell>
              {assignments.map((a) => (
                <TableCell key={a.id} align="right" sx={{ minWidth: 120 }}>
                  {a.title}
                  <Typography
                    variant="caption"
                    color="text.secondary"
                    component="div"
                  >
                    /{a.max_points}
                  </Typography>
                </TableCell>
              ))}
              <TableCell align="right" sx={{ minWidth: 110 }}>
                Done
              </TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {enrollments.map((enr) => {
              const s = students[enr.student_id];
              const enrGrades = grades[enr.id] ?? [];
              return (
                <TableRow key={enr.id} hover>
                  <TableCell>
                    {s ? fullName(s.first_name, s.last_name) : enr.student_id}
                  </TableCell>
                  {assignments.map((a) => {
                    const existing = cellByEnrAssignment.get(
                      `${enr.id}:${a.id}`,
                    );
                    const pct = existing
                      ? (existing.points / a.max_points) * 100
                      : null;
                    return (
                      <TableCell
                        key={a.id}
                        align="right"
                        sx={{
                          bgcolor: existing ? "success.50" : "grey.50",
                          borderLeft: existing
                            ? "3px solid"
                            : "3px dashed",
                          borderLeftColor: existing
                            ? "success.main"
                            : "grey.300",
                          padding: 0.5,
                        }}
                      >
                        <Tooltip
                          title={
                            existing
                              ? `${existing.points}/${a.max_points} (${pct?.toFixed(1)}%)`
                              : "Not graded yet — click to grade"
                          }
                        >
                          <Button
                            size="small"
                            disabled={!ownsCourse}
                            onClick={() => onCellClick(enr, a, existing)}
                            sx={{
                              minWidth: 72,
                              fontWeight: existing ? 600 : 400,
                              color: existing
                                ? "success.dark"
                                : "text.disabled",
                            }}
                          >
                            {existing ? existing.points : "—"}
                          </Button>
                        </Tooltip>
                      </TableCell>
                    );
                  })}
                  <TableCell align="right">
                    <Chip
                      size="small"
                      color={
                        enrGrades.length === assignments.length
                          ? "success"
                          : enrGrades.length === 0
                            ? "error"
                            : "warning"
                      }
                      variant={
                        enrGrades.length === assignments.length
                          ? "filled"
                          : "outlined"
                      }
                      label={`${enrGrades.length}/${assignments.length}`}
                    />
                  </TableCell>
                </TableRow>
              );
            })}
            <TableRow
              sx={{
                bgcolor: "grey.50",
                "& td": { borderTop: "2px solid", borderColor: "divider" },
              }}
            >
              <TableCell sx={{ fontWeight: 600 }}>Class average</TableCell>
              {classAverages.map((c) => (
                <TableCell key={c.assignmentId} align="right">
                  <Typography variant="body2" fontWeight={600}>
                    {c.classAvg !== null ? `${c.classAvg.toFixed(1)}%` : "—"}
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    {c.gradedCount}/{enrollments.length} graded
                  </Typography>
                </TableCell>
              ))}
              <TableCell />
            </TableRow>
          </TableBody>
        </Table>
      </TableContainer>
    </Paper>
  );
}

interface AssignmentDialogProps {
  open: boolean;
  initial?: Assignment;
  submitting: boolean;
  onClose: () => void;
  onSubmit: (values: AssignmentFormValues) => Promise<void>;
}
function AssignmentDialog({
  open,
  initial,
  submitting,
  onClose,
  onSubmit,
}: AssignmentDialogProps) {
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<AssignmentFormValues>({
    resolver: zodResolver(assignmentSchema),
    defaultValues: {
      title: "",
      description: "",
      max_points: 100,
      weight: 1,
      due_date: "",
    },
  });

  useEffect(() => {
    if (open) {
      reset({
        title: initial?.title ?? "",
        description: initial?.description ?? "",
        max_points: initial?.max_points ?? 100,
        weight: initial?.weight ?? 1,
        due_date: initial?.due_date ? initial.due_date.slice(0, 16) : "",
      });
    }
  }, [open, initial, reset]);

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="sm">
      <form onSubmit={handleSubmit(onSubmit)} noValidate>
        <DialogTitle>
          {initial ? "Edit assignment" : "New assignment"}
        </DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ mt: 1 }}>
            <TextField
              label="Title"
              error={Boolean(errors.title)}
              helperText={errors.title?.message}
              {...register("title")}
            />
            <TextField
              label="Description"
              multiline
              rows={3}
              error={Boolean(errors.description)}
              helperText={errors.description?.message}
              {...register("description")}
            />
            <div className="grid grid-cols-2 gap-3">
              <TextField
                label="Max points"
                type="number"
                error={Boolean(errors.max_points)}
                helperText={errors.max_points?.message}
                {...register("max_points")}
              />
              <TextField
                label="Weight"
                type="number"
                inputProps={{ step: "0.1" }}
                error={Boolean(errors.weight)}
                helperText={errors.weight?.message}
                {...register("weight")}
              />
            </div>
            <TextField
              label="Due date"
              type="datetime-local"
              InputLabelProps={{ shrink: true }}
              error={Boolean(errors.due_date)}
              helperText={errors.due_date?.message}
              {...register("due_date")}
            />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button type="submit" variant="contained" disabled={submitting}>
            {submitting ? "Saving…" : initial ? "Save" : "Create"}
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}

interface GradeDialogProps {
  open: boolean;
  enrollment: Enrollment | null;
  assignment: Assignment | null;
  existing?: Grade | null;
  student?: User;
  submitting: boolean;
  onClose: () => void;
  onSubmit: (values: GradeFormValues) => Promise<void>;
}
function GradeDialog({
  open,
  assignment,
  existing,
  student,
  submitting,
  onClose,
  onSubmit,
}: GradeDialogProps) {
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<GradeFormValues>({
    resolver: zodResolver(gradeSchema),
    defaultValues: { points: 0, feedback: "" },
  });

  useEffect(() => {
    if (open) {
      reset({
        points: existing?.points ?? 0,
        feedback: existing?.feedback ?? "",
      });
    }
  }, [open, existing, reset]);

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="sm">
      <form onSubmit={handleSubmit(onSubmit)} noValidate>
        <DialogTitle>
          {existing ? "Update grade" : "Post grade"}
          <Typography variant="body2" color="text.secondary">
            {student
              ? `${fullName(student.first_name, student.last_name)} · `
              : ""}
            {assignment?.title} (max {assignment?.max_points})
          </Typography>
        </DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ mt: 1 }}>
            <TextField
              label="Points"
              type="number"
              inputProps={{ step: "0.1", max: assignment?.max_points }}
              error={Boolean(errors.points)}
              helperText={
                errors.points?.message ??
                `Must be between 0 and ${assignment?.max_points ?? 100}`
              }
              {...register("points")}
            />
            <TextField
              label="Feedback (optional)"
              multiline
              rows={3}
              error={Boolean(errors.feedback)}
              helperText={errors.feedback?.message}
              {...register("feedback")}
            />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button type="submit" variant="contained" disabled={submitting}>
            {submitting ? "Saving…" : existing ? "Update" : "Post"}
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}

interface SubmissionsTabProps {
  assignments: Assignment[];
  enrollments: Enrollment[];
  students: Record<string, User>;
  submissions: Submission[];
  loading: boolean;
  analyzingId: string | null;
  ownsCourse: boolean;
  onView: (s: Submission) => void;
  onAnalyze: (s: Submission) => void;
  onShowDetail: (s: Submission) => void;
  onGrade: (s: Submission) => void;
}

function SubmissionsTab({
  assignments,
  enrollments,
  students,
  submissions,
  loading,
  analyzingId,
  ownsCourse,
  onView,
  onAnalyze,
  onShowDetail,
  onGrade,
}: SubmissionsTabProps) {
  if (loading) {
    return <LoadingSkeleton rows={4} height={32} />;
  }
  if (submissions.length === 0) {
    return (
      <Paper variant="outlined" sx={{ p: 4, textAlign: "center" }}>
        <Typography color="text.secondary">
          No PDF submissions yet. Students can upload from their course page.
        </Typography>
      </Paper>
    );
  }
  const assignmentById = new Map(assignments.map((a) => [a.id, a]));
  const enrollmentById = new Map(enrollments.map((e) => [e.id, e]));

  return (
    <Paper variant="outlined">
      <TableContainer sx={{ overflowX: "auto" }}>
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell>Student</TableCell>
              <TableCell>Assignment</TableCell>
              <TableCell>File</TableCell>
              <TableCell align="right">AI score</TableCell>
              <TableCell>Analyzed</TableCell>
              <TableCell align="right">Actions</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {submissions.map((s) => {
              const a = assignmentById.get(s.assignment_id);
              const enr = enrollmentById.get(s.enrollment_id);
              const studentLabel = enr
                ? students[enr.student_id]
                  ? fullName(
                      students[enr.student_id].first_name,
                      students[enr.student_id].last_name,
                    )
                  : enr.student_id.slice(0, 8)
                : s.student_id.slice(0, 8);
              const isAnalyzing = analyzingId === s.id;
              return (
                <TableRow key={s.id} hover>
                  <TableCell>{studentLabel}</TableCell>
                  <TableCell>{a?.title ?? "—"}</TableCell>
                  <TableCell>
                    <Tooltip title={`${(s.size_bytes / 1024).toFixed(1)} KB`}>
                      <span>{s.file_name}</span>
                    </Tooltip>
                  </TableCell>
                  <TableCell align="right">
                    {s.ai_suggested_score !== null ? (
                      <Chip
                        size="small"
                        color="info"
                        label={`${s.ai_suggested_score} / ${a?.max_points ?? "?"}`}
                      />
                    ) : (
                      <Typography variant="caption" color="text.secondary">
                        not analyzed
                      </Typography>
                    )}
                  </TableCell>
                  <TableCell>
                    {s.ai_analyzed_at
                      ? formatDate(s.ai_analyzed_at)
                      : "—"}
                  </TableCell>
                  <TableCell align="right">
                    <Stack
                      direction="row"
                      spacing={0.5}
                      justifyContent="flex-end"
                    >
                      <Tooltip title="View PDF">
                        <Button size="small" onClick={() => onView(s)}>
                          PDF
                        </Button>
                      </Tooltip>
                      {s.ai_summary && (
                        <Tooltip title="See analysis">
                          <Button size="small" onClick={() => onShowDetail(s)}>
                            Analysis
                          </Button>
                        </Tooltip>
                      )}
                      <Tooltip
                        title={
                          ownsCourse
                            ? "Run AI analyzer (Gemini)"
                            : "You do not own this course"
                        }
                      >
                        <span>
                          <Button
                            size="small"
                            variant="outlined"
                            disabled={!ownsCourse || isAnalyzing}
                            onClick={() => onAnalyze(s)}
                          >
                            {isAnalyzing
                              ? "Analyzing…"
                              : s.ai_summary
                                ? "Re-analyze"
                                : "Analyze"}
                          </Button>
                        </span>
                      </Tooltip>
                      <Tooltip title="Grade this submission">
                        <span>
                          <Button
                            size="small"
                            variant="contained"
                            disabled={!ownsCourse}
                            onClick={() => onGrade(s)}
                          >
                            Grade
                          </Button>
                        </span>
                      </Tooltip>
                    </Stack>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </TableContainer>
    </Paper>
  );
}

interface SubmissionDetailDialogProps {
  submission: Submission | null;
  assignment: Assignment | null;
  student: User | null;
  analyzing: boolean;
  onClose: () => void;
  onView: () => void;
  onAnalyze: () => void;
  onGrade: () => void;
}

function SubmissionDetailDialog({
  submission,
  assignment,
  student,
  analyzing,
  onClose,
  onView,
  onAnalyze,
  onGrade,
}: SubmissionDetailDialogProps) {
  const open = Boolean(submission);
  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="md">
      <DialogTitle>
        AI analysis
        {submission && (
          <Typography variant="body2" color="text.secondary">
            {student
              ? `${fullName(student.first_name, student.last_name)} · `
              : ""}
            {assignment?.title} ·{" "}
            {submission.ai_suggested_score !== null
              ? `suggested ${submission.ai_suggested_score} / ${assignment?.max_points ?? "?"}`
              : "not analyzed"}
          </Typography>
        )}
      </DialogTitle>
      <DialogContent dividers>
        {!submission ? null : !submission.ai_summary ? (
          <Typography color="text.secondary">
            No analysis yet. Click <strong>Analyze</strong> to run Gemini.
          </Typography>
        ) : (
          <Stack spacing={2}>
            <Box>
              <Typography variant="overline" color="text.secondary">
                Summary
              </Typography>
              <Typography sx={{ whiteSpace: "pre-wrap" }}>
                {submission.ai_summary}
              </Typography>
            </Box>
            {submission.ai_strengths && (
              <Box>
                <Typography variant="overline" color="success.main">
                  Strengths
                </Typography>
                <Typography sx={{ whiteSpace: "pre-wrap" }}>
                  {submission.ai_strengths}
                </Typography>
              </Box>
            )}
            {submission.ai_weaknesses && (
              <Box>
                <Typography variant="overline" color="warning.main">
                  Weaknesses
                </Typography>
                <Typography sx={{ whiteSpace: "pre-wrap" }}>
                  {submission.ai_weaknesses}
                </Typography>
              </Box>
            )}
          </Stack>
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Close</Button>
        <Button onClick={onView}>View PDF</Button>
        <Button onClick={onAnalyze} disabled={analyzing} variant="outlined">
          {analyzing
            ? "Analyzing…"
            : submission?.ai_summary
              ? "Re-analyze"
              : "Analyze"}
        </Button>
        <Button onClick={onGrade} variant="contained">
          Open grade dialog
        </Button>
      </DialogActions>
    </Dialog>
  );
}
