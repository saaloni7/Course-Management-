import { api } from "./api";
import type {
  Enrollment,
  EnrollmentCreatePayload,
  EnrollmentUpdatePayload,
} from "@/types";

interface ListParams {
  student_id?: string;
  course_id?: string;
  page?: number;
  size?: number;
}

export const enrollmentService = {
  async list(params: ListParams = {}): Promise<Enrollment[]> {
    const { data } = await api.get<Enrollment[]>("/enrollments", { params });
    return data;
  },
  async enroll(payload: EnrollmentCreatePayload): Promise<Enrollment> {
    const { data } = await api.post<Enrollment>("/enrollments", payload);
    return data;
  },
  async update(id: string, payload: EnrollmentUpdatePayload): Promise<Enrollment> {
    const { data } = await api.patch<Enrollment>(`/enrollments/${id}`, payload);
    return data;
  },
  async unenroll(id: string): Promise<void> {
    await api.delete(`/enrollments/${id}`);
  },
};
