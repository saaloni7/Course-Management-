import { Box, Button, Typography } from "@mui/material";
import { Component, type ErrorInfo, type ReactNode } from "react";

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  error?: Error;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    // eslint-disable-next-line no-console
    console.error("ErrorBoundary caught", error, info);
  }

  private handleReset = () => {
    this.setState({ hasError: false, error: undefined });
    window.location.assign("/");
  };

  render() {
    if (this.state.hasError) {
      return (
        <Box
          role="alert"
          className="min-h-screen flex flex-col items-center justify-center p-6 text-center"
        >
          <Typography variant="h4" gutterBottom>
            Something went wrong
          </Typography>
          <Typography color="text.secondary" sx={{ mb: 3, maxWidth: 480 }}>
            {this.state.error?.message ?? "An unexpected error occurred. Please try again."}
          </Typography>
          <Button variant="contained" onClick={this.handleReset}>
            Reload application
          </Button>
        </Box>
      );
    }
    return this.props.children;
  }
}
