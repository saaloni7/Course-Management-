import {
  Box,
  Container,
  MenuItem,
  Pagination,
  Paper,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from "@mui/material";
import { useEffect, useState } from "react";

import { LoadingSkeleton } from "@/components/common/LoadingSkeleton";
import { useToast } from "@/hooks/useToast";
import { auditLogService } from "@/services/auditLogService";
import { extractApiError } from "@/services/api";
import type { AuditAction, AuditLog } from "@/types";
import { formatDateTime } from "@/utils/format";

const ACTIONS: (AuditAction | "ALL")[] = [
  "ALL",
  "CREATE",
  "UPDATE",
  "DELETE",
  "LOGIN",
  "LOGOUT",
  "ENROLL",
  "GRADE",
];

const ENTITY_TYPES = ["ALL", "User", "Course", "Enrollment", "Assignment", "Grade"];

const ACTION_BG: Record<AuditAction, string> = {
  CREATE: "#16a34a",
  UPDATE: "#0284c7",
  DELETE: "#dc2626",
  LOGIN: "#64748b",
  LOGOUT: "#94a3b8",
  ENROLL: "#3a64f0",
  GRADE: "#f59e0b",
};

export default function AuditLogsPage() {
  const toast = useToast();
  const [items, setItems] = useState<AuditLog[]>([]);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [actionFilter, setActionFilter] = useState<AuditAction | "ALL">("ALL");
  const [entityFilter, setEntityFilter] = useState<string>("ALL");

  const load = async (newPage = page) => {
    setLoading(true);
    try {
      const data = await auditLogService.list({
        page: newPage,
        size: 25,
        action: actionFilter === "ALL" ? undefined : actionFilter,
        entity_type: entityFilter === "ALL" ? undefined : entityFilter,
      });
      setItems(data.items);
      setPages(data.pages);
      setTotal(data.total);
      setPage(data.page);
    } catch (err) {
      toast.error(extractApiError(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load(1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [actionFilter, entityFilter]);

  return (
    <Container maxWidth="lg" sx={{ py: { xs: 2, md: 4 } }}>
      <Typography variant="h4" sx={{ mb: 1 }}>
        Audit logs
      </Typography>
      <Typography color="text.secondary" sx={{ mb: 3 }}>
        Every state-changing action is recorded — filter by action or entity below.
      </Typography>

      <Stack
        direction={{ xs: "column", sm: "row" }}
        spacing={2}
        alignItems={{ sm: "center" }}
        sx={{ mb: 2 }}
      >
        <TextField
          select
          label="Action"
          value={actionFilter}
          onChange={(e) => setActionFilter(e.target.value as AuditAction | "ALL")}
          sx={{ minWidth: 180 }}
          size="small"
        >
          {ACTIONS.map((a) => (
            <MenuItem key={a} value={a}>
              {a}
            </MenuItem>
          ))}
        </TextField>
        <TextField
          select
          label="Entity"
          value={entityFilter}
          onChange={(e) => setEntityFilter(e.target.value)}
          sx={{ minWidth: 180 }}
          size="small"
        >
          {ENTITY_TYPES.map((t) => (
            <MenuItem key={t} value={t}>
              {t}
            </MenuItem>
          ))}
        </TextField>
        <Box sx={{ flex: 1 }} />
        <Typography variant="body2" color="text.secondary">
          {total.toLocaleString()} total
        </Typography>
      </Stack>

      <Paper variant="outlined">
        {loading ? (
          <Box sx={{ p: 3 }}>
            <LoadingSkeleton rows={6} />
          </Box>
        ) : items.length === 0 ? (
          <Box sx={{ p: 6, textAlign: "center" }}>
            <Typography color="text.secondary">
              No audit log entries match the filters.
            </Typography>
          </Box>
        ) : (
          <TableContainer sx={{ overflowX: "auto" }}>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell sx={{ minWidth: 160 }}>When</TableCell>
                  <TableCell>Action</TableCell>
                  <TableCell>Entity</TableCell>
                  <TableCell>Entity id</TableCell>
                  <TableCell>Actor</TableCell>
                  <TableCell>Metadata</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {items.map((log) => (
                  <TableRow key={log.id} hover>
                    <TableCell>{formatDateTime(log.created_at)}</TableCell>
                    <TableCell>
                      <Box
                        component="span"
                        sx={{
                          display: "inline-block",
                          px: 1,
                          py: 0.25,
                          borderRadius: 1,
                          fontSize: 12,
                          fontWeight: 600,
                          bgcolor: ACTION_BG[log.action],
                          color: "#fff",
                        }}
                      >
                        {log.action}
                      </Box>
                    </TableCell>
                    <TableCell>{log.entity_type}</TableCell>
                    <TableCell>
                      <code style={{ fontSize: 12 }}>
                        {log.entity_id?.slice(0, 8) ?? "—"}
                      </code>
                    </TableCell>
                    <TableCell>
                      <code style={{ fontSize: 12 }}>
                        {log.actor_id?.slice(0, 8) ?? "system"}
                      </code>
                    </TableCell>
                    <TableCell sx={{ maxWidth: 320 }}>
                      <Typography
                        variant="body2"
                        sx={{
                          fontFamily: "monospace",
                          fontSize: 12,
                          whiteSpace: "nowrap",
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                        }}
                        title={
                          log.metadata
                            ? JSON.stringify(log.metadata)
                            : ""
                        }
                      >
                        {log.metadata
                          ? JSON.stringify(log.metadata)
                          : "—"}
                      </Typography>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        )}
      </Paper>

      {pages > 1 && (
        <Stack alignItems="center" sx={{ mt: 3 }}>
          <Pagination
            count={pages}
            page={page}
            onChange={(_, v) => load(v)}
            color="primary"
            shape="rounded"
          />
        </Stack>
      )}
    </Container>
  );
}
