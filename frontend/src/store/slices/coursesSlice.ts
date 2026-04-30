import { createAsyncThunk, createSlice, type PayloadAction } from "@reduxjs/toolkit";

import { courseService } from "@/services/courseService";
import { extractApiError } from "@/services/api";
import type {
  Course,
  CourseCreatePayload,
  CourseDetail,
  CourseFilters,
  CourseUpdatePayload,
  PaginatedResponse,
} from "@/types";

export interface CoursesState {
  items: Course[];
  selected: CourseDetail | null;
  total: number;
  page: number;
  size: number;
  pages: number;
  filters: CourseFilters;
  status: "idle" | "loading" | "succeeded" | "failed";
  error: string | null;
}

const initialState: CoursesState = {
  items: [],
  selected: null,
  total: 0,
  page: 1,
  size: 12,
  pages: 0,
  filters: { search: "", status: "ALL" },
  status: "idle",
  error: null,
};

export const fetchCourses = createAsyncThunk<
  PaginatedResponse<Course>,
  { page?: number; size?: number; instructorId?: string } | undefined,
  { rejectValue: string }
>("courses/list", async (args, { rejectWithValue }) => {
  try {
    return await courseService.list({
      page: args?.page,
      size: args?.size,
      instructor_id: args?.instructorId,
    });
  } catch (err) {
    return rejectWithValue(extractApiError(err, "Failed to load courses"));
  }
});

export const fetchCourseById = createAsyncThunk<CourseDetail, string, { rejectValue: string }>(
  "courses/get",
  async (id, { rejectWithValue }) => {
    try {
      return await courseService.get(id);
    } catch (err) {
      return rejectWithValue(extractApiError(err, "Failed to load course"));
    }
  },
);

export const createCourse = createAsyncThunk<
  Course,
  CourseCreatePayload,
  { rejectValue: string }
>("courses/create", async (payload, { rejectWithValue }) => {
  try {
    return await courseService.create(payload);
  } catch (err) {
    return rejectWithValue(extractApiError(err, "Failed to create course"));
  }
});

export const updateCourse = createAsyncThunk<
  Course,
  { id: string; payload: CourseUpdatePayload },
  { rejectValue: string }
>("courses/update", async ({ id, payload }, { rejectWithValue }) => {
  try {
    return await courseService.update(id, payload);
  } catch (err) {
    return rejectWithValue(extractApiError(err, "Failed to update course"));
  }
});

export const deleteCourse = createAsyncThunk<string, string, { rejectValue: string }>(
  "courses/delete",
  async (id, { rejectWithValue }) => {
    try {
      await courseService.remove(id);
      return id;
    } catch (err) {
      return rejectWithValue(extractApiError(err, "Failed to delete course"));
    }
  },
);

const coursesSlice = createSlice({
  name: "courses",
  initialState,
  reducers: {
    setFilters(state, action: PayloadAction<Partial<CourseFilters>>) {
      state.filters = { ...state.filters, ...action.payload };
    },
    clearSelected(state) {
      state.selected = null;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchCourses.pending, (state) => {
        state.status = "loading";
        state.error = null;
      })
      .addCase(fetchCourses.fulfilled, (state, action) => {
        state.status = "succeeded";
        state.items = action.payload.items;
        state.total = action.payload.total;
        state.page = action.payload.page;
        state.size = action.payload.size;
        state.pages = action.payload.pages;
      })
      .addCase(fetchCourses.rejected, (state, action) => {
        state.status = "failed";
        state.error = action.payload ?? "Failed to load courses";
      })
      .addCase(fetchCourseById.fulfilled, (state, action) => {
        state.selected = action.payload;
      })
      .addCase(deleteCourse.fulfilled, (state, action) => {
        state.items = state.items.filter((c) => c.id !== action.payload);
      })
      .addCase(updateCourse.fulfilled, (state, action) => {
        state.items = state.items.map((c) =>
          c.id === action.payload.id ? action.payload : c,
        );
        if (state.selected?.id === action.payload.id) {
          state.selected = { ...state.selected, ...action.payload };
        }
      });
  },
});

export const { setFilters, clearSelected } = coursesSlice.actions;
export default coursesSlice.reducer;
