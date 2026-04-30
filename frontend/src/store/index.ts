import { configureStore } from "@reduxjs/toolkit";

import authReducer from "./slices/authSlice";
import coursesReducer from "./slices/coursesSlice";
import enrollmentsReducer from "./slices/enrollmentsSlice";
import gradesReducer from "./slices/gradesSlice";
import uiReducer from "./slices/uiSlice";

export const store = configureStore({
  reducer: {
    auth: authReducer,
    courses: coursesReducer,
    enrollments: enrollmentsReducer,
    grades: gradesReducer,
    ui: uiReducer,
  },
  middleware: (getDefault) => getDefault({ thunk: true, serializableCheck: false }),
});

export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;
