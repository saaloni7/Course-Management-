import { Box, Button, Typography } from "@mui/material";
import { Link as RouterLink } from "react-router-dom";

export default function NotFoundPage() {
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
      <Typography variant="h1" sx={{ fontSize: { xs: 64, md: 96 } }}>
        404
      </Typography>
      <Typography variant="h5">We couldn&apos;t find that page</Typography>
      <Typography color="text.secondary" sx={{ maxWidth: 480 }}>
        The page may have been moved, renamed, or never existed. Use the navigation to find
        what you&apos;re looking for.
      </Typography>
      <Button component={RouterLink} to="/" variant="contained">
        Back to home
      </Button>
    </Box>
  );
}
