import { Alert, Snackbar, Stack } from "@mui/material";

import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { dismissToast } from "@/store/slices/uiSlice";

export function ToastViewport() {
  const toasts = useAppSelector((s) => s.ui.toasts);
  const dispatch = useAppDispatch();

  return (
    <Stack
      sx={{
        position: "fixed",
        right: { xs: 12, sm: 24 },
        bottom: { xs: 12, sm: 24 },
        zIndex: (t) => t.zIndex.snackbar,
        gap: 1,
      }}
    >
      {toasts.map((toast) => (
        <Snackbar
          key={toast.id}
          open
          autoHideDuration={5000}
          onClose={() => dispatch(dismissToast(toast.id))}
          anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
        >
          <Alert
            severity={toast.severity}
            variant="filled"
            onClose={() => dispatch(dismissToast(toast.id))}
            sx={{ width: { xs: "calc(100vw - 24px)", sm: 360 } }}
          >
            {toast.message}
          </Alert>
        </Snackbar>
      ))}
    </Stack>
  );
}
