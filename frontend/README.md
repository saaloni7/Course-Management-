# Course Management — Frontend

Production-ready React 18 + TypeScript SPA for the Course Management API. Stack:

- **Vite** for instant dev server + production builds
- **React 18** with **React Router 6**
- **Redux Toolkit** + typed `useAppDispatch` / `useAppSelector` hooks
- **Material UI 6** themed with **Tailwind CSS** for utilities (no preflight conflict)
- **Axios** with JWT injection, auto-refresh on 401, and centralized error extraction
- **React Hook Form + Zod** for typed, accessible forms
- **Recharts** for analytics
- **Vitest + React Testing Library** for component tests

## Quick start

```bash
cd frontend
cp .env.example .env          # set VITE_API_BASE_URL
npm install
npm run dev                   # http://localhost:5173
```

The default `VITE_API_BASE_URL` is `http://localhost:8080/api/v1` to match the Docker
backend. Update it if your API runs elsewhere.

### Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Vite dev server with HMR |
| `npm run build` | Type-check + production build to `dist/` |
| `npm run preview` | Serve the production build on :4173 |
| `npm run typecheck` | `tsc --noEmit` only |
| `npm run test` | Run Vitest suite once |
| `npm run test:watch` | Vitest watch mode |
| `npm run lint` | ESLint over `.ts/.tsx` |

## Project structure

```
frontend/
├── index.html
├── vite.config.ts
├── tailwind.config.js
├── postcss.config.js
├── tsconfig.json
├── src/
│   ├── main.tsx                 # Provider + StrictMode bootstrap
│   ├── App.tsx                  # Theme + Router + auth bootstrap + toasts
│   ├── routes/AppRouter.tsx     # Lazy routes + role-based PrivateRoute
│   ├── theme/theme.ts           # MUI theme (matches Tailwind brand color)
│   ├── styles/globals.css       # Tailwind layers + responsive overrides
│   ├── components/
│   │   ├── common/              # Header, Sidebar, AppLayout, PrivateRoute,
│   │   │                        # ErrorBoundary, ToastViewport, RoleBadge,
│   │   │                        # LoadingSkeleton
│   │   ├── courses/             # CourseCard, EnrollmentForm
│   │   └── grades/              # GradeTable
│   ├── pages/
│   │   ├── HomePage.tsx
│   │   ├── LoginPage.tsx
│   │   ├── RegisterPage.tsx
│   │   ├── CourseListPage.tsx
│   │   ├── CourseDetailPage.tsx
│   │   ├── MyCoursesPage.tsx
│   │   ├── GradePage.tsx
│   │   ├── ProfilePage.tsx
│   │   ├── AdminDashboard.tsx
│   │   ├── AnalyticsPage.tsx
│   │   ├── ForbiddenPage.tsx
│   │   └── NotFoundPage.tsx
│   ├── services/
│   │   ├── api.ts               # Axios + interceptors + refresh queue
│   │   ├── authService.ts
│   │   ├── userService.ts
│   │   ├── courseService.ts
│   │   ├── enrollmentService.ts
│   │   ├── assignmentService.ts
│   │   ├── gradeService.ts
│   │   └── analyticsService.ts
│   ├── store/
│   │   ├── index.ts             # configureStore
│   │   ├── hooks.ts             # typed hooks
│   │   └── slices/
│   │       ├── authSlice.ts     # user, token, role + login/refresh thunks
│   │       ├── coursesSlice.ts  # list, selected, filters
│   │       ├── enrollmentsSlice.ts
│   │       ├── gradesSlice.ts   # cumulative + per-course GPA
│   │       └── uiSlice.ts       # loading, sidebar, toasts
│   ├── hooks/
│   │   ├── useAuth.ts           # role helpers (isAdmin, isInstructor, ...)
│   │   ├── useToast.ts
│   │   └── useDebounce.ts
│   ├── types/                   # auth, user, course, enrollment, grade,
│   │                            # assignment, analytics, api
│   ├── utils/                   # storage, format, jwt
│   ├── test-utils/              # renderWithProviders
│   └── __tests__/               # LoginPage, Sidebar, PrivateRoute
└── .env.example
```

## Authentication flow

1. `LoginPage` dispatches `login` thunk → calls `authService.login` → stores tokens in
   `localStorage` (via `tokenStorage`) → fetches profile via `fetchCurrentUser`.
2. On every request, the axios request interceptor injects `Authorization: Bearer <token>`.
3. On a `401` response, the response interceptor:
   - Calls `/auth/refresh` with the stored refresh token (single-flight).
   - If successful, retries the original request transparently.
   - If not, calls the registered logout handler (clears state + warns the user).
4. App-wide bootstrap (`AuthBootstrap` in `App.tsx`) restores the session on cold start
   from the persisted token.

## Role-based access

| Path | Roles allowed |
| --- | --- |
| `/`, `/login`, `/register` | Public |
| `/courses`, `/courses/:id`, `/profile` | Any authenticated user |
| `/my-courses` | STUDENT, INSTRUCTOR |
| `/grades` | STUDENT |
| `/analytics` | INSTRUCTOR, ADMIN |
| `/admin` | ADMIN |

`PrivateRoute` reads from the `auth` slice. Unauthenticated visits redirect to `/login`
preserving the original path; insufficient role redirects to `/forbidden`.

The `Sidebar` filters its nav links by the same role rules, and the `Header` user menu
exposes profile + logout once authenticated.

## Forms & validation

All forms are React Hook Form + Zod (`@hookform/resolvers/zod`):

- `LoginPage` – email format + password length.
- `RegisterPage` – first/last name, email, password ≥ 8, confirm match, role enum.
- `EnrollmentForm` – uuid course_id; optional uuid student_id (admin/instructor flow).
- `AdminDashboard` user-create – full payload validation.
- `ProfilePage` – password change with confirmation.

## Responsive design

- Tailwind breakpoints: `sm` 640, `md` 768, `lg` 1024, `xl` 1280.
- Mobile-first: stacks first, expands at `sm`/`lg`.
- Sidebar is permanent on `lg+`, temporary drawer on smaller screens (toggled from the
  hamburger in the header).
- Inputs full-width on mobile (overridden via `globals.css`).
- Buttons + icon buttons enforce a 44×44 touch target through the MUI theme + Tailwind
  utility classes.

## Testing

```bash
npm run test
```

- `LoginPage.test.tsx` — renders, validates, submits credentials and verifies the auth
  state transition (with mocked `authService`).
- `Sidebar.test.tsx` — verifies role-based link visibility (admin link hidden for students).
- `PrivateRoute.test.tsx` — verifies redirects for unauthenticated, forbidden, and admin
  scenarios.

The `renderWithProviders` helper wraps tests in Redux + Theme + MemoryRouter and accepts
an `initialAuth` override.

## Environment variables

| Var | Purpose | Default |
| --- | --- | --- |
| `VITE_API_BASE_URL` | API root (no trailing slash) | `http://localhost:8080/api/v1` |
| `VITE_APP_NAME` | Brand name in head/header | `Course Management` |

## Production build

```bash
npm run build
# Output: dist/
npm run preview
```

The app is fully static — host on Netlify, Vercel, S3+CloudFront, or behind nginx.
Make sure your hosting layer rewrites unknown paths to `/index.html` so the SPA router
can take over.

## License

MIT
