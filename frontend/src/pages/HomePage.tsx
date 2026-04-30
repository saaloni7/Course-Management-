import {
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  Container,
  Stack,
  Typography,
} from "@mui/material";
import { useEffect } from "react";
import { Link as RouterLink } from "react-router-dom";

import { CardSkeletonGrid } from "@/components/common/LoadingSkeleton";
import { CourseCard } from "@/components/courses/CourseCard";
import { useAuth } from "@/hooks/useAuth";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { fetchCourses } from "@/store/slices/coursesSlice";

export default function HomePage() {
  const { user, isAuthenticated } = useAuth();
  const dispatch = useAppDispatch();
  const { items, status } = useAppSelector((s) => s.courses);

  useEffect(() => {
    dispatch(fetchCourses({ page: 1, size: 6 }));
  }, [dispatch]);

  return (
    <Container maxWidth="lg" sx={{ py: { xs: 2, md: 4 } }}>
      <Box
        sx={{
          borderRadius: 4,
          p: { xs: 4, md: 6 },
          mb: 5,
          color: "primary.contrastText",
          background: "linear-gradient(135deg, #2a4ad8 0%, #5b87fb 100%)",
        }}
      >
        <Stack spacing={2} sx={{ maxWidth: 720 }}>
          <Chip
            label="Enterprise Course Management"
            sx={{
              alignSelf: "flex-start",
              bgcolor: "rgba(255,255,255,0.18)",
              color: "inherit",
              fontWeight: 600,
            }}
          />
          <Typography variant="h3" sx={{ fontWeight: 700 }}>
            {isAuthenticated && user
              ? `Welcome back, ${user.first_name}.`
              : "Run academics like a product team."}
          </Typography>
          <Typography sx={{ opacity: 0.9, fontSize: { xs: 16, md: 18 } }}>
            Catalog courses, manage enrollments, grade assignments, and analyse outcomes —
            all from one role-aware workspace.
          </Typography>
          <Stack direction={{ xs: "column", sm: "row" }} spacing={2}>
            <Button
              component={RouterLink}
              to="/courses"
              variant="contained"
              color="inherit"
              sx={{ color: "primary.main", fontWeight: 700 }}
            >
              Browse courses
            </Button>
            {!isAuthenticated && (
              <Button
                component={RouterLink}
                to="/register"
                variant="outlined"
                sx={{
                  color: "inherit",
                  borderColor: "rgba(255,255,255,0.6)",
                  "&:hover": { borderColor: "#fff" },
                }}
              >
                Get started free
              </Button>
            )}
          </Stack>
        </Stack>
      </Box>

      <Stack
        direction={{ xs: "column", sm: "row" }}
        spacing={2}
        alignItems={{ xs: "flex-start", sm: "center" }}
        justifyContent="space-between"
        sx={{ mb: 2 }}
      >
        <Typography variant="h5">Featured courses</Typography>
        <Button component={RouterLink} to="/courses" size="small">
          View all
        </Button>
      </Stack>

      {status === "loading" ? (
        <CardSkeletonGrid count={6} />
      ) : items.length === 0 ? (
        <Card variant="outlined">
          <CardContent>
            <Typography color="text.secondary">
              No courses are published yet. Once your team adds courses, they&apos;ll show up here.
            </Typography>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {items.slice(0, 6).map((course) => (
            <CourseCard key={course.id} course={course} />
          ))}
        </div>
      )}
    </Container>
  );
}
