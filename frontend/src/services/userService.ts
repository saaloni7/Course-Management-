import { api } from "./api";
import type {
  PaginatedResponse,
  PaginationParams,
  User,
  UserCreatePayload,
  UserRole,
  UserUpdatePayload,
} from "@/types";

type ListUsersParams = PaginationParams & { role?: UserRole };

export const userService = {
  async list(params: ListUsersParams = {}): Promise<PaginatedResponse<User>> {
    const { data } = await api.get<PaginatedResponse<User>>("/users", { params });
    return data;
  },
  async get(id: string): Promise<User> {
    const { data } = await api.get<User>(`/users/${id}`);
    return data;
  },
  async create(payload: UserCreatePayload): Promise<User> {
    const { data } = await api.post<User>("/users", payload);
    return data;
  },
  async update(id: string, payload: UserUpdatePayload): Promise<User> {
    const { data } = await api.patch<User>(`/users/${id}`, payload);
    return data;
  },
  async remove(id: string): Promise<void> {
    await api.delete(`/users/${id}`);
  },
};
