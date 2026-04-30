import { useCallback } from "react";

import { pushToast, type ToastSeverity } from "@/store/slices/uiSlice";
import { useAppDispatch } from "@/store/hooks";

export function useToast() {
  const dispatch = useAppDispatch();

  const notify = useCallback(
    (message: string, severity: ToastSeverity = "info") => {
      dispatch(pushToast({ message, severity }));
    },
    [dispatch],
  );

  return {
    notify,
    success: (message: string) => notify(message, "success"),
    info: (message: string) => notify(message, "info"),
    warning: (message: string) => notify(message, "warning"),
    error: (message: string) => notify(message, "error"),
  };
}
