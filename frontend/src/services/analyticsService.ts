import { api } from "./api";
import type {
  CourseAnalytics,
  InstructorAnalytics,
  PlatformAnalytics,
  StudentAnalytics,
} from "@/types";

export const analyticsService = {
  async platform(): Promise<PlatformAnalytics> {
    const { data } = await api.get<PlatformAnalytics>("/analytics/platform");
    return data;
  },
  async course(courseId: string): Promise<CourseAnalytics> {
    const { data } = await api.get<CourseAnalytics>(`/analytics/courses/${courseId}`);
    return data;
  },
  async instructor(instructorId: string): Promise<InstructorAnalytics> {
    const { data } = await api.get<InstructorAnalytics>(
      `/analytics/instructors/${instructorId}`,
    );
    return data;
  },
  async student(studentId: string): Promise<StudentAnalytics> {
    const { data } = await api.get<StudentAnalytics>(`/analytics/students/${studentId}`);
    return data;
  },
};
