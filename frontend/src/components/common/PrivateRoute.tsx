import { Navigate, Outlet, useLocation } from "react-router-dom";

import { LoadingSkeleton } from "./LoadingSkeleton";
import { useAuth } from "@/hooks/useAuth";
import type { UserRole } from "@/types";

interface Props {
  roles?: UserRole[];
}

export function PrivateRoute({ roles }: Props) {
  const { isAuthenticated, initialized, hasRole } = useAuth();
  const location = useLocation();

  if (!initialized) {
    return (
      <div className="p-6">
        <LoadingSkeleton rows={6} />
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (roles && roles.length > 0 && !hasRole(...roles)) {
    return <Navigate to="/forbidden" replace />;
  }

  return <Outlet />;
}
