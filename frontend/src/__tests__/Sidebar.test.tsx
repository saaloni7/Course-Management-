import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { Sidebar } from "@/components/common/Sidebar";
import { renderWithProviders } from "@/test-utils/renderWithProviders";
import type { User } from "@/types";

const baseUser: User = {
  id: "00000000-0000-0000-0000-000000000001",
  email: "user@example.com",
  first_name: "Test",
  last_name: "User",
  role: "STUDENT",
  is_active: true,
  is_verified: true,
  created_at: new Date().toISOString(),
  updated_at: new Date().toISOString(),
};

describe("Sidebar role-based rendering", () => {
  it("hides admin and instructor links for students", () => {
    renderWithProviders(<Sidebar />, {
      initialAuth: {
        user: baseUser,
        role: "STUDENT",
        accessToken: "token",
      },
    });
    expect(screen.queryByText(/^Admin$/)).toBeNull();
    expect(screen.queryByText(/^Instructor$/)).toBeNull();
    expect(screen.getByText(/grades/i)).toBeInTheDocument();
    expect(screen.getByText(/my courses/i)).toBeInTheDocument();
  });

  it("shows admin link and audit logs for admins", () => {
    renderWithProviders(<Sidebar />, {
      initialAuth: {
        user: { ...baseUser, role: "ADMIN" },
        role: "ADMIN",
        accessToken: "token",
      },
    });
    expect(screen.getByText(/^Admin$/)).toBeInTheDocument();
    expect(screen.getByText(/audit logs/i)).toBeInTheDocument();
  });

  it("shows Instructor link and hides My Courses for instructors", () => {
    renderWithProviders(<Sidebar />, {
      initialAuth: {
        user: { ...baseUser, role: "INSTRUCTOR" },
        role: "INSTRUCTOR",
        accessToken: "token",
      },
    });
    expect(screen.getByText(/^Instructor$/)).toBeInTheDocument();
    expect(screen.queryByText(/my courses/i)).toBeNull();
    expect(screen.queryByText(/^Admin$/)).toBeNull();
  });

  it("renders nothing when not authenticated", () => {
    const { container } = renderWithProviders(<Sidebar />);
    expect(container.firstChild).toBeNull();
  });
});
