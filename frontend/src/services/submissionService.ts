import { api } from "./api";
import type { Submission } from "@/types";

export const submissionService = {
  async upload(assignmentId: string, file: File): Promise<Submission> {
    const form = new FormData();
    form.append("assignment_id", assignmentId);
    form.append("file", file);
    const { data } = await api.post<Submission>("/submissions", form, {
      headers: { "Content-Type": "multipart/form-data" },
      timeout: 120_000,
    });
    return data;
  },
  async listForAssignment(assignmentId: string): Promise<Submission[]> {
    const { data } = await api.get<Submission[]>("/submissions", {
      params: { assignment_id: assignmentId },
    });
    return data;
  },
  async listForStudent(studentId: string): Promise<Submission[]> {
    const { data } = await api.get<Submission[]>("/submissions", {
      params: { student_id: studentId },
    });
    return data;
  },
  async listMine(): Promise<Submission[]> {
    const { data } = await api.get<Submission[]>("/submissions");
    return data;
  },
  async get(id: string): Promise<Submission> {
    const { data } = await api.get<Submission>(`/submissions/${id}`);
    return data;
  },
  async analyze(id: string): Promise<Submission> {
    const { data } = await api.post<Submission>(
      `/submissions/${id}/analyze`,
      undefined,
      { timeout: 120_000 },
    );
    return data;
  },
  async remove(id: string): Promise<void> {
    await api.delete(`/submissions/${id}`);
  },
  fileUrl(id: string): string {
    return `${api.defaults.baseURL}/submissions/${id}/file`;
  },
  async downloadBlob(id: string): Promise<Blob> {
    const { data } = await api.get<Blob>(`/submissions/${id}/file`, {
      responseType: "blob",
    });
    return data;
  },
};
