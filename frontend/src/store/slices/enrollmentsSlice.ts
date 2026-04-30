import { createAsyncThunk, createSlice } from "@reduxjs/toolkit";

import { enrollmentService } from "@/services/enrollmentService";
import { extractApiError } from "@/services/api";
import type { Enrollment, EnrollmentCreatePayload } from "@/types";

export interface EnrollmentsState {
  items: Enrollment[];
  status: "idle" | "loading" | "succeeded" | "failed";
  error: string | null;
}

const initialState: EnrollmentsState = {
  items: [],
  status: "idle",
  error: null,
};

export const fetchMyEnrollments = createAsyncThunk<
  Enrollment[],
  string | undefined,
  { rejectValue: string }
>("enrollments/mine", async (studentId, { rejectWithValue }) => {
  try {
    return await enrollmentService.list(studentId ? { student_id: studentId } : {});
  } catch (err) {
    return rejectWithValue(extractApiError(err, "Failed to load enrollments"));
  }
});

export const enrollInCourse = createAsyncThunk<
  Enrollment,
  EnrollmentCreatePayload,
  { rejectValue: string }
>("enrollments/enroll", async (payload, { rejectWithValue }) => {
  try {
    return await enrollmentService.enroll(payload);
  } catch (err) {
    return rejectWithValue(extractApiError(err, "Failed to enroll"));
  }
});

export const dropEnrollment = createAsyncThunk<string, string, { rejectValue: string }>(
  "enrollments/drop",
  async (id, { rejectWithValue }) => {
    try {
      await enrollmentService.unenroll(id);
      return id;
    } catch (err) {
      return rejectWithValue(extractApiError(err, "Failed to drop enrollment"));
    }
  },
);

const enrollmentsSlice = createSlice({
  name: "enrollments",
  initialState,
  reducers: {
    clearEnrollments(state) {
      state.items = [];
      state.status = "idle";
      state.error = null;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchMyEnrollments.pending, (state) => {
        state.status = "loading";
        state.error = null;
      })
      .addCase(fetchMyEnrollments.fulfilled, (state, action) => {
        state.status = "succeeded";
        state.items = action.payload;
      })
      .addCase(fetchMyEnrollments.rejected, (state, action) => {
        state.status = "failed";
        state.error = action.payload ?? "Failed to load enrollments";
      })
      .addCase(enrollInCourse.fulfilled, (state, action) => {
        state.items = [action.payload, ...state.items];
      })
      .addCase(dropEnrollment.fulfilled, (state, action) => {
        state.items = state.items.filter((e) => e.id !== action.payload);
      });
  },
});

export const { clearEnrollments } = enrollmentsSlice.actions;
export default enrollmentsSlice.reducer;
