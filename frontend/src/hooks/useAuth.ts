import { useMemo } from "react";

import { useAppSelector } from "@/store/hooks";
import type { UserRole } from "@/types";

export function useAuth() {
  const auth = useAppSelector((s) => s.auth);
  return useMemo(
    () => ({
      user: auth.user,
      role: auth.role,
      accessToken: auth.accessToken,
      isAuthenticated: Boolean(auth.user && auth.accessToken),
      initialized: auth.initialized,
      hasRole: (...roles: UserRole[]) => Boolean(auth.role && roles.includes(auth.role)),
      isAdmin: auth.role === "ADMIN",
      isInstructor: auth.role === "INSTRUCTOR",
      isStudent: auth.role === "STUDENT",
    }),
    [auth],
  );
}
