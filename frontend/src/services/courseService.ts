import { api } from "./api";
import type {
  Course,
  CourseCreatePayload,
  CourseDetail,
  CourseUpdatePayload,
  PaginatedResponse,
  PaginationParams,
} from "@/types";

interface ListParams extends PaginationParams {
  instructor_id?: string;
}

export const courseService = {
  async list(params: ListParams = {}): Promise<PaginatedResponse<Course>> {
    const { data } = await api.get<PaginatedResponse<Course>>("/courses", { params });
    return data;
  },
  async get(id: string): Promise<CourseDetail> {
    const { data } = await api.get<CourseDetail>(`/courses/${id}`);
    return data;
  },
  async create(payload: CourseCreatePayload): Promise<Course> {
    const { data } = await api.post<Course>("/courses", payload);
    return data;
  },
  async update(id: string, payload: CourseUpdatePayload): Promise<Course> {
    const { data } = await api.patch<Course>(`/courses/${id}`, payload);
    return data;
  },
  async remove(id: string): Promise<void> {
    await api.delete(`/courses/${id}`);
  },
};
