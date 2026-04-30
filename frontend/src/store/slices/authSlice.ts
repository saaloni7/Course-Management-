import { createAsyncThunk, createSlice, type PayloadAction } from "@reduxjs/toolkit";

import { authService } from "@/services/authService";
import { extractApiError } from "@/services/api";
import type {
  LoginPayload,
  RegisterPayload,
  TokenPair,
  User,
  UserRole,
} from "@/types";
import { tokenStorage } from "@/utils/storage";

export interface AuthState {
  user: User | null;
  accessToken: string | null;
  refreshToken: string | null;
  role: UserRole | null;
  status: "idle" | "loading" | "succeeded" | "failed";
  error: string | null;
  initialized: boolean;
}

const initialState: AuthState = {
  user: null,
  accessToken: tokenStorage.getAccess(),
  refreshToken: tokenStorage.getRefresh(),
  role: null,
  status: "idle",
  error: null,
  initialized: false,
};

export const login = createAsyncThunk<TokenPair, LoginPayload, { rejectValue: string }>(
  "auth/login",
  async (payload, { rejectWithValue, dispatch }) => {
    try {
      const tokens = await authService.login(payload);
      tokenStorage.set(tokens.access_token, tokens.refresh_token);
      await dispatch(fetchCurrentUser()).unwrap();
      return tokens;
    } catch (err) {
      return rejectWithValue(extractApiError(err, "Login failed"));
    }
  },
);

export const registerUser = createAsyncThunk<
  User,
  RegisterPayload,
  { rejectValue: string }
>("auth/register", async (payload, { rejectWithValue }) => {
  try {
    return await authService.register(payload);
  } catch (err) {
    return rejectWithValue(extractApiError(err, "Registration failed"));
  }
});

export const fetchCurrentUser = createAsyncThunk<User, void, { rejectValue: string }>(
  "auth/me",
  async (_, { rejectWithValue }) => {
    try {
      return await authService.me();
    } catch (err) {
      return rejectWithValue(extractApiError(err, "Failed to load profile"));
    }
  },
);

export const logout = createAsyncThunk("auth/logout", async () => {
  try {
    await authService.logout();
  } catch {
    /* ignore — clear locally either way */
  }
  tokenStorage.clear();
});

const authSlice = createSlice({
  name: "auth",
  initialState,
  reducers: {
    clearAuthError(state) {
      state.error = null;
    },
    setTokens(
      state,
      action: PayloadAction<{ access: string; refresh?: string | null }>,
    ) {
      state.accessToken = action.payload.access;
      if (action.payload.refresh !== undefined) {
        state.refreshToken = action.payload.refresh;
      }
      tokenStorage.set(action.payload.access, action.payload.refresh ?? undefined);
    },
    forceLogout(state) {
      state.user = null;
      state.role = null;
      state.accessToken = null;
      state.refreshToken = null;
      tokenStorage.clear();
    },
    markInitialized(state) {
      state.initialized = true;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(login.pending, (state) => {
        state.status = "loading";
        state.error = null;
      })
      .addCase(login.fulfilled, (state, action) => {
        state.status = "succeeded";
        state.accessToken = action.payload.access_token;
        state.refreshToken = action.payload.refresh_token;
      })
      .addCase(login.rejected, (state, action) => {
        state.status = "failed";
        state.error = action.payload ?? "Login failed";
      })
      .addCase(registerUser.pending, (state) => {
        state.status = "loading";
        state.error = null;
      })
      .addCase(registerUser.fulfilled, (state) => {
        state.status = "succeeded";
      })
      .addCase(registerUser.rejected, (state, action) => {
        state.status = "failed";
        state.error = action.payload ?? "Registration failed";
      })
      .addCase(fetchCurrentUser.fulfilled, (state, action) => {
        state.user = action.payload;
        state.role = action.payload.role;
        state.initialized = true;
      })
      .addCase(fetchCurrentUser.rejected, (state) => {
        state.user = null;
        state.role = null;
        state.accessToken = null;
        state.refreshToken = null;
        state.initialized = true;
        tokenStorage.clear();
      })
      .addCase(logout.fulfilled, (state) => {
        state.user = null;
        state.role = null;
        state.accessToken = null;
        state.refreshToken = null;
        state.status = "idle";
      });
  },
});

export const { clearAuthError, setTokens, forceLogout, markInitialized } =
  authSlice.actions;
export default authSlice.reducer;
