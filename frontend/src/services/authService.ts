import { api } from "./api";
import type {
  AccessTokenResponse,
  LoginPayload,
  RegisterPayload,
  TokenPair,
  User,
} from "@/types";

export const authService = {
  async login(payload: LoginPayload): Promise<TokenPair> {
    const { data } = await api.post<TokenPair>("/auth/login", payload);
    return data;
  },
  async register(payload: RegisterPayload): Promise<User> {
    const { data } = await api.post<User>("/auth/register", payload);
    return data;
  },
  async refresh(refreshToken: string): Promise<AccessTokenResponse> {
    const { data } = await api.post<AccessTokenResponse>("/auth/refresh", {
      refresh_token: refreshToken,
    });
    return data;
  },
  async logout(): Promise<void> {
    await api.post("/auth/logout");
  },
  async me(): Promise<User> {
    const { data } = await api.get<User>("/auth/me");
    return data;
  },
};
