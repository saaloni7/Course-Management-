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
import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";

import type { Course, CourseStatus, User } from "@/types";

const schema = z.object({
  code: z
    .string()
    .min(2, "Code must be at least 2 characters")
    .max(20, "Code must be at most 20 characters")
    .regex(/^[A-Za-z0-9-]+$/, "Letters, digits, and dashes only"),
  title: z.string().min(1, "Title is required").max(255),
  description: z.string().max(2000).optional().or(z.literal("")),
  credits: z.coerce.number().int().min(0).max(20),
  capacity: z.coerce.number().int().min(0).max(10000),
  status: z.enum(["DRAFT", "PUBLISHED", "ARCHIVED"]),
  instructor_id: z
    .string()
    .uuid("Pick an instructor")
    .optional()
    .or(z.literal("")),
});

export type CourseFormValues = z.infer<typeof schema>;

const STATUS_OPTIONS: { value: CourseStatus; label: string }[] = [
  { value: "DRAFT", label: "Draft" },
  { value: "PUBLISHED", label: "Published" },
  { value: "ARCHIVED", label: "Archived" },
];

interface Props {
  open: boolean;
  onClose: () => void;
  onSubmit: (values: CourseFormValues) => Promise<void>;
  initial?: Course | null;
  submitting?: boolean;
  title?: string;
  /** When provided, an instructor selector is shown (use for admins). */
  instructors?: User[];
}

export function CourseForm({
  open,
  onClose,
  onSubmit,
  initial,
  submitting = false,
  title = "New course",
  instructors,
}: Props) {
  const showInstructor = Boolean(instructors && instructors.length > 0);
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<CourseFormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      code: "",
      title: "",
      description: "",
      credits: 3,
      capacity: 30,
      status: "DRAFT",
      instructor_id: "",
    },
  });

  useEffect(() => {
    if (open) {
      reset({
        code: initial?.code ?? "",
        title: initial?.title ?? "",
        description: initial?.description ?? "",
        credits: initial?.credits ?? 3,
        capacity: initial?.capacity ?? 30,
        status: initial?.status ?? "DRAFT",
        instructor_id: initial?.instructor_id ?? "",
      });
    }
  }, [open, initial, reset]);

  const submit = handleSubmit(async (values) => {
    await onSubmit(values);
  });

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="sm">
      <form onSubmit={submit} noValidate>
        <DialogTitle>{title}</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ mt: 1 }}>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <TextField
                label="Course code"
                placeholder="e.g. CS101"
                error={Boolean(errors.code)}
                helperText={errors.code?.message}
                disabled={Boolean(initial)}
                {...register("code")}
              />
              <TextField
                select
                label="Status"
                defaultValue={initial?.status ?? "DRAFT"}
                error={Boolean(errors.status)}
                helperText={errors.status?.message}
                {...register("status")}
              >
                {STATUS_OPTIONS.map((opt) => (
                  <MenuItem key={opt.value} value={opt.value}>
                    {opt.label}
                  </MenuItem>
                ))}
              </TextField>
            </div>
            {showInstructor && (
              <TextField
                select
                label="Instructor"
                defaultValue={initial?.instructor_id ?? ""}
                error={Boolean(errors.instructor_id)}
                helperText={
                  errors.instructor_id?.message ??
                  "Assign the instructor who will teach this course"
                }
                {...register("instructor_id")}
              >
                <MenuItem value="" disabled>
                  Select an instructor
                </MenuItem>
                {instructors!.map((u) => (
                  <MenuItem key={u.id} value={u.id}>
                    {u.first_name} {u.last_name} — {u.email}
                  </MenuItem>
                ))}
              </TextField>
            )}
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
                label="Credits"
                type="number"
                error={Boolean(errors.credits)}
                helperText={errors.credits?.message}
                {...register("credits")}
              />
              <TextField
                label="Capacity"
                type="number"
                error={Boolean(errors.capacity)}
                helperText={errors.capacity?.message}
                {...register("capacity")}
              />
            </div>
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button type="submit" variant="contained" disabled={submitting}>
            {submitting ? "Saving…" : initial ? "Save changes" : "Create course"}
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
