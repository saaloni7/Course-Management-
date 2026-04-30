import { createSlice, nanoid, type PayloadAction } from "@reduxjs/toolkit";

export type ToastSeverity = "success" | "info" | "warning" | "error";

export interface Toast {
  id: string;
  message: string;
  severity: ToastSeverity;
}

export interface UiState {
  loading: boolean;
  toasts: Toast[];
  sidebarOpen: boolean;
  globalError: string | null;
}

const initialState: UiState = {
  loading: false,
  toasts: [],
  sidebarOpen: false,
  globalError: null,
};

const uiSlice = createSlice({
  name: "ui",
  initialState,
  reducers: {
    setLoading(state, action: PayloadAction<boolean>) {
      state.loading = action.payload;
    },
    setSidebarOpen(state, action: PayloadAction<boolean>) {
      state.sidebarOpen = action.payload;
    },
    toggleSidebar(state) {
      state.sidebarOpen = !state.sidebarOpen;
    },
    pushToast: {
      reducer(state, action: PayloadAction<Toast>) {
        state.toasts.push(action.payload);
      },
      prepare(input: { message: string; severity?: ToastSeverity }) {
        return {
          payload: {
            id: nanoid(),
            message: input.message,
            severity: input.severity ?? "info",
          },
        };
      },
    },
    dismissToast(state, action: PayloadAction<string>) {
      state.toasts = state.toasts.filter((t) => t.id !== action.payload);
    },
    setGlobalError(state, action: PayloadAction<string | null>) {
      state.globalError = action.payload;
    },
  },
});

export const {
  setLoading,
  setSidebarOpen,
  toggleSidebar,
  pushToast,
  dismissToast,
  setGlobalError,
} = uiSlice.actions;
export default uiSlice.reducer;
