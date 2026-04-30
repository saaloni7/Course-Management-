import {
  Box,
  Card,
  CardContent,
  Container,
  Divider,
  Paper,
  Stack,
  Typography,
} from "@mui/material";
import { useEffect, useMemo } from "react";

import { GradeTable } from "@/components/grades/GradeTable";
import { LoadingSkeleton } from "@/components/common/LoadingSkeleton";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/hooks/useToast";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import {
  fetchCourseGpa,
  fetchCumulativeGpa,
} from "@/store/slices/gradesSlice";
import { fetchMyEnrollments } from "@/store/slices/enrollmentsSlice";
import { fetchCourses } from "@/store/slices/coursesSlice";
import { formatPercent } from "@/utils/format";

export default function GradePage() {
  const dispatch = useAppDispatch();
  const toast = useToast();
  const { user } = useAuth();
  const cumulative = useAppSelector((s) => s.grades.cumulativeGpa);
  const perCourse = useAppSelector((s) => s.grades.perCourseGpa);
  const error = useAppSelector((s) => s.grades.error);
  const status = useAppSelector((s) => s.grades.status);
  const enrollments = useAppSelector((s) => s.enrollments.items);
  const courses = useAppSelector((s) => s.courses.items);

  useEffect(() => {
    if (!user) return;
    dispatch(fetchCumulativeGpa(user.id));
    dispatch(fetchMyEnrollments(user.id));
    dispatch(fetchCourses({ page: 1, size: 100 }));
  }, [dispatch, user]);

  useEffect(() => {
    if (!user || enrollments.length === 0) return;
    enrollments.forEach((enrollment) => {
      dispatch(
        fetchCourseGpa({ studentId: user.id, courseId: enrollment.course_id }),
      );
    });
  }, [dispatch, user, enrollments]);

  useEffect(() => {
    if (error) toast.error(error);
  }, [error, toast]);

  const courseLookup = useMemo(() => {
    const map = new Map<string, (typeof courses)[number]>();
    courses.forEach((c) => map.set(c.id, c));
    return map;
  }, [courses]);

  return (
    <Container maxWidth="lg" sx={{ py: { xs: 2, md: 4 } }}>
      <Typography variant="h4" sx={{ mb: 1 }}>
        My grades
      </Typography>
      <Typography color="text.secondary" sx={{ mb: 3 }}>
        Weighted GPA = Σ(points / max × weight) / Σweight × 100.
      </Typography>

      <Card sx={{ mb: 4, background: "linear-gradient(135deg, #1f3aa3, #5b87fb)" }}>
        <CardContent sx={{ color: "#fff" }}>
          <Typography variant="overline" sx={{ opacity: 0.85 }}>
            Cumulative
          </Typography>
          <Stack
            direction={{ xs: "column", sm: "row" }}
            justifyContent="space-between"
            alignItems={{ sm: "flex-end" }}
            spacing={2}
          >
            <Box>
              <Typography variant="h2" sx={{ fontWeight: 800 }}>
                {cumulative ? formatPercent(cumulative.gpa_percentage, 1) : "—"}
              </Typography>
              <Typography sx={{ opacity: 0.9 }}>
                Letter grade {cumulative?.letter_grade ?? "N/A"}
              </Typography>
            </Box>
            <Box sx={{ textAlign: { xs: "left", sm: "right" } }}>
              <Typography sx={{ opacity: 0.85 }}>
                Total weight: {cumulative?.total_weight ?? 0}
              </Typography>
              <Typography sx={{ opacity: 0.85 }}>
                Recorded grades: {cumulative?.grades.length ?? 0}
              </Typography>
            </Box>
          </Stack>
        </CardContent>
      </Card>

      <Typography variant="h5" sx={{ mb: 2 }}>
        Per-course breakdown
      </Typography>

      {status === "loading" && enrollments.length === 0 ? (
        <LoadingSkeleton rows={4} height={32} />
      ) : enrollments.length === 0 ? (
        <Paper variant="outlined" sx={{ p: 4, textAlign: "center" }}>
          <Typography color="text.secondary">
            You aren&apos;t enrolled in any courses yet — enroll to start tracking grades.
          </Typography>
        </Paper>
      ) : (
        <div className="flex flex-col gap-4">
          {enrollments.map((enrollment) => {
            const summary = perCourse[enrollment.course_id];
            const course = courseLookup.get(enrollment.course_id);
            return (
              <Paper key={enrollment.id} variant="outlined" sx={{ p: 3 }}>
                <Stack
                  direction={{ xs: "column", md: "row" }}
                  justifyContent="space-between"
                  alignItems={{ md: "flex-end" }}
                  spacing={2}
                  sx={{ mb: 2 }}
                >
                  <Box>
                    <Typography variant="overline" color="primary">
                      {course?.code ?? "Course"}
                    </Typography>
                    <Typography variant="h6">{course?.title ?? "—"}</Typography>
                  </Box>
                  <Box sx={{ textAlign: { md: "right" } }}>
                    <Typography variant="h4" color="primary">
                      {summary ? formatPercent(summary.gpa_percentage, 1) : "—"}
                    </Typography>
                    <Typography variant="body2" color="text.secondary">
                      Grade: {summary?.letter_grade ?? "N/A"}
                    </Typography>
                  </Box>
                </Stack>
                <Divider sx={{ my: 2 }} />
                <GradeTable
                  grades={summary?.grades ?? []}
                  emptyMessage="No grades have been recorded for this course yet."
                />
              </Paper>
            );
          })}
        </div>
      )}
    </Container>
  );
}
