import {
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  MenuItem,
  Stack,
  TextField,
} from "@mui/material";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";

import type { Course } from "@/types";

const schema = z.object({
  course_id: z.string().uuid({ message: "Select a course" }),
  student_id: z
    .string()
    .uuid({ message: "Invalid student id" })
    .optional()
    .or(z.literal("")),
});

export type EnrollmentFormValues = z.infer<typeof schema>;

interface Props {
  open: boolean;
  onClose: () => void;
  onSubmit: (values: { course_id: string; student_id?: string }) => Promise<void>;
  courses: Course[];
  defaultCourseId?: string;
  showStudentField?: boolean;
  submitting?: boolean;
}

export function EnrollmentForm({
  open,
  onClose,
  onSubmit,
  courses,
  defaultCourseId,
  showStudentField = false,
  submitting = false,
}: Props) {
  const {
    register,
    handleSubmit,
    formState: { errors },
    reset,
  } = useForm<EnrollmentFormValues>({
    resolver: zodResolver(schema),
    defaultValues: { course_id: defaultCourseId ?? "", student_id: "" },
  });

  const submit = handleSubmit(async (values) => {
    await onSubmit({
      course_id: values.course_id,
      student_id: values.student_id ? values.student_id : undefined,
    });
    reset();
  });

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="sm">
      <form onSubmit={submit} noValidate>
        <DialogTitle>Enroll in a course</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ mt: 1 }}>
            <TextField
              select
              label="Course"
              defaultValue={defaultCourseId ?? ""}
              error={Boolean(errors.course_id)}
              helperText={errors.course_id?.message}
              {...register("course_id")}
            >
              <MenuItem value="" disabled>
                Select a course
              </MenuItem>
              {courses.map((course) => (
                <MenuItem key={course.id} value={course.id}>
                  {course.code} — {course.title}
                </MenuItem>
              ))}
            </TextField>
            {showStudentField && (
              <TextField
                label="Student id (optional)"
                placeholder="Leave blank to enroll yourself"
                error={Boolean(errors.student_id)}
                helperText={errors.student_id?.message}
                {...register("student_id")}
              />
            )}
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button type="submit" variant="contained" disabled={submitting}>
            {submitting ? "Enrolling…" : "Enroll"}
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
