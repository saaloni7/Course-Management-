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
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip as RechartsTooltip,
  XAxis,
  YAxis,
} from "recharts";
import DeleteIcon from "@mui/icons-material/Delete";
import EditIcon from "@mui/icons-material/Edit";
import RefreshIcon from "@mui/icons-material/Refresh";
import SettingsIcon from "@mui/icons-material/Settings";
import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect, useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { Link as RouterLink } from "react-router-dom";
import { z } from "zod";

import {
  CourseForm,
  type CourseFormValues,
} from "@/components/courses/CourseForm";
import { LoadingSkeleton } from "@/components/common/LoadingSkeleton";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/hooks/useToast";
import { extractApiError } from "@/services/api";
import { analyticsService } from "@/services/analyticsService";
import { assignmentService } from "@/services/assignmentService";
import { courseService } from "@/services/courseService";
import { enrollmentService } from "@/services/enrollmentService";
import { gradeService } from "@/services/gradeService";
import { submissionService } from "@/services/submissionService";
import { userService } from "@/services/userService";
import type {
  Assignment,
  Course,
  Enrollment,
  Grade,
  InstructorAnalytics,
  Submission,
  User,
} from "@/types";
import { formatDate, formatPercent, fullName } from "@/utils/format";

const enrollSchema = z.object({
  course_id: z.string().uuid("Pick a course"),
  student_id: z.string().uuid("Pick a student"),
});
type EnrollFormValues = z.infer<typeof enrollSchema>;

const gradeSchema = z.object({
  enrollment_id: z.string().uuid(),
  assignment_id: z.string().uuid("Pick an assignment"),
  points: z.coerce.number().min(0),
  feedback: z.string().max(2000).optional().or(z.literal("")),
});
type GradeFormValues = z.infer<typeof gradeSchema>;

interface StudentRow {
  enrollment: Enrollment;
  student: User | null;
  course: Course;
  doneCount: number;
  totalAssignments: number;
  coursePercent: number | null;
  grades: Grade[];
}

export default function InstructorDashboard() {
  const { user } = useAuth();
  const toast = useToast();

  const [courses, setCourses] = useState<Course[]>([]);
  const [assignmentsByCourse, setAssignmentsByCourse] = useState<
    Record<string, Assignment[]>
  >({});
  const [enrollments, setEnrollments] = useState<Enrollment[]>([]);
  const [students, setStudents] = useState<Record<string, User>>({});
  const [gradesByEnrollment, setGradesByEnrollment] = useState<
    Record<string, Grade[]>
  >({});
  const [allStudents, setAllStudents] = useState<User[]>([]);
  const [analytics, setAnalytics] = useState<InstructorAnalytics | null>(null);
  const [loading, setLoading] = useState(true);

  const [courseDialog, setCourseDialog] = useState<{
    open: boolean;
    initial?: Course | null;
  }>({ open: false });
  const [savingCourse, setSavingCourse] = useState(false);

  const [enrollOpen, setEnrollOpen] = useState(false);
  const [enrolling, setEnrolling] = useState(false);

  const [gradeDialog, setGradeDialog] = useState<{
    open: boolean;
    enrollment: Enrollment | null;
    course: Course | null;
    assignment?: Assignment | null;
    existing?: Grade | null;
    lockAssignment?: boolean;
  }>({ open: false, enrollment: null, course: null });
  const [savingGrade, setSavingGrade] = useState(false);

  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [viewingSubmissionId, setViewingSubmissionId] = useState<string | null>(
    null,
  );

  const enrollForm = useForm<EnrollFormValues>({
    resolver: zodResolver(enrollSchema),
    defaultValues: { course_id: "", student_id: "" },
  });
  const gradeForm = useForm<GradeFormValues>({
    resolver: zodResolver(gradeSchema),
    defaultValues: {
      enrollment_id: "",
      assignment_id: "",
      points: 0,
      feedback: "",
    },
  });

  const loadAll = async () => {
    if (!user) return;
    setLoading(true);
    try {
      const [{ items: taught }, allUsers, instructorAnalytics] =
        await Promise.all([
          courseService.list({ instructor_id: user.id, size: 100 }),
          userService
            .list({ page: 1, size: 100, role: "STUDENT" })
            .catch(() => ({ items: [] })),
          analyticsService.instructor(user.id).catch(() => null),
        ]);
      setCourses(taught);
      setAnalytics(instructorAnalytics);
      // Students dropdown — only STUDENT role users
      setAllStudents(
        (allUsers.items ?? []).filter(
          (u: User) => u.role === "STUDENT" && u.is_active,
        ),
      );

      // Per-course: assignments + enrollments + grades + student profiles
      const newAssignments: Record<string, Assignment[]> = {};
      const allEnrollments: Enrollment[] = [];
      const studentMap: Record<string, User> = {};
      const gradeMap: Record<string, Grade[]> = {};

      await Promise.all(
        taught.map(async (course) => {
          const [a, e] = await Promise.all([
            assignmentService.list(course.id).catch(() => []),
            enrollmentService
              .list({ course_id: course.id, size: 200 })
              .catch(() => []),
          ]);
          newAssignments[course.id] = a;
          allEnrollments.push(...e);
          await Promise.all(
            e.map(async (enr) => {
              if (!studentMap[enr.student_id]) {
                const u = await userService
                  .get(enr.student_id)
                  .catch(() => null);
                if (u) studentMap[enr.student_id] = u;
              }
              const grades = await gradeService
                .listForEnrollment(enr.id)
                .catch(() => []);
              gradeMap[enr.id] = grades;
            }),
          );
        }),
      );

      // Aggregate submissions across every assignment in courses I teach
      const allAssignmentIds = Object.values(newAssignments)
        .flat()
        .map((a) => a.id);
      const submissionLists = await Promise.all(
        allAssignmentIds.map((aid) =>
          submissionService
            .listForAssignment(aid)
            .catch(() => [] as Submission[]),
        ),
      );
      const allSubmissions = submissionLists.flat();

      setAssignmentsByCourse(newAssignments);
      setEnrollments(allEnrollments);
      setStudents(studentMap);
      setGradesByEnrollment(gradeMap);
      setSubmissions(allSubmissions);
    } catch (err) {
      toast.error(extractApiError(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  const courseById = useMemo(() => {
    const m = new Map<string, Course>();
    courses.forEach((c) => m.set(c.id, c));
    return m;
  }, [courses]);

  const studentRows: StudentRow[] = useMemo(() => {
    return enrollments.map((enr) => {
      const course = courseById.get(enr.course_id)!;
      const courseAssignments = assignmentsByCourse[enr.course_id] ?? [];
      const grades = gradesByEnrollment[enr.id] ?? [];

      let weighted = 0;
      let totalWeight = 0;
      grades.forEach((g) => {
        const a = courseAssignments.find((x) => x.id === g.assignment_id);
        if (!a || a.max_points <= 0) return;
        weighted += (g.points / a.max_points) * 100 * a.weight;
        totalWeight += a.weight;
      });

      return {
        enrollment: enr,
        student: students[enr.student_id] ?? null,
        course,
        doneCount: grades.length,
        totalAssignments: courseAssignments.length,
        coursePercent: totalWeight > 0 ? weighted / totalWeight : null,
        grades,
      };
    });
  }, [enrollments, courseById, assignmentsByCourse, gradesByEnrollment, students]);

  const totalGradesPosted = Object.values(gradesByEnrollment).reduce(
    (sum, g) => sum + g.length,
    0,
  );
  const totalAssignments = Object.values(assignmentsByCourse).reduce(
    (sum, a) => sum + a.length,
    0,
  );

  const courseProgressData = useMemo(() => {
    return courses.map((course) => {
      const courseEnrs = enrollments.filter((e) => e.course_id === course.id);
      const assignments = assignmentsByCourse[course.id] ?? [];
      const totalSlots = courseEnrs.length * assignments.length;
      let graded = 0;
      let scoreSum = 0;
      let scoreSamples = 0;
      courseEnrs.forEach((enr) => {
        const grades = gradesByEnrollment[enr.id] ?? [];
        graded += grades.length;
        grades.forEach((g) => {
          const a = assignments.find((x) => x.id === g.assignment_id);
          if (a && a.max_points > 0) {
            scoreSum += (g.points / a.max_points) * 100;
            scoreSamples += 1;
          }
        });
      });
      return {
        code: course.code,
        enrolled: courseEnrs.length,
        capacity: course.capacity,
        fillPct: course.capacity > 0
          ? Math.round((courseEnrs.length / course.capacity) * 100)
          : 0,
        completionPct: totalSlots > 0 ? Math.round((graded / totalSlots) * 100) : 0,
        avgScore: scoreSamples > 0 ? Math.round(scoreSum / scoreSamples) : 0,
      };
    });
  }, [courses, enrollments, assignmentsByCourse, gradesByEnrollment]);

  const assignmentSubmissionData = useMemo(() => {
    const rows: {
      key: string;
      label: string;
      course: string;
      graded: number;
      pending: number;
      total: number;
      percent: number;
      avgScore: number | null;
    }[] = [];
    courses.forEach((course) => {
      const courseEnrs = enrollments.filter((e) => e.course_id === course.id);
      const assignments = assignmentsByCourse[course.id] ?? [];
      assignments.forEach((a) => {
        let graded = 0;
        let scoreSum = 0;
        courseEnrs.forEach((enr) => {
          const grades = gradesByEnrollment[enr.id] ?? [];
          const g = grades.find((x) => x.assignment_id === a.id);
          if (g) {
            graded += 1;
            if (a.max_points > 0) scoreSum += (g.points / a.max_points) * 100;
          }
        });
        rows.push({
          key: a.id,
          label: a.title,
          course: course.code,
          graded,
          pending: Math.max(0, courseEnrs.length - graded),
          total: courseEnrs.length,
          percent: courseEnrs.length > 0
            ? Math.round((graded / courseEnrs.length) * 100)
            : 0,
          avgScore: graded > 0 ? Math.round(scoreSum / graded) : null,
        });
      });
    });
    return rows;
  }, [courses, enrollments, assignmentsByCourse, gradesByEnrollment]);

  const enrollmentStatusData = useMemo(() => {
    const counts: Record<string, number> = {};
    enrollments.forEach((e) => {
      counts[e.status] = (counts[e.status] ?? 0) + 1;
    });
    return Object.entries(counts).map(([name, value]) => ({ name, value }));
  }, [enrollments]);

  const topStudents = useMemo(() => {
    return [...studentRows]
      .filter((r) => r.coursePercent !== null)
      .sort((a, b) => (b.coursePercent ?? 0) - (a.coursePercent ?? 0))
      .slice(0, 5)
      .map((r) => ({
        name: r.student
          ? fullName(r.student.first_name, r.student.last_name)
          : r.enrollment.student_id.slice(0, 8),
        course: r.course.code,
        score: Math.round(r.coursePercent ?? 0),
      }));
  }, [studentRows]);

  const STATUS_COLORS: Record<string, string> = {
    ACTIVE: "#2563eb",
    PENDING: "#f59e0b",
    COMPLETED: "#10b981",
    DROPPED: "#94a3b8",
  };

  const [tab, setTab] = useState(0);

  // ---------- Course CRUD ----------
  const handleSaveCourse = async (values: CourseFormValues) => {
    setSavingCourse(true);
    try {
      if (courseDialog.initial) {
        await courseService.update(courseDialog.initial.id, {
          title: values.title,
          description: values.description || undefined,
          credits: values.credits,
          capacity: values.capacity,
          status: values.status,
        });
        toast.success(`Updated ${courseDialog.initial.code}`);
      } else {
        await courseService.create({
          code: values.code,
          title: values.title,
          description: values.description || undefined,
          credits: values.credits,
          capacity: values.capacity,
          status: values.status,
        });
        toast.success(`Course ${values.code.toUpperCase()} created`);
      }
      setCourseDialog({ open: false });
      loadAll();
    } catch (err) {
      toast.error(extractApiError(err));
    } finally {
      setSavingCourse(false);
    }
  };

  const handleDeleteCourse = async (course: Course) => {
    if (!confirm(`Delete course ${course.code}? This cannot be undone.`))
      return;
    try {
      await courseService.remove(course.id);
      toast.success(`Deleted ${course.code}`);
      loadAll();
    } catch (err) {
      toast.error(extractApiError(err));
    }
  };

  // ---------- Enroll student ----------
  const submitEnroll = enrollForm.handleSubmit(async (values) => {
    setEnrolling(true);
    try {
      await enrollmentService.enroll({
        course_id: values.course_id,
        student_id: values.student_id,
      });
      toast.success("Student enrolled");
      setEnrollOpen(false);
      enrollForm.reset();
      loadAll();
    } catch (err) {
      toast.error(extractApiError(err));
    } finally {
      setEnrolling(false);
    }
  });

  // ---------- Remove (unenroll) student ----------
  const handleUnenroll = async (row: StudentRow) => {
    const studentLabel = row.student
      ? fullName(row.student.first_name, row.student.last_name)
      : "this student";
    if (
      !confirm(
        `Remove ${studentLabel} from ${row.course.code}? Their grades for this course will also be deleted.`,
      )
    )
      return;
    try {
      await enrollmentService.unenroll(row.enrollment.id);
      toast.success(`${studentLabel} removed from ${row.course.code}`);
      loadAll();
    } catch (err) {
      toast.error(extractApiError(err));
    }
  };

  // ---------- Post grade ----------
  const openGradeDialog = (row: StudentRow) => {
    gradeForm.reset({
      enrollment_id: row.enrollment.id,
      assignment_id: "",
      points: 0,
      feedback: "",
    });
    setGradeDialog({
      open: true,
      enrollment: row.enrollment,
      course: row.course,
      assignment: null,
      existing: null,
      lockAssignment: false,
    });
  };

  const submitGrade = gradeForm.handleSubmit(async (values) => {
    if (!gradeDialog.enrollment || !gradeDialog.course) return;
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
          enrollment_id: values.enrollment_id,
          assignment_id: values.assignment_id,
          points: values.points,
          feedback: values.feedback || undefined,
        });
        toast.success("Grade posted");
      }
      setGradeDialog({ open: false, enrollment: null, course: null });
      gradeForm.reset();
      loadAll();
    } catch (err) {
      toast.error(extractApiError(err));
    } finally {
      setSavingGrade(false);
    }
  });

  // ---------- Submissions ----------
  const handleViewSubmissionFile = async (sub: Submission) => {
    setViewingSubmissionId(sub.id);
    try {
      const blob = await submissionService.downloadBlob(sub.id);
      const url = URL.createObjectURL(blob);
      window.open(url, "_blank", "noopener,noreferrer");
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (err) {
      toast.error(extractApiError(err));
    } finally {
      setViewingSubmissionId(null);
    }
  };

  const openGradeFromSubmission = (sub: Submission) => {
    const enrollment = enrollments.find((e) => e.id === sub.enrollment_id);
    if (!enrollment) {
      toast.error("Enrollment for this submission was not found");
      return;
    }
    const course = courseById.get(enrollment.course_id);
    const assignment = (assignmentsByCourse[enrollment.course_id] ?? []).find(
      (a) => a.id === sub.assignment_id,
    );
    if (!course || !assignment) return;
    const existing = (gradesByEnrollment[enrollment.id] ?? []).find(
      (g) => g.assignment_id === assignment.id,
    );
    gradeForm.reset({
      enrollment_id: enrollment.id,
      assignment_id: assignment.id,
      points: existing?.points ?? 0,
      feedback: existing?.feedback ?? "",
    });
    setGradeDialog({
      open: true,
      enrollment,
      course,
      assignment,
      existing: existing ?? null,
      lockAssignment: true,
    });
  };

  if (loading) {
    return (
      <Container maxWidth="lg" sx={{ py: 4 }}>
        <LoadingSkeleton rows={6} height={32} />
      </Container>
    );
  }

  const dialogAssignments =
    gradeDialog.course
      ? assignmentsByCourse[gradeDialog.course.id] ?? []
      : [];

  return (
    <Container maxWidth="lg" sx={{ py: { xs: 2, md: 4 } }}>
      <Stack
        direction={{ xs: "column", sm: "row" }}
        justifyContent="space-between"
        alignItems={{ xs: "flex-start", sm: "center" }}
        spacing={2}
        sx={{ mb: 3 }}
      >
        <Box>
          <Typography variant="h4">Instructor workspace</Typography>
          <Typography color="text.secondary">
            Create courses, enroll students, and grade their work.
          </Typography>
        </Box>
        <Stack direction="row" spacing={1}>
          <Tooltip title="Refresh">
            <IconButton onClick={loadAll}>
              <RefreshIcon />
            </IconButton>
          </Tooltip>
          <Button
            variant="outlined"
            onClick={() => setEnrollOpen(true)}
            disabled={courses.length === 0 || allStudents.length === 0}
          >
            + Enroll student
          </Button>
          <Button
            variant="contained"
            onClick={() => setCourseDialog({ open: true, initial: null })}
          >
            + New course
          </Button>
        </Stack>
      </Stack>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-6">
        <Paper variant="outlined" sx={{ p: 2.5 }}>
          <Typography variant="overline" color="text.secondary">
            Courses
          </Typography>
          <Typography variant="h4">{courses.length}</Typography>
        </Paper>
        <Paper variant="outlined" sx={{ p: 2.5 }}>
          <Typography variant="overline" color="text.secondary">
            Students
          </Typography>
          <Typography variant="h4">
            {new Set(enrollments.map((e) => e.student_id)).size}
          </Typography>
        </Paper>
        <Paper variant="outlined" sx={{ p: 2.5 }}>
          <Typography variant="overline" color="text.secondary">
            Assignments
          </Typography>
          <Typography variant="h4">{totalAssignments}</Typography>
        </Paper>
        <Paper variant="outlined" sx={{ p: 2.5 }}>
          <Typography variant="overline" color="text.secondary">
            Grades posted
          </Typography>
          <Typography variant="h4">{totalGradesPosted}</Typography>
        </Paper>
      </div>

      <Tabs value={tab} onChange={(_, v) => setTab(v)} sx={{ mb: 2 }}>
        <Tab label={`Courses (${courses.length})`} />
        <Tab label={`Students (${enrollments.length})`} />
        <Tab label={`Submissions (${submissions.length})`} />
        <Tab label="Analytics" />
      </Tabs>

      {tab === 0 && (
        <Paper variant="outlined">
          {courses.length === 0 ? (
            <Box sx={{ p: 4, textAlign: "center" }}>
              <Typography color="text.secondary">
                You don&apos;t teach any courses yet — click{" "}
                <strong>+ New course</strong> to create one.
              </Typography>
            </Box>
          ) : (
            <TableContainer sx={{ overflowX: "auto" }}>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>Code</TableCell>
                    <TableCell>Title</TableCell>
                    <TableCell>Status</TableCell>
                    <TableCell align="right">Enrolled</TableCell>
                    <TableCell align="right">Capacity</TableCell>
                    <TableCell align="right">Assignments</TableCell>
                    <TableCell align="right">Actions</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {courses.map((course) => {
                    const enrolled = enrollments.filter(
                      (e) => e.course_id === course.id,
                    ).length;
                    return (
                      <TableRow key={course.id} hover>
                        <TableCell>{course.code}</TableCell>
                        <TableCell>{course.title}</TableCell>
                        <TableCell>
                          <Chip
                            size="small"
                            label={course.status}
                            color={
                              course.status === "PUBLISHED"
                                ? "success"
                                : course.status === "DRAFT"
                                  ? "default"
                                  : "warning"
                            }
                          />
                        </TableCell>
                        <TableCell align="right">{enrolled}</TableCell>
                        <TableCell align="right">{course.capacity}</TableCell>
                        <TableCell align="right">
                          {(assignmentsByCourse[course.id] ?? []).length}
                        </TableCell>
                        <TableCell align="right">
                          <Tooltip title="Manage assignments + gradebook">
                            <IconButton
                              component={RouterLink}
                              to={`/courses/${course.id}/manage`}
                              size="small"
                            >
                              <SettingsIcon fontSize="small" />
                            </IconButton>
                          </Tooltip>
                          <Tooltip title="Edit course">
                            <IconButton
                              size="small"
                              onClick={() =>
                                setCourseDialog({
                                  open: true,
                                  initial: course,
                                })
                              }
                            >
                              <EditIcon fontSize="small" />
                            </IconButton>
                          </Tooltip>
                          <Tooltip title="Delete course">
                            <IconButton
                              size="small"
                              color="error"
                              onClick={() => handleDeleteCourse(course)}
                            >
                              <DeleteIcon fontSize="small" />
                            </IconButton>
                          </Tooltip>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </TableContainer>
          )}
        </Paper>
      )}

      {tab === 1 && (
        <Paper variant="outlined">
          {studentRows.length === 0 ? (
            <Box sx={{ p: 4, textAlign: "center" }}>
              <Typography color="text.secondary">
                No students enrolled yet — use{" "}
                <strong>+ Enroll student</strong> to add one.
              </Typography>
            </Box>
          ) : (
            <TableContainer sx={{ overflowX: "auto" }}>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>Student</TableCell>
                    <TableCell>Email</TableCell>
                    <TableCell>Course</TableCell>
                    <TableCell>Status</TableCell>
                    <TableCell align="right">Done</TableCell>
                    <TableCell align="right">Course %</TableCell>
                    <TableCell align="right">Actions</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {studentRows.map((row) => {
                    const allDone =
                      row.totalAssignments > 0 &&
                      row.doneCount === row.totalAssignments;
                    const noneDone = row.doneCount === 0;
                    return (
                      <TableRow key={row.enrollment.id} hover>
                        <TableCell>
                          {row.student
                            ? fullName(
                                row.student.first_name,
                                row.student.last_name,
                              )
                            : row.enrollment.student_id.slice(0, 8)}
                        </TableCell>
                        <TableCell>{row.student?.email ?? "—"}</TableCell>
                        <TableCell>
                          <RouterLink
                            to={`/courses/${row.course.id}/manage`}
                            style={{ color: "inherit" }}
                          >
                            <strong>{row.course.code}</strong>
                          </RouterLink>{" "}
                          {row.course.title}
                        </TableCell>
                        <TableCell>
                          <Chip
                            size="small"
                            label={row.enrollment.status}
                            color={
                              row.enrollment.status === "ACTIVE"
                                ? "primary"
                                : row.enrollment.status === "COMPLETED"
                                  ? "success"
                                  : "default"
                            }
                          />
                        </TableCell>
                        <TableCell align="right">
                          {(() => {
                            const courseAssignments =
                              assignmentsByCourse[row.course.id] ?? [];
                            const gradedIds = new Set(
                              row.grades.map((g) => g.assignment_id),
                            );
                            const pendingTitles = courseAssignments
                              .filter((a) => !gradedIds.has(a.id))
                              .map((a) => a.title);
                            const tooltipNode =
                              row.totalAssignments === 0 ? (
                                "No assignments yet"
                              ) : allDone ? (
                                "All assignments graded"
                              ) : (
                                <Box sx={{ maxWidth: 240 }}>
                                  <Typography variant="caption" sx={{ fontWeight: 600 }}>
                                    {pendingTitles.length} pending:
                                  </Typography>
                                  <ul style={{ margin: "4px 0 0 16px", padding: 0 }}>
                                    {pendingTitles.slice(0, 6).map((t) => (
                                      <li key={t}>
                                        <Typography variant="caption">{t}</Typography>
                                      </li>
                                    ))}
                                    {pendingTitles.length > 6 && (
                                      <li>
                                        <Typography variant="caption">
                                          + {pendingTitles.length - 6} more
                                        </Typography>
                                      </li>
                                    )}
                                  </ul>
                                </Box>
                              );
                            return (
                              <Tooltip title={tooltipNode} arrow>
                                <Chip
                                  size="small"
                                  color={
                                    allDone
                                      ? "success"
                                      : noneDone
                                        ? "error"
                                        : "warning"
                                  }
                                  variant={allDone ? "filled" : "outlined"}
                                  label={`${row.doneCount}/${row.totalAssignments}`}
                                />
                              </Tooltip>
                            );
                          })()}
                        </TableCell>
                        <TableCell align="right">
                          <Box
                            sx={{
                              display: "flex",
                              flexDirection: "column",
                              alignItems: "flex-end",
                              gap: 0.5,
                            }}
                          >
                            <Typography variant="body2" fontWeight={600}>
                              {row.coursePercent !== null
                                ? formatPercent(row.coursePercent, 1)
                                : "—"}
                            </Typography>
                            <LinearProgress
                              variant="determinate"
                              value={Math.min(
                                100,
                                Math.max(0, row.coursePercent ?? 0),
                              )}
                              sx={{
                                width: 80,
                                height: 6,
                                borderRadius: 3,
                                backgroundColor: "#e2e8f0",
                              }}
                            />
                          </Box>
                        </TableCell>
                        <TableCell align="right">
                          <Stack
                            direction="row"
                            spacing={0.5}
                            justifyContent="flex-end"
                          >
                            <Tooltip title="Post a grade">
                              <span>
                                <Button
                                  size="small"
                                  variant="outlined"
                                  onClick={() => openGradeDialog(row)}
                                  disabled={row.totalAssignments === 0}
                                >
                                  + Grade
                                </Button>
                              </span>
                            </Tooltip>
                            <Tooltip
                              title={`Remove from ${row.course.code}`}
                            >
                              <IconButton
                                size="small"
                                color="error"
                                onClick={() => handleUnenroll(row)}
                              >
                                <DeleteIcon fontSize="small" />
                              </IconButton>
                            </Tooltip>
                          </Stack>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </TableContainer>
          )}
        </Paper>
      )}

      {tab === 2 && (
        <Paper variant="outlined">
          {submissions.length === 0 ? (
            <Box sx={{ p: 4, textAlign: "center" }}>
              <Typography color="text.secondary">
                No PDF submissions yet. Once students submit assignments, their
                PDFs appear here so you can view and grade them.
              </Typography>
            </Box>
          ) : (
            <TableContainer sx={{ overflowX: "auto" }}>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>Student</TableCell>
                    <TableCell>Course</TableCell>
                    <TableCell>Assignment</TableCell>
                    <TableCell>File</TableCell>
                    <TableCell>Submitted</TableCell>
                    <TableCell align="right">Status</TableCell>
                    <TableCell align="right">Actions</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {submissions.map((s) => {
                    const enrollment = enrollments.find(
                      (e) => e.id === s.enrollment_id,
                    );
                    const course = enrollment
                      ? courseById.get(enrollment.course_id) ?? null
                      : null;
                    const assignment = course
                      ? (assignmentsByCourse[course.id] ?? []).find(
                          (a) => a.id === s.assignment_id,
                        ) ?? null
                      : null;
                    const studentLabel = enrollment
                      ? students[enrollment.student_id]
                        ? fullName(
                            students[enrollment.student_id].first_name,
                            students[enrollment.student_id].last_name,
                          )
                        : enrollment.student_id.slice(0, 8)
                      : s.student_id.slice(0, 8);
                    const existingGrade = enrollment
                      ? (gradesByEnrollment[enrollment.id] ?? []).find(
                          (g) => g.assignment_id === s.assignment_id,
                        )
                      : undefined;
                    const isViewing = viewingSubmissionId === s.id;
                    return (
                      <TableRow key={s.id} hover>
                        <TableCell>{studentLabel}</TableCell>
                        <TableCell>
                          {course ? (
                            <RouterLink
                              to={`/courses/${course.id}/manage`}
                              style={{ color: "inherit" }}
                            >
                              <strong>{course.code}</strong>
                            </RouterLink>
                          ) : (
                            "—"
                          )}
                        </TableCell>
                        <TableCell>
                          {assignment?.title ?? "—"}
                          {assignment && (
                            <Typography
                              variant="caption"
                              color="text.secondary"
                              component="div"
                            >
                              max {assignment.max_points}
                            </Typography>
                          )}
                        </TableCell>
                        <TableCell>
                          <Tooltip
                            title={`${(s.size_bytes / 1024).toFixed(1)} KB`}
                          >
                            <span>{s.file_name}</span>
                          </Tooltip>
                        </TableCell>
                        <TableCell>{formatDate(s.created_at)}</TableCell>
                        <TableCell align="right">
                          {existingGrade ? (
                            <Chip
                              size="small"
                              color="success"
                              label={`Graded ${existingGrade.points}${
                                assignment ? `/${assignment.max_points}` : ""
                              }`}
                            />
                          ) : (
                            <Chip
                              size="small"
                              color="warning"
                              variant="outlined"
                              label="Awaiting grade"
                            />
                          )}
                        </TableCell>
                        <TableCell align="right">
                          <Stack
                            direction="row"
                            spacing={0.5}
                            justifyContent="flex-end"
                          >
                            <Tooltip title="Open the student's PDF in a new tab">
                              <span>
                                <Button
                                  size="small"
                                  onClick={() => handleViewSubmissionFile(s)}
                                  disabled={isViewing}
                                >
                                  {isViewing ? "Opening…" : "View PDF"}
                                </Button>
                              </span>
                            </Tooltip>
                            <Tooltip
                              title={
                                existingGrade
                                  ? "Update this grade"
                                  : "Grade this submission"
                              }
                            >
                              <span>
                                <Button
                                  size="small"
                                  variant="contained"
                                  onClick={() => openGradeFromSubmission(s)}
                                  disabled={!enrollment || !assignment}
                                >
                                  {existingGrade ? "Re-grade" : "Grade"}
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
          )}
        </Paper>
      )}

      {tab === 3 && (
        <Stack spacing={3}>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <Paper variant="outlined" sx={{ p: 2.5 }}>
              <Typography variant="overline" color="text.secondary">
                Avg class size
              </Typography>
              <Typography variant="h4">
                {analytics ? analytics.average_class_size.toFixed(1) : "—"}
              </Typography>
            </Paper>
            <Paper variant="outlined" sx={{ p: 2.5 }}>
              <Typography variant="overline" color="text.secondary">
                Avg fill rate
              </Typography>
              <Typography variant="h4">
                {analytics && analytics.courses.length > 0
                  ? `${Math.round(
                      (analytics.courses.reduce(
                        (s, c) => s + c.fill_rate,
                        0,
                      ) /
                        analytics.courses.length) *
                        100,
                    )}%`
                  : "—"}
              </Typography>
            </Paper>
            <Paper variant="outlined" sx={{ p: 2.5 }}>
              <Typography variant="overline" color="text.secondary">
                Avg score (graded)
              </Typography>
              <Typography variant="h4">
                {analytics && analytics.courses.length > 0
                  ? `${Math.round(
                      analytics.courses.reduce(
                        (s, c) => s + c.average_score,
                        0,
                      ) / analytics.courses.length,
                    )}%`
                  : "—"}
              </Typography>
            </Paper>
            <Paper variant="outlined" sx={{ p: 2.5 }}>
              <Typography variant="overline" color="text.secondary">
                Grading completion
              </Typography>
              <Typography variant="h4">
                {totalAssignments > 0 && enrollments.length > 0
                  ? `${Math.round(
                      (totalGradesPosted /
                        (totalAssignments === 0
                          ? 1
                          : courseProgressData.reduce(
                              (s, c) => s + c.enrolled * c.capacity,
                              0,
                            ) > 0
                            ? courseProgressData.reduce(
                                (s, c) => s + c.enrolled,
                                0,
                              ) *
                              (totalAssignments /
                                Math.max(1, courseProgressData.length))
                            : 1)) *
                        100,
                    )}%`
                  : "—"}
              </Typography>
            </Paper>
          </div>

          <Paper variant="outlined" sx={{ p: 2.5 }}>
            <Typography variant="h6" gutterBottom>
              Per-course enrolment vs capacity
            </Typography>
            {courseProgressData.length === 0 ? (
              <Typography color="text.secondary">No courses yet.</Typography>
            ) : (
              <ResponsiveContainer width="100%" height={280}>
                <BarChart data={courseProgressData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="code" />
                  <YAxis />
                  <RechartsTooltip />
                  <Legend />
                  <Bar dataKey="enrolled" fill="#2563eb" name="Enrolled" />
                  <Bar dataKey="capacity" fill="#cbd5e1" name="Capacity" />
                </BarChart>
              </ResponsiveContainer>
            )}
          </Paper>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <Paper variant="outlined" sx={{ p: 2.5 }}>
              <Typography variant="h6" gutterBottom>
                Class average score (%)
              </Typography>
              {courseProgressData.length === 0 ? (
                <Typography color="text.secondary">No data yet.</Typography>
              ) : (
                <ResponsiveContainer width="100%" height={260}>
                  <BarChart data={courseProgressData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="code" />
                    <YAxis domain={[0, 100]} />
                    <RechartsTooltip />
                    <Bar dataKey="avgScore" fill="#10b981" name="Avg score" />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </Paper>

            <Paper variant="outlined" sx={{ p: 2.5 }}>
              <Typography variant="h6" gutterBottom>
                Enrollment status mix
              </Typography>
              {enrollmentStatusData.length === 0 ? (
                <Typography color="text.secondary">
                  No enrollments yet.
                </Typography>
              ) : (
                <ResponsiveContainer width="100%" height={260}>
                  <PieChart>
                    <Pie
                      data={enrollmentStatusData}
                      dataKey="value"
                      nameKey="name"
                      outerRadius={90}
                      label={(entry) => `${entry.name}: ${entry.value}`}
                    >
                      {enrollmentStatusData.map((entry) => (
                        <Cell
                          key={entry.name}
                          fill={STATUS_COLORS[entry.name] ?? "#94a3b8"}
                        />
                      ))}
                    </Pie>
                    <RechartsTooltip />
                    <Legend />
                  </PieChart>
                </ResponsiveContainer>
              )}
            </Paper>
          </div>

          <Paper variant="outlined" sx={{ p: 2.5 }}>
            <Typography variant="h6" gutterBottom>
              Top students by course progress
            </Typography>
            {topStudents.length === 0 ? (
              <Typography color="text.secondary">
                No graded students yet.
              </Typography>
            ) : (
              <ResponsiveContainer width="100%" height={Math.max(180, topStudents.length * 48)}>
                <BarChart
                  data={topStudents}
                  layout="vertical"
                  margin={{ left: 24 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis type="number" domain={[0, 100]} />
                  <YAxis
                    type="category"
                    dataKey="name"
                    width={140}
                    tick={{ fontSize: 12 }}
                  />
                  <RechartsTooltip
                    formatter={(value: number, _name, item) => [
                      `${value}% (${item?.payload?.course ?? ""})`,
                      "Progress",
                    ]}
                  />
                  <Bar dataKey="score" fill="#6366f1" name="Course %" />
                </BarChart>
              </ResponsiveContainer>
            )}
          </Paper>

          <Paper variant="outlined">
            <Box sx={{ p: 2.5, pb: 1.5 }}>
              <Typography variant="h6">Assignment submission status</Typography>
              <Typography variant="body2" color="text.secondary">
                Per-assignment: how many enrolled students have been graded.
              </Typography>
            </Box>
            {assignmentSubmissionData.length === 0 ? (
              <Box sx={{ p: 3, textAlign: "center" }}>
                <Typography color="text.secondary">
                  Add assignments to a course to see submission status here.
                </Typography>
              </Box>
            ) : (
              <TableContainer sx={{ overflowX: "auto" }}>
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell>Course</TableCell>
                      <TableCell>Assignment</TableCell>
                      <TableCell align="right">Graded</TableCell>
                      <TableCell align="right">Pending</TableCell>
                      <TableCell align="right">Avg score</TableCell>
                      <TableCell sx={{ width: 220 }}>Completion</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {assignmentSubmissionData.map((row) => {
                      const allDone = row.total > 0 && row.pending === 0;
                      const noneDone = row.graded === 0;
                      return (
                        <TableRow key={row.key} hover>
                          <TableCell>
                            <strong>{row.course}</strong>
                          </TableCell>
                          <TableCell>{row.label}</TableCell>
                          <TableCell align="right">
                            <Chip
                              size="small"
                              color={
                                allDone
                                  ? "success"
                                  : noneDone
                                    ? "error"
                                    : "warning"
                              }
                              variant={allDone ? "filled" : "outlined"}
                              label={`${row.graded}/${row.total}`}
                            />
                          </TableCell>
                          <TableCell align="right">{row.pending}</TableCell>
                          <TableCell align="right">
                            {row.avgScore !== null ? `${row.avgScore}%` : "—"}
                          </TableCell>
                          <TableCell>
                            <Box
                              sx={{
                                display: "flex",
                                alignItems: "center",
                                gap: 1,
                              }}
                            >
                              <LinearProgress
                                variant="determinate"
                                value={row.percent}
                                sx={{
                                  flex: 1,
                                  height: 8,
                                  borderRadius: 4,
                                  backgroundColor: "#e2e8f0",
                                }}
                              />
                              <Typography
                                variant="caption"
                                sx={{ minWidth: 36, textAlign: "right" }}
                              >
                                {row.percent}%
                              </Typography>
                            </Box>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </TableContainer>
            )}
          </Paper>
        </Stack>
      )}

      <CourseForm
        open={courseDialog.open}
        onClose={() => setCourseDialog({ open: false })}
        onSubmit={handleSaveCourse}
        initial={courseDialog.initial}
        submitting={savingCourse}
        title={
          courseDialog.initial
            ? `Edit ${courseDialog.initial.code}`
            : "Create a new course"
        }
      />

      <Dialog
        open={enrollOpen}
        onClose={() => setEnrollOpen(false)}
        fullWidth
        maxWidth="sm"
      >
        <form onSubmit={submitEnroll} noValidate>
          <DialogTitle>Enroll a student</DialogTitle>
          <DialogContent>
            <Stack spacing={2} sx={{ mt: 1 }}>
              <TextField
                select
                label="Course"
                defaultValue=""
                error={Boolean(enrollForm.formState.errors.course_id)}
                helperText={enrollForm.formState.errors.course_id?.message}
                {...enrollForm.register("course_id")}
              >
                <MenuItem value="" disabled>
                  Select a course
                </MenuItem>
                {courses
                  .filter((c) => c.status === "PUBLISHED")
                  .map((c) => (
                    <MenuItem key={c.id} value={c.id}>
                      {c.code} — {c.title}
                    </MenuItem>
                  ))}
              </TextField>
              <TextField
                select
                label="Student"
                defaultValue=""
                error={Boolean(enrollForm.formState.errors.student_id)}
                helperText={enrollForm.formState.errors.student_id?.message}
                {...enrollForm.register("student_id")}
              >
                <MenuItem value="" disabled>
                  Select a student
                </MenuItem>
                {allStudents.map((s) => (
                  <MenuItem key={s.id} value={s.id}>
                    {fullName(s.first_name, s.last_name)} — {s.email}
                  </MenuItem>
                ))}
              </TextField>
            </Stack>
          </DialogContent>
          <DialogActions>
            <Button onClick={() => setEnrollOpen(false)} disabled={enrolling}>
              Cancel
            </Button>
            <Button type="submit" variant="contained" disabled={enrolling}>
              {enrolling ? "Enrolling…" : "Enroll"}
            </Button>
          </DialogActions>
        </form>
      </Dialog>

      <Dialog
        open={gradeDialog.open}
        onClose={() =>
          setGradeDialog({ open: false, enrollment: null, course: null })
        }
        fullWidth
        maxWidth="sm"
      >
        <form onSubmit={submitGrade} noValidate>
          <DialogTitle>
            {gradeDialog.existing ? "Update grade" : "Post a grade"}
            {gradeDialog.enrollment && (
              <Typography variant="body2" color="text.secondary">
                {students[gradeDialog.enrollment.student_id]
                  ? fullName(
                      students[gradeDialog.enrollment.student_id].first_name,
                      students[gradeDialog.enrollment.student_id].last_name,
                    )
                  : gradeDialog.enrollment.student_id.slice(0, 8)}{" "}
                · {gradeDialog.course?.code}
                {gradeDialog.assignment
                  ? ` · ${gradeDialog.assignment.title}`
                  : ""}
              </Typography>
            )}
          </DialogTitle>
          <DialogContent>
            <Stack spacing={2} sx={{ mt: 1 }}>
              {gradeDialog.lockAssignment && gradeDialog.assignment ? (
                <TextField
                  label="Assignment"
                  value={`${gradeDialog.assignment.title} (max ${gradeDialog.assignment.max_points})`}
                  InputProps={{ readOnly: true }}
                />
              ) : (
                <TextField
                  select
                  label="Assignment"
                  defaultValue=""
                  error={Boolean(gradeForm.formState.errors.assignment_id)}
                  helperText={gradeForm.formState.errors.assignment_id?.message}
                  {...gradeForm.register("assignment_id")}
                >
                  <MenuItem value="" disabled>
                    Select an assignment
                  </MenuItem>
                  {dialogAssignments.map((a) => (
                    <MenuItem key={a.id} value={a.id}>
                      {a.title} (max {a.max_points})
                    </MenuItem>
                  ))}
                </TextField>
              )}
              <TextField
                label="Points earned"
                type="number"
                slotProps={{
                  htmlInput: {
                    step: "0.1",
                    max: gradeDialog.assignment?.max_points,
                  },
                }}
                error={Boolean(gradeForm.formState.errors.points)}
                helperText={
                  gradeForm.formState.errors.points?.message ??
                  (gradeDialog.assignment
                    ? `Must be between 0 and ${gradeDialog.assignment.max_points}`
                    : "Must be between 0 and the assignment's max points")
                }
                {...gradeForm.register("points")}
              />
              <TextField
                label="Feedback (optional)"
                multiline
                rows={3}
                error={Boolean(gradeForm.formState.errors.feedback)}
                helperText={gradeForm.formState.errors.feedback?.message}
                {...gradeForm.register("feedback")}
              />
            </Stack>
          </DialogContent>
          <DialogActions>
            <Button
              onClick={() =>
                setGradeDialog({
                  open: false,
                  enrollment: null,
                  course: null,
                })
              }
              disabled={savingGrade}
            >
              Cancel
            </Button>
            <Button type="submit" variant="contained" disabled={savingGrade}>
              {savingGrade
                ? "Saving…"
                : gradeDialog.existing
                  ? "Update grade"
                  : "Post grade"}
            </Button>
          </DialogActions>
        </form>
      </Dialog>
    </Container>
  );
}
