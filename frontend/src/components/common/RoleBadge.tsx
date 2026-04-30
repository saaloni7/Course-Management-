import { Chip } from "@mui/material";

import type { UserRole } from "@/types";

const ROLE_COLORS: Record<UserRole, "default" | "primary" | "secondary" | "success"> = {
  ADMIN: "secondary",
  INSTRUCTOR: "primary",
  STUDENT: "success",
};

export function RoleBadge({ role }: { role: UserRole }) {
  return <Chip size="small" label={role} color={ROLE_COLORS[role]} variant="outlined" />;
}
