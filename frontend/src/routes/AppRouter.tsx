import { lazy, Suspense } from "react";
import { Navigate, Route, Routes } from "react-router-dom";

import { AppLayout } from "@/components/common/AppLayout";
import { LoadingSkeleton } from "@/components/common/LoadingSkeleton";
import { PrivateRoute } from "@/components/common/PrivateRoute";

const HomePage = lazy(() => import("@/pages/HomePage"));
const LoginPage = lazy(() => import("@/pages/LoginPage"));
const RegisterPage = lazy(() => import("@/pages/RegisterPage"));
const CourseListPage = lazy(() => import("@/pages/CourseListPage"));
const CourseDetailPage = lazy(() => import("@/pages/CourseDetailPage"));
const MyCoursesPage = lazy(() => import("@/pages/MyCoursesPage"));
const GradePage = lazy(() => import("@/pages/GradePage"));
const ProfilePage = lazy(() => import("@/pages/ProfilePage"));
const AdminDashboard = lazy(() => import("@/pages/AdminDashboard"));
const AuditLogsPage = lazy(() => import("@/pages/AuditLogsPage"));
const CourseManagePage = lazy(() => import("@/pages/CourseManagePage"));
const InstructorDashboard = lazy(() => import("@/pages/InstructorDashboard"));
const NotFoundPage = lazy(() => import("@/pages/NotFoundPage"));
const ForbiddenPage = lazy(() => import("@/pages/ForbiddenPage"));

function PageFallback() {
  return (
    <div className="p-6">
      <LoadingSkeleton rows={6} height={28} />
    </div>
  );
}

export function AppRouter() {
  return (
    <Suspense fallback={<PageFallback />}>
      <Routes>
        <Route element={<AppLayout />}>
          <Route path="/" element={<HomePage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/forbidden" element={<ForbiddenPage />} />

          <Route element={<PrivateRoute />}>
            <Route path="/courses" element={<CourseListPage />} />
            <Route path="/courses/:courseId" element={<CourseDetailPage />} />
            <Route path="/profile" element={<ProfilePage />} />
          </Route>

          <Route element={<PrivateRoute roles={["STUDENT"]} />}>
            <Route path="/my-courses" element={<MyCoursesPage />} />
            <Route path="/grades" element={<GradePage />} />
          </Route>

          <Route element={<PrivateRoute roles={["INSTRUCTOR", "ADMIN"]} />}>
            <Route path="/instructor" element={<InstructorDashboard />} />
            <Route
              path="/courses/:courseId/manage"
              element={<CourseManagePage />}
            />
          </Route>

          <Route element={<PrivateRoute roles={["ADMIN"]} />}>
            <Route path="/admin" element={<AdminDashboard />} />
            <Route path="/admin/audit-logs" element={<AuditLogsPage />} />
          </Route>

          <Route path="/404" element={<NotFoundPage />} />
          <Route path="*" element={<Navigate to="/404" replace />} />
        </Route>
      </Routes>
    </Suspense>
  );
}
