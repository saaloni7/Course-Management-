import {
  Box,
  Button,
  Card,
  CardActions,
  CardContent,
  Chip,
  Typography,
} from "@mui/material";
import { Link as RouterLink } from "react-router-dom";

import type { Course, CourseStatus } from "@/types";
import { formatDate } from "@/utils/format";

const STATUS_COLOR: Record<
  CourseStatus,
  "default" | "primary" | "success" | "warning"
> = {
  DRAFT: "default",
  PUBLISHED: "success",
  ARCHIVED: "warning",
};

interface Props {
  course: Course;
  onEnroll?: (course: Course) => void;
  enrolling?: boolean;
  isEnrolled?: boolean;
  canEnroll?: boolean;
}

export function CourseCard({
  course,
  onEnroll,
  enrolling = false,
  isEnrolled = false,
  canEnroll = true,
}: Props) {
  return (
    <Card
      className="h-full flex flex-col"
      role="article"
      aria-labelledby={`course-${course.id}-title`}
    >
      <CardContent className="flex-1">
        <Box className="flex items-start justify-between gap-2">
          <Box className="flex-1 min-w-0">
            <Typography
              variant="overline"
              color="primary"
              sx={{ letterSpacing: 1.5 }}
            >
              {course.code}
            </Typography>
            <Typography
              id={`course-${course.id}-title`}
              variant="h6"
              sx={{ mb: 1, lineHeight: 1.3 }}
            >
              {course.title}
            </Typography>
          </Box>
          <Chip
            size="small"
            label={course.status}
            color={STATUS_COLOR[course.status]}
            variant="outlined"
          />
        </Box>

        <Typography
          variant="body2"
          color="text.secondary"
          sx={{
            display: "-webkit-box",
            WebkitLineClamp: 3,
            WebkitBoxOrient: "vertical",
            overflow: "hidden",
            mb: 2,
            minHeight: "3.6em",
          }}
        >
          {course.description ?? "No description provided."}
        </Typography>

        <Box className="flex flex-wrap gap-2 text-xs text-slate-500">
          <Chip size="small" label={`${course.credits} credits`} />
          <Chip size="small" label={`Capacity ${course.capacity}`} />
          {course.start_date && (
            <Chip size="small" label={`Starts ${formatDate(course.start_date)}`} />
          )}
        </Box>
      </CardContent>

      <CardActions className="px-4 pb-3 gap-2">
        <Button component={RouterLink} to={`/courses/${course.id}`} size="small">
          View details
        </Button>
        {onEnroll && (
          <Button
            size="small"
            variant="contained"
            disabled={enrolling || isEnrolled || !canEnroll}
            onClick={() => onEnroll(course)}
            aria-label={
              isEnrolled
                ? `Already enrolled in ${course.code}`
                : `Enroll in ${course.code}`
            }
          >
            {isEnrolled ? "Enrolled" : enrolling ? "Enrolling…" : "Enroll"}
          </Button>
        )}
      </CardActions>
    </Card>
  );
}
