import { api } from "./api";
import type {
  GpaSummary,
  Grade,
  GradeCreatePayload,
  GradeUpdatePayload,
} from "@/types";

export const gradeService = {
  async create(payload: GradeCreatePayload): Promise<Grade> {
    const { data } = await api.post<Grade>("/grades", payload);
    return data;
  },
  async update(id: string, payload: GradeUpdatePayload): Promise<Grade> {
    const { data } = await api.patch<Grade>(`/grades/${id}`, payload);
    return data;
  },
  async remove(id: string): Promise<void> {
    await api.delete(`/grades/${id}`);
  },
  async listForEnrollment(enrollmentId: string): Promise<Grade[]> {
    const { data } = await api.get<Grade[]>(`/grades/enrollment/${enrollmentId}`);
    return data;
  },
  async gpaForStudent(studentId: string): Promise<GpaSummary> {
    const { data } = await api.get<GpaSummary>(`/grades/gpa/student/${studentId}`);
    return data;
  },
  async gpaForStudentInCourse(studentId: string, courseId: string): Promise<GpaSummary> {
    const { data } = await api.get<GpaSummary>(
      `/grades/gpa/student/${studentId}/course/${courseId}`,
    );
    return data;
  },
};
