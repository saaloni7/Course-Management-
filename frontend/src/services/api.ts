import axios, {
  AxiosError,
  AxiosHeaders,
  type AxiosRequestConfig,
  type InternalAxiosRequestConfig,
} from "axios";

import type { ApiErrorResponse } from "@/types";
import { tokenStorage } from "@/utils/storage";

const BASE_URL = import.meta.env.VITE_API_BASE_URL ?? "http://localhost:8080/api/v1";

export const api = axios.create({
  baseURL: BASE_URL,
  timeout: 30_000,
  headers: { "Content-Type": "application/json" },
});

let refreshPromise: Promise<string | null> | null = null;
type LogoutHandler = () => void;
let onLogout: LogoutHandler = () => tokenStorage.clear();

export function registerLogoutHandler(handler: LogoutHandler): void {
  onLogout = handler;
}

async function refreshAccessToken(): Promise<string | null> {
  const refresh = tokenStorage.getRefresh();
  if (!refresh) return null;
  try {
    const response = await axios.post(
      `${BASE_URL}/auth/refresh`,
      { refresh_token: refresh },
      { headers: { "Content-Type": "application/json" } },
    );
    const newAccess = response.data?.access_token as string | undefined;
    if (!newAccess) return null;
    tokenStorage.set(newAccess, refresh);
    return newAccess;
  } catch {
    return null;
  }
}

api.interceptors.request.use((config: InternalAxiosRequestConfig) => {
  const token = tokenStorage.getAccess();
  if (token) {
    const headers =
      config.headers instanceof AxiosHeaders
        ? config.headers
        : new AxiosHeaders(config.headers);
    headers.set("Authorization", `Bearer ${token}`);
    config.headers = headers;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  async (error: AxiosError<ApiErrorResponse>) => {
    const original = error.config as
      | (InternalAxiosRequestConfig & { _retry?: boolean })
      | undefined;

    if (error.response?.status === 401 && original && !original._retry) {
      const url = original.url ?? "";
      if (url.includes("/auth/login") || url.includes("/auth/refresh") || url.includes("/auth/token")) {
        return Promise.reject(error);
      }

      original._retry = true;
      refreshPromise ??= refreshAccessToken().finally(() => {
        refreshPromise = null;
      });
      const newToken = await refreshPromise;

      if (!newToken) {
        onLogout();
        return Promise.reject(error);
      }

      const headers =
        original.headers instanceof AxiosHeaders
          ? original.headers
          : new AxiosHeaders(original.headers);
      headers.set("Authorization", `Bearer ${newToken}`);
      original.headers = headers;
      return api(original as AxiosRequestConfig);
    }

    return Promise.reject(error);
  },
);

export function extractApiError(error: unknown, fallback = "Request failed"): string {
  if (axios.isAxiosError<ApiErrorResponse>(error)) {
    const message = error.response?.data?.error?.message;
    if (message) return message;
    if (error.code === "ECONNABORTED") return "Request timed out";
    if (error.message) return error.message;
  }
  if (error instanceof Error) return error.message;
  return fallback;
}
