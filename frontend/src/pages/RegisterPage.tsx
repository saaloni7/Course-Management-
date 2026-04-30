import {
  Alert,
  Box,
  Button,
  Container,
  Link,
  MenuItem,
  Paper,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { Link as RouterLink, useNavigate } from "react-router-dom";
import { z } from "zod";

import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { clearAuthError, login, registerUser } from "@/store/slices/authSlice";
import { useToast } from "@/hooks/useToast";
import type { UserRole } from "@/types";

const schema = z
  .object({
    first_name: z.string().min(1, "First name is required").max(100),
    last_name: z.string().min(1, "Last name is required").max(100),
    email: z.string().email("Enter a valid email"),
    password: z.string().min(8, "Password must be at least 8 characters"),
    confirmPassword: z.string(),
    role: z.enum(["STUDENT", "INSTRUCTOR"]),
  })
  .refine((data) => data.password === data.confirmPassword, {
    path: ["confirmPassword"],
    message: "Passwords do not match",
  });

type FormValues = z.infer<typeof schema>;

const ROLE_OPTIONS: { value: UserRole; label: string }[] = [
  { value: "STUDENT", label: "Student" },
  { value: "INSTRUCTOR", label: "Instructor" },
];

export default function RegisterPage() {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const { error, status } = useAppSelector((s) => s.auth);
  const toast = useToast();

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      first_name: "",
      last_name: "",
      email: "",
      password: "",
      confirmPassword: "",
      role: "STUDENT",
    },
  });

  useEffect(() => () => void dispatch(clearAuthError()), [dispatch]);

  const onSubmit = handleSubmit(async ({ confirmPassword: _ignored, ...values }) => {
    const result = await dispatch(registerUser(values));
    if (registerUser.fulfilled.match(result)) {
      toast.success("Account created — signing you in.");
      const loginResult = await dispatch(
        login({ email: values.email, password: values.password }),
      );
      if (login.fulfilled.match(loginResult)) {
        navigate("/", { replace: true });
      } else {
        navigate("/login", { replace: true });
      }
    }
  });

  return (
    <Container maxWidth="sm" sx={{ py: { xs: 4, md: 8 } }}>
      <Paper className="p-6 sm:p-8" elevation={0} sx={{ border: "1px solid", borderColor: "divider" }}>
        <Box className="mb-6 text-center">
          <Typography variant="h4" gutterBottom>
            Create your account
          </Typography>
          <Typography color="text.secondary">
            Join as a student or instructor — admin access is granted manually.
          </Typography>
        </Box>

        {error && (
          <Alert severity="error" sx={{ mb: 2 }}>
            {error}
          </Alert>
        )}

        <Box component="form" onSubmit={onSubmit} noValidate>
          <Stack spacing={2}>
            <Box className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <TextField
                label="First name"
                autoComplete="given-name"
                error={Boolean(errors.first_name)}
                helperText={errors.first_name?.message}
                {...register("first_name")}
              />
              <TextField
                label="Last name"
                autoComplete="family-name"
                error={Boolean(errors.last_name)}
                helperText={errors.last_name?.message}
                {...register("last_name")}
              />
            </Box>
            <TextField
              label="Email"
              type="email"
              autoComplete="email"
              error={Boolean(errors.email)}
              helperText={errors.email?.message}
              {...register("email")}
            />
            <Box className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <TextField
                label="Password"
                type="password"
                autoComplete="new-password"
                error={Boolean(errors.password)}
                helperText={errors.password?.message}
                {...register("password")}
              />
              <TextField
                label="Confirm password"
                type="password"
                autoComplete="new-password"
                error={Boolean(errors.confirmPassword)}
                helperText={errors.confirmPassword?.message}
                {...register("confirmPassword")}
              />
            </Box>
            <TextField
              select
              label="Role"
              defaultValue="STUDENT"
              error={Boolean(errors.role)}
              helperText={errors.role?.message}
              {...register("role")}
            >
              {ROLE_OPTIONS.map((opt) => (
                <MenuItem key={opt.value} value={opt.value}>
                  {opt.label}
                </MenuItem>
              ))}
            </TextField>
            <Button
              type="submit"
              size="large"
              variant="contained"
              disabled={isSubmitting || status === "loading"}
            >
              {isSubmitting ? "Creating account…" : "Create account"}
            </Button>
          </Stack>
        </Box>

        <Box sx={{ mt: 3, textAlign: "center" }}>
          <Typography variant="body2" color="text.secondary">
            Already have an account?{" "}
            <Link component={RouterLink} to="/login" fontWeight={600}>
              Sign in
            </Link>
          </Typography>
        </Box>
      </Paper>
    </Container>
  );
}
