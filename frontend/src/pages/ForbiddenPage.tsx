import { Box, Button, Typography } from "@mui/material";
import { Link as RouterLink } from "react-router-dom";

export default function ForbiddenPage() {
  return (
    <Box
      sx={{
        minHeight: "60vh",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        textAlign: "center",
        gap: 2,
        px: 2,
      }}
    >
      <Typography variant="h2">403</Typography>
      <Typography variant="h5">You don&apos;t have access to this page</Typography>
      <Typography color="text.secondary" sx={{ maxWidth: 480 }}>
        Your account role doesn&apos;t allow you to view this resource. If you think this is
        a mistake, contact your administrator.
      </Typography>
      <Button component={RouterLink} to="/" variant="contained">
        Back to home
      </Button>
    </Box>
  );
}
