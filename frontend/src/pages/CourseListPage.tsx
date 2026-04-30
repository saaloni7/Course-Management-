import {
  Box,
  Container,
  InputAdornment,
  MenuItem,
  Pagination,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import SearchIcon from "@mui/icons-material/Search";
import { useEffect, useMemo, useState } from "react";

import { CardSkeletonGrid } from "@/components/common/LoadingSkeleton";
import { CourseCard } from "@/components/courses/CourseCard";
import { useAuth } from "@/hooks/useAuth";
import { useDebounce } from "@/hooks/useDebounce";
import { useToast } from "@/hooks/useToast";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { fetchCourses, setFilters } from "@/store/slices/coursesSlice";
import {
  enrollInCourse,
  fetchMyEnrollments,
} from "@/store/slices/enrollmentsSlice";
import type { Course, CourseStatus } from "@/types";

const STATUS_OPTIONS: { value: CourseStatus | "ALL"; label: string }[] = [
  { value: "ALL", label: "All" },
  { value: "PUBLISHED", label: "Published" },
  { value: "DRAFT", label: "Draft" },
  { value: "ARCHIVED", label: "Archived" },
];

export default function CourseListPage() {
  const dispatch = useAppDispatch();
  const toast = useToast();
  const { items, status, page, pages, size, filters } = useAppSelector(
    (s) => s.courses,
  );
  const enrollments = useAppSelector((s) => s.enrollments.items);
  const { isStudent, user } = useAuth();
  const [enrollingId, setEnrollingId] = useState<string | null>(null);

  const debouncedSearch = useDebounce(filters.search, 350);

  useEffect(() => {
    dispatch(fetchCourses({ page: 1, size }));
    if (user) dispatch(fetchMyEnrollments(user.id));
  }, [dispatch, size, user]);

  const enrolledIds = useMemo(
    () => new Set(enrollments.map((e) => e.course_id)),
    [enrollments],
  );

  const filtered = useMemo(() => {
    const search = debouncedSearch.trim().toLowerCase();
    return items.filter((course) => {
      if (filters.status && filters.status !== "ALL" && course.status !== filters.status) {
        return false;
      }
      if (!search) return true;
      return (
        course.code.toLowerCase().includes(search) ||
        course.title.toLowerCase().includes(search) ||
        course.description?.toLowerCase().includes(search)
      );
    });
  }, [items, filters.status, debouncedSearch]);

  const handleEnroll = async (course: Course) => {
    setEnrollingId(course.id);
    const result = await dispatch(enrollInCourse({ course_id: course.id }));
    if (enrollInCourse.fulfilled.match(result)) {
      toast.success(`Enrolled in ${course.code}`);
      if (user) dispatch(fetchMyEnrollments(user.id));
    } else if (typeof result.payload === "string") {
      toast.error(result.payload);
    }
    setEnrollingId(null);
  };

  const handlePage = (_: unknown, value: number) => {
    dispatch(fetchCourses({ page: value, size }));
  };

  return (
    <Container maxWidth="lg" sx={{ py: { xs: 2, md: 4 } }}>
      <Stack
        direction={{ xs: "column", md: "row" }}
        spacing={2}
        alignItems={{ xs: "stretch", md: "center" }}
        justifyContent="space-between"
        sx={{ mb: 3 }}
      >
        <Box>
          <Typography variant="h4">Course catalog</Typography>
          <Typography color="text.secondary">
            Browse, search, and enroll in available courses.
          </Typography>
        </Box>
        <Stack direction={{ xs: "column", sm: "row" }} spacing={1.5} sx={{ width: { xs: "100%", md: 480 } }}>
          <TextField
            placeholder="Search by code, title, description"
            value={filters.search}
            onChange={(e) => dispatch(setFilters({ search: e.target.value }))}
            InputProps={{
              startAdornment: (
                <InputAdornment position="start">
                  <SearchIcon />
                </InputAdornment>
              ),
            }}
          />
          <TextField
            select
            value={filters.status ?? "ALL"}
            onChange={(e) =>
              dispatch(setFilters({ status: e.target.value as CourseStatus | "ALL" }))
            }
            sx={{ minWidth: { sm: 160 } }}
          >
            {STATUS_OPTIONS.map((opt) => (
              <MenuItem key={opt.value} value={opt.value}>
                {opt.label}
              </MenuItem>
            ))}
          </TextField>
        </Stack>
      </Stack>

      {status === "loading" && items.length === 0 ? (
        <CardSkeletonGrid count={9} />
      ) : filtered.length === 0 ? (
        <Box className="rounded-2xl border border-slate-200 p-10 text-center">
          <Typography color="text.secondary">
            No courses match your filters.
          </Typography>
        </Box>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {filtered.map((course) => (
              <CourseCard
                key={course.id}
                course={course}
                onEnroll={isStudent ? handleEnroll : undefined}
                enrolling={enrollingId === course.id}
                isEnrolled={enrolledIds.has(course.id)}
                canEnroll={course.status === "PUBLISHED"}
              />
            ))}
          </div>

          {pages > 1 && (
            <Stack alignItems="center" sx={{ mt: 4 }}>
              <Pagination
                count={pages}
                page={page}
                onChange={handlePage}
                color="primary"
                shape="rounded"
              />
            </Stack>
          )}
        </>
      )}
    </Container>
  );
}
