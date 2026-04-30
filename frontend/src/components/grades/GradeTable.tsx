import {
  Paper,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Typography,
} from "@mui/material";

import type { Assignment, Grade } from "@/types";
import { formatDate, formatPercent } from "@/utils/format";

interface Props {
  grades: Grade[];
  assignments?: Assignment[];
  emptyMessage?: string;
}

export function GradeTable({ grades, assignments, emptyMessage = "No grades yet." }: Props) {
  const lookup = new Map<string, Assignment>();
  assignments?.forEach((a) => lookup.set(a.id, a));

  if (!grades.length) {
    return (
      <Paper className="p-6 text-center" variant="outlined">
        <Typography color="text.secondary">{emptyMessage}</Typography>
      </Paper>
    );
  }

  return (
    <TableContainer component={Paper} variant="outlined">
      <Table size="small" aria-label="Grades">
        <TableHead>
          <TableRow>
            <TableCell>Assignment</TableCell>
            <TableCell align="right">Points</TableCell>
            <TableCell align="right">Max</TableCell>
            <TableCell align="right">Score</TableCell>
            <TableCell align="right">Recorded</TableCell>
            <TableCell>Feedback</TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {grades.map((grade) => {
            const assignment = lookup.get(grade.assignment_id);
            const max = assignment?.max_points ?? 100;
            const pct = max > 0 ? (grade.points / max) * 100 : 0;
            return (
              <TableRow key={grade.id} hover>
                <TableCell>{assignment?.title ?? grade.assignment_id.slice(0, 8)}</TableCell>
                <TableCell align="right">{grade.points}</TableCell>
                <TableCell align="right">{max}</TableCell>
                <TableCell align="right">{formatPercent(pct, 1)}</TableCell>
                <TableCell align="right">{formatDate(grade.created_at)}</TableCell>
                <TableCell>{grade.feedback ?? "—"}</TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </TableContainer>
  );
}
