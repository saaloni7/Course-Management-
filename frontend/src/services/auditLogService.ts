import { api } from "./api";
import type {
  AuditAction,
  AuditLog,
  PaginatedResponse,
  PaginationParams,
} from "@/types";

interface ListParams extends PaginationParams {
  actor_id?: string;
  action?: AuditAction;
  entity_type?: string;
}

export const auditLogService = {
  async list(params: ListParams = {}): Promise<PaginatedResponse<AuditLog>> {
    const { data } = await api.get<PaginatedResponse<AuditLog>>("/audit-logs", {
      params,
    });
    return data;
  },
};
