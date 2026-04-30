import {
  Box,
  Button,
  Container,
  Divider,
  Paper,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";

import { RoleBadge } from "@/components/common/RoleBadge";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/hooks/useToast";
import { extractApiError } from "@/services/api";
import { userService } from "@/services/userService";
import { useAppDispatch } from "@/store/hooks";
import { fetchCurrentUser } from "@/store/slices/authSlice";
import { formatDateTime, fullName } from "@/utils/format";

const passwordSchema = z
  .object({
    password: z.string().min(8, "Password must be at least 8 characters"),
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    path: ["confirmPassword"],
    message: "Passwords do not match",
  });

type PasswordFormValues = z.infer<typeof passwordSchema>;

export default function ProfilePage() {
  const { user, isAdmin } = useAuth();
  const toast = useToast();
  const dispatch = useAppDispatch();
  const [submitting, setSubmitting] = useState(false);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<PasswordFormValues>({
    resolver: zodResolver(passwordSchema),
    defaultValues: { password: "", confirmPassword: "" },
  });

  if (!user) return null;

  const onChangePassword = handleSubmit(async ({ password }) => {
    if (!isAdmin) {
      toast.warning(
        "Self-service password change isn't enabled for your role yet. Ask an admin to update your password.",
      );
      return;
    }
    setSubmitting(true);
    try {
      await userService.update(user.id, { password });
      toast.success("Password updated.");
      reset({ password: "", confirmPassword: "" });
      dispatch(fetchCurrentUser());
    } catch (err) {
      toast.error(extractApiError(err));
    } finally {
      setSubmitting(false);
    }
  });

  return (
    <Container maxWidth="md" sx={{ py: { xs: 2, md: 4 } }}>
      <Typography variant="h4" sx={{ mb: 3 }}>
        Profile
      </Typography>

      <Paper variant="outlined" sx={{ p: { xs: 3, md: 4 }, mb: 3 }}>
        <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 2 }}>
          <Box>
            <Typography variant="overline" color="text.secondary">
              Account
            </Typography>
            <Typography variant="h6">{fullName(user.first_name, user.last_name)}</Typography>
            <Typography color="text.secondary">{user.email}</Typography>
          </Box>
          <RoleBadge role={user.role} />
        </Stack>
        <Divider sx={{ my: 2 }} />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Box>
            <Typography variant="overline" color="text.secondary">
              Status
            </Typography>
            <Typography>{user.is_active ? "Active" : "Disabled"}</Typography>
          </Box>
          <Box>
            <Typography variant="overline" color="text.secondary">
              Verified
            </Typography>
            <Typography>{user.is_verified ? "Yes" : "No"}</Typography>
          </Box>
          <Box>
            <Typography variant="overline" color="text.secondary">
              Created
            </Typography>
            <Typography>{formatDateTime(user.created_at)}</Typography>
          </Box>
          <Box>
            <Typography variant="overline" color="text.secondary">
              Last updated
            </Typography>
            <Typography>{formatDateTime(user.updated_at)}</Typography>
          </Box>
        </div>
      </Paper>

      <Paper variant="outlined" sx={{ p: { xs: 3, md: 4 } }}>
        <Typography variant="h6" sx={{ mb: 2 }}>
          Change password
        </Typography>
        {!isAdmin && (
          <Typography color="text.secondary" sx={{ mb: 2 }}>
            Note: end-user password updates require admin assistance in this build.
          </Typography>
        )}
        <Box component="form" onSubmit={onChangePassword} noValidate>
          <Stack spacing={2}>
            <TextField
              label="New password"
              type="password"
              autoComplete="new-password"
              error={Boolean(errors.password)}
              helperText={errors.password?.message}
              {...register("password")}
            />
            <TextField
              label="Confirm new password"
              type="password"
              autoComplete="new-password"
              error={Boolean(errors.confirmPassword)}
              helperText={errors.confirmPassword?.message}
              {...register("confirmPassword")}
            />
            <Button type="submit" variant="contained" disabled={submitting}>
              {submitting ? "Updating…" : "Update password"}
            </Button>
          </Stack>
        </Box>
      </Paper>
    </Container>
  );
}
