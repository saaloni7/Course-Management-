import { api } from "./api";
import type {
  Assignment,
  AssignmentCreatePayload,
  AssignmentUpdatePayload,
} from "@/types";

export const assignmentService = {
  async list(courseId: string): Promise<Assignment[]> {
    const { data } = await api.get<Assignment[]>("/assignments", {
      params: { course_id: courseId },
    });
    return data;
  },
  async get(id: string): Promise<Assignment> {
    const { data } = await api.get<Assignment>(`/assignments/${id}`);
    return data;
  },
  async create(payload: AssignmentCreatePayload): Promise<Assignment> {
    const { data } = await api.post<Assignment>("/assignments", payload);
    return data;
  },
  async update(id: string, payload: AssignmentUpdatePayload): Promise<Assignment> {
    const { data } = await api.patch<Assignment>(`/assignments/${id}`, payload);
    return data;
  },
  async remove(id: string): Promise<void> {
    await api.delete(`/assignments/${id}`);
  },
};
