import { CssBaseline, ThemeProvider } from "@mui/material";
import { useEffect } from "react";
import { BrowserRouter } from "react-router-dom";

import { ErrorBoundary } from "@/components/common/ErrorBoundary";
import { ToastViewport } from "@/components/common/ToastViewport";
import { useToast } from "@/hooks/useToast";
import { AppRouter } from "@/routes/AppRouter";
import { registerLogoutHandler } from "@/services/api";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import {
  fetchCurrentUser,
  forceLogout,
  markInitialized,
} from "@/store/slices/authSlice";
import { theme } from "@/theme/theme";

function AuthBootstrap() {
  const dispatch = useAppDispatch();
  const accessToken = useAppSelector((s) => s.auth.accessToken);
  const initialized = useAppSelector((s) => s.auth.initialized);
  const toast = useToast();

  useEffect(() => {
    registerLogoutHandler(() => {
      dispatch(forceLogout());
      toast.warning("Your session expired. Please sign in again.");
    });
  }, [dispatch, toast]);

  useEffect(() => {
    if (initialized) return;
    if (accessToken) {
      dispatch(fetchCurrentUser());
    } else {
      dispatch(markInitialized());
    }
  }, [accessToken, initialized, dispatch]);

  return null;
}

export default function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider theme={theme}>
        <CssBaseline />
        <BrowserRouter>
          <AuthBootstrap />
          <AppRouter />
          <ToastViewport />
        </BrowserRouter>
      </ThemeProvider>
    </ErrorBoundary>
  );
}
