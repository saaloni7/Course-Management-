import { ThemeProvider } from "@mui/material/styles";
import { configureStore, type EnhancedStore } from "@reduxjs/toolkit";
import { render, type RenderOptions } from "@testing-library/react";
import type { ReactElement, ReactNode } from "react";
import { Provider } from "react-redux";
import { MemoryRouter } from "react-router-dom";

import authReducer, { type AuthState } from "@/store/slices/authSlice";
import coursesReducer from "@/store/slices/coursesSlice";
import enrollmentsReducer from "@/store/slices/enrollmentsSlice";
import gradesReducer from "@/store/slices/gradesSlice";
import uiReducer from "@/store/slices/uiSlice";
import { theme } from "@/theme/theme";

interface ProviderOptions extends Omit<RenderOptions, "wrapper"> {
  initialAuth?: Partial<AuthState>;
  route?: string;
}

export function buildTestStore(initialAuth: Partial<AuthState> = {}): EnhancedStore {
  const baseAuth: AuthState = {
    user: null,
    accessToken: null,
    refreshToken: null,
    role: null,
    status: "idle",
    error: null,
    initialized: true,
    ...initialAuth,
  };
  return configureStore({
    reducer: {
      auth: authReducer,
      courses: coursesReducer,
      enrollments: enrollmentsReducer,
      grades: gradesReducer,
      ui: uiReducer,
    },
    preloadedState: { auth: baseAuth },
  });
}

export function renderWithProviders(
  ui: ReactElement,
  { initialAuth, route = "/", ...rest }: ProviderOptions = {},
) {
  const store = buildTestStore(initialAuth);
  function Wrapper({ children }: { children: ReactNode }) {
    return (
      <Provider store={store}>
        <ThemeProvider theme={theme}>
          <MemoryRouter initialEntries={[route]}>{children}</MemoryRouter>
        </ThemeProvider>
      </Provider>
    );
  }
  return { store, ...render(ui, { wrapper: Wrapper, ...rest }) };
}
