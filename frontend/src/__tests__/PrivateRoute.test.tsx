import { Route, Routes } from "react-router-dom";
import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { PrivateRoute } from "@/components/common/PrivateRoute";
import { renderWithProviders } from "@/test-utils/renderWithProviders";
import type { User } from "@/types";

const adminUser: User = {
  id: "00000000-0000-0000-0000-000000000099",
  email: "admin@example.com",
  first_name: "Ada",
  last_name: "Min",
  role: "ADMIN",
  is_active: true,
  is_verified: true,
  created_at: new Date().toISOString(),
  updated_at: new Date().toISOString(),
};

function Tree() {
  return (
    <Routes>
      <Route path="/login" element={<div>Login screen</div>} />
      <Route path="/forbidden" element={<div>Forbidden</div>} />
      <Route element={<PrivateRoute roles={["ADMIN"]} />}>
        <Route path="/admin" element={<div>Admin area</div>} />
      </Route>
    </Routes>
  );
}

describe("PrivateRoute", () => {
  it("redirects unauthenticated users to /login", () => {
    renderWithProviders(<Tree />, { route: "/admin" });
    expect(screen.getByText(/login screen/i)).toBeInTheDocument();
  });

  it("redirects authenticated non-admins to /forbidden", () => {
    renderWithProviders(<Tree />, {
      route: "/admin",
      initialAuth: {
        user: { ...adminUser, role: "STUDENT" },
        role: "STUDENT",
        accessToken: "token",
      },
    });
    expect(screen.getByText(/forbidden/i)).toBeInTheDocument();
  });

  it("renders the protected route for admins", () => {
    renderWithProviders(<Tree />, {
      route: "/admin",
      initialAuth: {
        user: adminUser,
        role: "ADMIN",
        accessToken: "token",
      },
    });
    expect(screen.getByText(/admin area/i)).toBeInTheDocument();
  });
});
