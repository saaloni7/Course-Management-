import {
  Box,
  Button,
  Container,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  MenuItem,
  Paper,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Tooltip,
  Typography,
} from "@mui/material";
import DeleteIcon from "@mui/icons-material/Delete";
import EditIcon from "@mui/icons-material/Edit";
import RefreshIcon from "@mui/icons-material/Refresh";
import SettingsIcon from "@mui/icons-material/Settings";
import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect, useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { Link as RouterLink } from "react-router-dom";
import { z } from "zod";

import { LoadingSkeleton } from "@/components/common/LoadingSkeleton";
import { RoleBadge } from "@/components/common/RoleBadge";
import {
  CourseForm,
  type CourseFormValues,
} from "@/components/courses/CourseForm";
import { useToast } from "@/hooks/useToast";
import { extractApiError } from "@/services/api";
import { courseService } from "@/services/courseService";
import { userService } from "@/services/userService";
import type { Course, User, UserRole } from "@/types";
import { fullName } from "@/utils/format";

const userSchema = z.object({
  email: z.string().email("Enter a valid email"),
  password: z.string().min(8, "Password must be at least 8 characters"),
  first_name: z.string().min(1).max(100),
  last_name: z.string().min(1).max(100),
  role: z.enum(["ADMIN", "INSTRUCTOR", "STUDENT"]),
});

type UserFormValues = z.infer<typeof userSchema>;

const ROLE_OPTIONS: { value: UserRole; label: string }[] = [
  { value: "STUDENT", label: "Student" },
  { value: "INSTRUCTOR", label: "Instructor" },
  { value: "ADMIN", label: "Admin" },
];

export default function AdminDashboard() {
  const toast = useToast();
  const [users, setUsers] = useState<User[]>([]);
  const [usersLoading, setUsersLoading] = useState(false);
  const [courses, setCourses] = useState<Course[]>([]);
  const [coursesLoading, setCoursesLoading] = useState(false);
  const [createUserOpen, setCreateUserOpen] = useState(false);
  const [creatingUser, setCreatingUser] = useState(false);
  const [courseDialog, setCourseDialog] = useState<{
    open: boolean;
    initial?: Course | null;
  }>({ open: false });
  const [savingCourse, setSavingCourse] = useState(false);

  const userForm = useForm<UserFormValues>({
    resolver: zodResolver(userSchema),
    defaultValues: {
      email: "",
      password: "",
      first_name: "",
      last_name: "",
      role: "STUDENT",
    },
  });

  const loadUsers = async () => {
    setUsersLoading(true);
    try {
      const { items } = await userService.list({ page: 1, size: 50 });
      setUsers(items);
    } catch (err) {
      toast.error(extractApiError(err));
    } finally {
      setUsersLoading(false);
    }
  };

  const loadCourses = async () => {
    setCoursesLoading(true);
    try {
      const { items } = await courseService.list({ page: 1, size: 100 });
      setCourses(items);
    } catch (err) {
      toast.error(extractApiError(err));
    } finally {
      setCoursesLoading(false);
    }
  };

  useEffect(() => {
    loadUsers();
    loadCourses();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const instructors = useMemo(
    () => users.filter((u) => u.role === "INSTRUCTOR" && u.is_active),
    [users],
  );

  const userById = useMemo(() => {
    const map = new Map<string, User>();
    users.forEach((u) => map.set(u.id, u));
    return map;
  }, [users]);

  const onCreateUser = userForm.handleSubmit(async (values) => {
    setCreatingUser(true);
    try {
      const created = await userService.create(values);
      toast.success(`Created ${created.email}`);
      setCreateUserOpen(false);
      userForm.reset();
      loadUsers();
    } catch (err) {
      toast.error(extractApiError(err));
    } finally {
      setCreatingUser(false);
    }
  });

  const handleDeleteUser = async (user: User) => {
    if (!confirm(`Delete ${user.email}?`)) return;
    try {
      await userService.remove(user.id);
      toast.success("User deleted");
      setUsers((prev) => prev.filter((u) => u.id !== user.id));
    } catch (err) {
      toast.error(extractApiError(err));
    }
  };

  const handleToggleActive = async (user: User) => {
    try {
      const updated = await userService.update(user.id, {
        is_active: !user.is_active,
      });
      toast.success(
        `${updated.email} ${updated.is_active ? "activated" : "disabled"}`,
      );
      setUsers((prev) => prev.map((u) => (u.id === updated.id ? updated : u)));
    } catch (err) {
      toast.error(extractApiError(err));
    }
  };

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
          instructor_id: values.instructor_id || undefined,
        });
        toast.success(`Updated ${courseDialog.initial.code}`);
      } else {
        if (!values.instructor_id) {
          toast.error("Pick an instructor for the course");
          setSavingCourse(false);
          return;
        }
        await courseService.create({
          code: values.code,
          title: values.title,
          description: values.description || undefined,
          credits: values.credits,
          capacity: values.capacity,
          status: values.status,
          instructor_id: values.instructor_id,
        });
        toast.success(`Course ${values.code.toUpperCase()} created`);
      }
      setCourseDialog({ open: false });
      loadCourses();
    } catch (err) {
      toast.error(extractApiError(err));
    } finally {
      setSavingCourse(false);
    }
  };

  const handleDeleteCourse = async (course: Course) => {
    if (!confirm(`Delete course ${course.code}? This cannot be undone.`)) return;
    try {
      await courseService.remove(course.id);
      toast.success(`Deleted ${course.code}`);
      setCourses((prev) => prev.filter((c) => c.id !== course.id));
    } catch (err) {
      toast.error(extractApiError(err));
    }
  };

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
          <Typography variant="h4">Admin dashboard</Typography>
          <Typography color="text.secondary">
            Manage users, create courses, and monitor platform activity.
          </Typography>
        </Box>
        <Stack direction="row" spacing={1}>
          <Tooltip title="Refresh">
            <IconButton
              onClick={() => {
                loadUsers();
                loadCourses();
              }}
            >
              <RefreshIcon />
            </IconButton>
          </Tooltip>
          <Button variant="outlined" onClick={() => setCreateUserOpen(true)}>
            + New user
          </Button>
          <Button
            variant="contained"
            onClick={() => setCourseDialog({ open: true, initial: null })}
            disabled={instructors.length === 0}
          >
            + New course
          </Button>
        </Stack>
      </Stack>

      {instructors.length === 0 && (
        <Paper
          variant="outlined"
          sx={{ p: 2, mb: 3, bgcolor: "warning.50", borderColor: "warning.main" }}
        >
          <Typography variant="body2" color="warning.dark">
            No active instructors yet — create an instructor user before adding a
            course.
          </Typography>
        </Paper>
      )}

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-6">
        <Paper variant="outlined" sx={{ p: 2.5 }}>
          <Typography variant="overline" color="text.secondary">
            Users
          </Typography>
          <Typography variant="h4">{users.length}</Typography>
        </Paper>
        <Paper variant="outlined" sx={{ p: 2.5 }}>
          <Typography variant="overline" color="text.secondary">
            Instructors
          </Typography>
          <Typography variant="h4">{instructors.length}</Typography>
        </Paper>
        <Paper variant="outlined" sx={{ p: 2.5 }}>
          <Typography variant="overline" color="text.secondary">
            Courses
          </Typography>
          <Typography variant="h4">{courses.length}</Typography>
        </Paper>
        <Paper variant="outlined" sx={{ p: 2.5 }}>
          <Typography variant="overline" color="text.secondary">
            Active users
          </Typography>
          <Typography variant="h4">
            {users.filter((u) => u.is_active).length}
          </Typography>
        </Paper>
      </div>

      <Paper variant="outlined" sx={{ mb: 4 }}>
        <Box sx={{ p: 2, borderBottom: "1px solid", borderColor: "divider" }}>
          <Typography variant="h6">Users</Typography>
        </Box>
        {usersLoading ? (
          <Box sx={{ p: 3 }}>
            <LoadingSkeleton rows={5} />
          </Box>
        ) : (
          <TableContainer sx={{ maxWidth: "100%", overflowX: "auto" }}>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>Name</TableCell>
                  <TableCell>Email</TableCell>
                  <TableCell>Role</TableCell>
                  <TableCell>Status</TableCell>
                  <TableCell align="right">Actions</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {users.map((user) => (
                  <TableRow key={user.id} hover>
                    <TableCell>
                      {fullName(user.first_name, user.last_name)}
                    </TableCell>
                    <TableCell>{user.email}</TableCell>
                    <TableCell>
                      <RoleBadge role={user.role} />
                    </TableCell>
                    <TableCell>
                      {user.is_active ? "Active" : "Disabled"}
                    </TableCell>
                    <TableCell align="right">
                      <Tooltip
                        title={user.is_active ? "Disable" : "Activate"}
                      >
                        <IconButton
                          onClick={() => handleToggleActive(user)}
                          size="small"
                        >
                          <EditIcon fontSize="small" />
                        </IconButton>
                      </Tooltip>
                      <Tooltip title="Delete">
                        <IconButton
                          color="error"
                          onClick={() => handleDeleteUser(user)}
                          size="small"
                        >
                          <DeleteIcon fontSize="small" />
                        </IconButton>
                      </Tooltip>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        )}
      </Paper>

      <Paper variant="outlined">
        <Stack
          direction="row"
          justifyContent="space-between"
          alignItems="center"
          sx={{ p: 2, borderBottom: "1px solid", borderColor: "divider" }}
        >
          <Typography variant="h6">Courses</Typography>
          <Button
            variant="contained"
            size="small"
            onClick={() => setCourseDialog({ open: true, initial: null })}
            disabled={instructors.length === 0}
          >
            + New course
          </Button>
        </Stack>
        {coursesLoading ? (
          <Box sx={{ p: 3 }}>
            <LoadingSkeleton rows={4} />
          </Box>
        ) : courses.length === 0 ? (
          <Box sx={{ p: 4, textAlign: "center" }}>
            <Typography color="text.secondary">
              No courses yet — click <strong>New course</strong> to add one.
            </Typography>
          </Box>
        ) : (
          <TableContainer sx={{ maxWidth: "100%", overflowX: "auto" }}>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>Code</TableCell>
                  <TableCell>Title</TableCell>
                  <TableCell>Instructor</TableCell>
                  <TableCell>Status</TableCell>
                  <TableCell align="right">Capacity</TableCell>
                  <TableCell align="right">Credits</TableCell>
                  <TableCell align="right">Actions</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {courses.map((course) => {
                  const instructor = userById.get(course.instructor_id);
                  return (
                    <TableRow key={course.id} hover>
                      <TableCell>{course.code}</TableCell>
                      <TableCell>{course.title}</TableCell>
                      <TableCell>
                        {instructor
                          ? fullName(instructor.first_name, instructor.last_name)
                          : course.instructor_id.slice(0, 8)}
                      </TableCell>
                      <TableCell>{course.status}</TableCell>
                      <TableCell align="right">{course.capacity}</TableCell>
                      <TableCell align="right">{course.credits}</TableCell>
                      <TableCell align="right">
                        <Tooltip title="Manage assignments + students">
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
                              setCourseDialog({ open: true, initial: course })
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

      <CourseForm
        open={courseDialog.open}
        onClose={() => setCourseDialog({ open: false })}
        onSubmit={handleSaveCourse}
        initial={courseDialog.initial}
        submitting={savingCourse}
        instructors={instructors}
        title={
          courseDialog.initial
            ? `Edit ${courseDialog.initial.code}`
            : "Create a new course"
        }
      />

      <Dialog
        open={createUserOpen}
        onClose={() => setCreateUserOpen(false)}
        fullWidth
        maxWidth="sm"
      >
        <form onSubmit={onCreateUser} noValidate>
          <DialogTitle>Create user</DialogTitle>
          <DialogContent>
            <Stack spacing={2} sx={{ mt: 1 }}>
              <Box className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <TextField
                  label="First name"
                  error={Boolean(userForm.formState.errors.first_name)}
                  helperText={userForm.formState.errors.first_name?.message}
                  {...userForm.register("first_name")}
                />
                <TextField
                  label="Last name"
                  error={Boolean(userForm.formState.errors.last_name)}
                  helperText={userForm.formState.errors.last_name?.message}
                  {...userForm.register("last_name")}
                />
              </Box>
              <TextField
                label="Email"
                type="email"
                error={Boolean(userForm.formState.errors.email)}
                helperText={userForm.formState.errors.email?.message}
                {...userForm.register("email")}
              />
              <TextField
                label="Temporary password"
                type="password"
                error={Boolean(userForm.formState.errors.password)}
                helperText={userForm.formState.errors.password?.message}
                {...userForm.register("password")}
              />
              <TextField
                select
                label="Role"
                defaultValue="STUDENT"
                error={Boolean(userForm.formState.errors.role)}
                helperText={userForm.formState.errors.role?.message}
                {...userForm.register("role")}
              >
                {ROLE_OPTIONS.map((opt) => (
                  <MenuItem key={opt.value} value={opt.value}>
                    {opt.label}
                  </MenuItem>
                ))}
              </TextField>
            </Stack>
          </DialogContent>
          <DialogActions>
            <Button onClick={() => setCreateUserOpen(false)}>Cancel</Button>
            <Button type="submit" variant="contained" disabled={creatingUser}>
              {creatingUser ? "Creating…" : "Create"}
            </Button>
          </DialogActions>
        </form>
      </Dialog>
    </Container>
  );
}
