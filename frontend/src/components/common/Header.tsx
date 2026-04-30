import {
  AppBar,
  Avatar,
  Box,
  Button,
  IconButton,
  Menu,
  MenuItem,
  Toolbar,
  Typography,
} from "@mui/material";
import LogoutIcon from "@mui/icons-material/Logout";
import MenuIcon from "@mui/icons-material/Menu";
import PersonIcon from "@mui/icons-material/Person";
import { useState } from "react";
import { Link as RouterLink, useNavigate } from "react-router-dom";

import { useAuth } from "@/hooks/useAuth";
import { useAppDispatch } from "@/store/hooks";
import { logout } from "@/store/slices/authSlice";
import { toggleSidebar } from "@/store/slices/uiSlice";
import { initials } from "@/utils/format";

import { RoleBadge } from "./RoleBadge";

export function Header() {
  const { user, isAuthenticated } = useAuth();
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const [anchorEl, setAnchorEl] = useState<HTMLElement | null>(null);

  const handleLogout = async () => {
    setAnchorEl(null);
    await dispatch(logout()).unwrap().catch(() => undefined);
    navigate("/login", { replace: true });
  };

  return (
    <AppBar
      position="sticky"
      color="inherit"
      elevation={0}
      sx={{
        borderBottom: "1px solid",
        borderColor: "divider",
        backgroundColor: "background.paper",
      }}
    >
      <Toolbar sx={{ gap: 2 }}>
        {isAuthenticated && (
          <IconButton
            aria-label="Toggle navigation"
            edge="start"
            onClick={() => dispatch(toggleSidebar())}
            sx={{ display: { xs: "inline-flex", lg: "none" } }}
          >
            <MenuIcon />
          </IconButton>
        )}

        <Box
          component={RouterLink}
          to="/"
          sx={{
            display: "flex",
            alignItems: "center",
            gap: 1,
            color: "primary.main",
            fontWeight: 700,
          }}
        >
          <Box
            sx={{
              width: 28,
              height: 28,
              borderRadius: "8px",
              bgcolor: "primary.main",
              color: "primary.contrastText",
              display: "grid",
              placeItems: "center",
              fontSize: 14,
              fontWeight: 700,
            }}
          >
            CM
          </Box>
          <Typography variant="h6" component="span" noWrap>
            Course Management
          </Typography>
        </Box>

        <Box sx={{ flex: 1 }} />

        {isAuthenticated && user ? (
          <>
            <Box sx={{ display: { xs: "none", sm: "flex" }, alignItems: "center", gap: 1 }}>
              <Typography variant="body2" color="text.secondary" noWrap>
                {user.first_name} {user.last_name}
              </Typography>
              <RoleBadge role={user.role} />
            </Box>
            <IconButton
              onClick={(e) => setAnchorEl(e.currentTarget)}
              aria-label="Open user menu"
              sx={{ ml: 1 }}
            >
              <Avatar sx={{ width: 36, height: 36, bgcolor: "primary.main", fontSize: 14 }}>
                {initials(user.first_name, user.last_name)}
              </Avatar>
            </IconButton>
            <Menu
              anchorEl={anchorEl}
              open={Boolean(anchorEl)}
              onClose={() => setAnchorEl(null)}
              anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
              transformOrigin={{ vertical: "top", horizontal: "right" }}
            >
              <MenuItem
                component={RouterLink}
                to="/profile"
                onClick={() => setAnchorEl(null)}
              >
                <PersonIcon fontSize="small" style={{ marginRight: 8 }} />
                Profile
              </MenuItem>
              <MenuItem onClick={handleLogout}>
                <LogoutIcon fontSize="small" style={{ marginRight: 8 }} />
                Logout
              </MenuItem>
            </Menu>
          </>
        ) : (
          <Box sx={{ display: "flex", gap: 1 }}>
            <Button component={RouterLink} to="/login" variant="text">
              Login
            </Button>
            <Button component={RouterLink} to="/register" variant="contained">
              Register
            </Button>
          </Box>
        )}
      </Toolbar>
    </AppBar>
  );
}
