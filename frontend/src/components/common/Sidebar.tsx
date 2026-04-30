import {
  Box,
  Drawer,
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Toolbar,
  Typography,
  useMediaQuery,
  useTheme,
} from "@mui/material";
import CoPresentIcon from "@mui/icons-material/CoPresent";
import FactCheckIcon from "@mui/icons-material/FactCheck";
import GradeIcon from "@mui/icons-material/Grade";
import HomeIcon from "@mui/icons-material/Home";
import LayersIcon from "@mui/icons-material/Layers";
import MenuBookIcon from "@mui/icons-material/MenuBook";
import PersonIcon from "@mui/icons-material/Person";
import SchoolIcon from "@mui/icons-material/School";
import SupervisorAccountIcon from "@mui/icons-material/SupervisorAccount";
import { Link as RouterLink, useLocation } from "react-router-dom";

import { useAuth } from "@/hooks/useAuth";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { setSidebarOpen } from "@/store/slices/uiSlice";
import type { UserRole } from "@/types";

const SIDEBAR_WIDTH = 248;

interface NavItem {
  label: string;
  to: string;
  icon: JSX.Element;
  roles?: UserRole[];
}

const NAV_ITEMS: NavItem[] = [
  { label: "Home", to: "/", icon: <HomeIcon /> },
  { label: "Courses", to: "/courses", icon: <MenuBookIcon /> },
  {
    label: "My Courses",
    to: "/my-courses",
    icon: <SchoolIcon />,
    roles: ["STUDENT"],
  },
  { label: "Grades", to: "/grades", icon: <GradeIcon />, roles: ["STUDENT"] },
  {
    label: "Instructor",
    to: "/instructor",
    icon: <CoPresentIcon />,
    roles: ["INSTRUCTOR"],
  },
  {
    label: "Admin",
    to: "/admin",
    icon: <SupervisorAccountIcon />,
    roles: ["ADMIN"],
  },
  {
    label: "Audit logs",
    to: "/admin/audit-logs",
    icon: <FactCheckIcon />,
    roles: ["ADMIN"],
  },
  { label: "Profile", to: "/profile", icon: <PersonIcon /> },
];

export function Sidebar() {
  const { hasRole, isAuthenticated } = useAuth();
  const location = useLocation();
  const dispatch = useAppDispatch();
  const open = useAppSelector((s) => s.ui.sidebarOpen);
  const theme = useTheme();
  const isDesktop = useMediaQuery(theme.breakpoints.up("lg"));

  if (!isAuthenticated) return null;

  const visible = NAV_ITEMS.filter((item) => !item.roles || hasRole(...item.roles));

  const drawer = (
    <Box sx={{ width: SIDEBAR_WIDTH }} role="navigation" aria-label="Primary">
      <Toolbar />
      <Box sx={{ px: 2, pb: 1, pt: 2 }}>
        <Typography
          variant="overline"
          color="text.secondary"
          sx={{ letterSpacing: 1.2 }}
        >
          Workspace
        </Typography>
      </Box>
      <List>
        {visible.map((item) => {
          const active =
            location.pathname === item.to ||
            (item.to !== "/" && location.pathname.startsWith(item.to));
          return (
            <ListItemButton
              key={item.to}
              component={RouterLink}
              to={item.to}
              selected={active}
              onClick={() => !isDesktop && dispatch(setSidebarOpen(false))}
              sx={{
                mx: 1,
                my: 0.5,
                borderRadius: 2,
                minHeight: 44,
                "&.Mui-selected": {
                  bgcolor: "primary.main",
                  color: "primary.contrastText",
                  "& .MuiListItemIcon-root": { color: "inherit" },
                  "&:hover": { bgcolor: "primary.dark" },
                },
              }}
            >
              <ListItemIcon sx={{ minWidth: 36, color: "inherit" }}>
                {item.icon}
              </ListItemIcon>
              <ListItemText primary={item.label} />
            </ListItemButton>
          );
        })}
      </List>

      <Box sx={{ px: 2, pt: 2, pb: 1 }}>
        <Typography variant="overline" color="text.secondary" sx={{ letterSpacing: 1.2 }}>
          Quick links
        </Typography>
        <Box sx={{ display: "flex", alignItems: "center", gap: 1, color: "text.secondary", mt: 1 }}>
          <LayersIcon fontSize="small" />
          <Typography variant="body2">v1.0.0 · API ready</Typography>
        </Box>
      </Box>
    </Box>
  );

  if (isDesktop) {
    return (
      <Drawer
        variant="permanent"
        open
        sx={{
          width: SIDEBAR_WIDTH,
          flexShrink: 0,
          "& .MuiDrawer-paper": {
            width: SIDEBAR_WIDTH,
            boxSizing: "border-box",
            borderRight: "1px solid",
            borderColor: "divider",
          },
        }}
      >
        {drawer}
      </Drawer>
    );
  }

  return (
    <Drawer
      variant="temporary"
      anchor="left"
      open={open}
      onClose={() => dispatch(setSidebarOpen(false))}
      ModalProps={{ keepMounted: true }}
      sx={{
        "& .MuiDrawer-paper": { width: SIDEBAR_WIDTH },
      }}
    >
      {drawer}
    </Drawer>
  );
}
