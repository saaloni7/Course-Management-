import { createAsyncThunk, createSlice } from "@reduxjs/toolkit";

import { gradeService } from "@/services/gradeService";
import { extractApiError } from "@/services/api";
import type { GpaSummary, Grade } from "@/types";

export interface GradesState {
  cumulativeGpa: GpaSummary | null;
  perCourseGpa: Record<string, GpaSummary>;
  enrollmentGrades: Record<string, Grade[]>;
  status: "idle" | "loading" | "succeeded" | "failed";
  error: string | null;
}

const initialState: GradesState = {
  cumulativeGpa: null,
  perCourseGpa: {},
  enrollmentGrades: {},
  status: "idle",
  error: null,
};

export const fetchCumulativeGpa = createAsyncThunk<
  GpaSummary,
  string,
  { rejectValue: string }
>("grades/cumulative", async (studentId, { rejectWithValue }) => {
  try {
    return await gradeService.gpaForStudent(studentId);
  } catch (err) {
    return rejectWithValue(extractApiError(err, "Failed to load GPA"));
  }
});

export const fetchCourseGpa = createAsyncThunk<
  { courseId: string; summary: GpaSummary },
  { studentId: string; courseId: string },
  { rejectValue: string }
>("grades/course", async ({ studentId, courseId }, { rejectWithValue }) => {
  try {
    const summary = await gradeService.gpaForStudentInCourse(studentId, courseId);
    return { courseId, summary };
  } catch (err) {
    return rejectWithValue(extractApiError(err, "Failed to load course GPA"));
  }
});

export const fetchEnrollmentGrades = createAsyncThunk<
  { enrollmentId: string; grades: Grade[] },
  string,
  { rejectValue: string }
>("grades/enrollment", async (enrollmentId, { rejectWithValue }) => {
  try {
    const grades = await gradeService.listForEnrollment(enrollmentId);
    return { enrollmentId, grades };
  } catch (err) {
    return rejectWithValue(extractApiError(err, "Failed to load grades"));
  }
});

const gradesSlice = createSlice({
  name: "grades",
  initialState,
  reducers: {
    clearGrades(state) {
      state.cumulativeGpa = null;
      state.perCourseGpa = {};
      state.enrollmentGrades = {};
      state.status = "idle";
      state.error = null;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchCumulativeGpa.pending, (state) => {
        state.status = "loading";
        state.error = null;
      })
      .addCase(fetchCumulativeGpa.fulfilled, (state, action) => {
        state.status = "succeeded";
        state.cumulativeGpa = action.payload;
      })
      .addCase(fetchCumulativeGpa.rejected, (state, action) => {
        state.status = "failed";
        state.error = action.payload ?? "Failed to load GPA";
      })
      .addCase(fetchCourseGpa.fulfilled, (state, action) => {
        state.perCourseGpa[action.payload.courseId] = action.payload.summary;
      })
      .addCase(fetchEnrollmentGrades.fulfilled, (state, action) => {
        state.enrollmentGrades[action.payload.enrollmentId] = action.payload.grades;
      });
  },
});

export const { clearGrades } = gradesSlice.actions;
export default gradesSlice.reducer;
