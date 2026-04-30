# Course Management API — Django Backend

A production-ready Course Management API built with **Django 4.2 + DRF**, **PostgreSQL**, **JWT (SimpleJWT with token blacklisting)**, and clean architecture (Routes → Services → Models). This sits alongside the FastAPI version in the parent repo — pick whichever stack you prefer.

## Project structure

```
django_backend/
├── manage.py
├── requirements.txt
├── Dockerfile
├── docker-compose.yml
├── entrypoint.sh
├── .env.example
├── course_management/
│   ├── settings.py            # Postgres, JWT, CORS, drf-spectacular, custom error handler
│   ├── urls.py                # /api/v1/* + /docs (Swagger) + /redoc + /admin
│   ├── wsgi.py / asgi.py
└── apps/
    ├── common/                # exceptions, permissions, pagination, request-id middleware
    ├── users/                 # custom User (UUID PK, email login, role), JWT views
    │   └── management/commands/bootstrap_admin.py
    ├── courses/               # Course model + ViewSet + service
    ├── enrollments/           # Enrollment with unique_together(student, course)
    ├── assignments/           # Assignment CRUD per course
    ├── submissions/           # File upload, list, grade endpoints
    ├── grades/                # Grade model + GPA calculation + per-student report
    └── audit/                 # AuditLog (read-only API for admins)
```

## Quick start (Docker)

```bash
cd django_backend
cp .env.example .env
docker compose up --build
```

The stack starts:

| Service | URL |
| --- | --- |
| API | http://localhost:8090 |
| Swagger UI | http://localhost:8090/docs/ |
| ReDoc | http://localhost:8090/redoc/ |
| Django admin | http://localhost:8090/admin |
| Postgres | localhost:5434 |
| Redis | localhost:6381 |

The entrypoint runs `makemigrations`, `migrate`, `bootstrap_admin`, and `collectstatic` on every boot. Default admin credentials come from `.env`:

```
INITIAL_ADMIN_EMAIL=admin@coursemgmt.io
INITIAL_ADMIN_PASSWORD=ChangeMe123!
```

## Local development (no Docker)

```bash
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env             # set POSTGRES_HOST=localhost
python manage.py makemigrations users courses enrollments assignments submissions grades audit
python manage.py migrate
python manage.py bootstrap_admin
python manage.py runserver 0.0.0.0:8000
```

## Authentication

JWT via `djangorestframework-simplejwt` with refresh-token blacklisting.

| Endpoint | Method | Body |
| --- | --- | --- |
| `/api/v1/auth/register` | POST | `email, password, first_name, last_name, role` (ADMIN role downgraded to STUDENT) |
| `/api/v1/auth/login`    | POST | `email, password` → `{access, refresh, user}` |
| `/api/v1/auth/refresh`  | POST | `refresh` → `{access[, refresh]}` (rotated + blacklisted) |
| `/api/v1/auth/logout`   | POST | `refresh` (blacklists it) |
| `/api/v1/auth/me`       | GET  | current user profile |

Access lifetime: 15 minutes. Refresh lifetime: 7 days. Configurable via `JWT_ACCESS_LIFETIME_MIN` / `JWT_REFRESH_LIFETIME_DAYS`.

## Roles & permissions ([apps/common/permissions.py](apps/common/permissions.py))

- `IsAdmin` — only `ADMIN` users.
- `IsInstructor` — `ADMIN` or `INSTRUCTOR`.
- `IsStudent` — any authenticated user.
- `IsOwnerOrAdmin` — object-level, owner of resource or admin.
- `ReadOnlyOrInstructor` — read open to authenticated; writes require instructor/admin.

## Endpoints

### Users  (`/api/v1/users/`)
- `GET / POST /` (admin only)
- `GET / PATCH / DELETE /{id}` (admin only)
- `GET /me` (any authenticated user)

### Courses (`/api/v1/courses/`)
- `GET /` (any authenticated; supports `?instructor_id=…&search=…&status=…`)
- `POST /` (instructor or admin)
- `GET /{id}` returns course with `enrolled_count`, `available_seats`
- `PATCH / DELETE /{id}` (course owner or admin)

### Enrollments (`/api/v1/enrollments/`)
- `POST /` — body `{course, student?}` → 409 on duplicate, 409 on full capacity
- `GET /` — students see only their own; supports `?course_id=&student_id=`
- `PATCH /{id}` — change `status`
- `DELETE /{id}` — withdraw

### Assignments (`/api/v1/assignments/`)
- `GET /` (filter by `?course_id=`), `GET /{id}`
- `POST / PATCH / DELETE /{id}` — instructor of the course or admin

### Submissions (`/api/v1/submissions/`)
- `POST /assignments/{assignment_id}/submit` — `multipart/form-data` with `file` field. Student must be enrolled. Sets `is_late` automatically against `due_date`. Unique per `(assignment, student)`.
- `GET /assignments/{assignment_id}` — instructor/admin only — returns ALL submissions, each with `student_name`, `submission_date`, `is_late`, `file_download_link`.
- `PUT /assignments/{assignment_id}/submissions/{submission_id}/grade` — `{points_earned, feedback?}`. Validates `0 ≤ points_earned ≤ max_points` (raises `InvalidGradeError` 400). Also creates/updates the underlying `Grade` record.

### Grades (`/api/v1/grades/`)
- `POST /` — body `{enrollment, assignment, points_earned, feedback?}` (instructor/admin)
- `GET /` — students see only their own
- `PATCH / DELETE /{id}` (instructor/admin)
- `GET /students/{student_id}` — full report grouped by course, **GPA at top**:
  ```
  {
    "student_id": "...",
    "gpa_percentage": 86.4,
    "letter_grade": "B",
    "total_weighted_score": ...,
    "total_weight": ...,
    "courses": [
      { "course_id": "...", "course_code": "CS101", "credits": 3,
        "weighted_score": ..., "total_weight": ..., "course_percentage": 92.0,
        "letter_grade": "A-", "grades": [...] }
    ]
  }
  ```
  Formula: `GPA % = Σ(points_earned/max_points * weight) / Σweight × 100`.

### Audit logs (`/api/v1/audit-logs/`) — admin only
- `GET /` — filter by `?action=&entity_type=&actor=` (paginated).

## Custom exceptions ([apps/common/exceptions.py](apps/common/exceptions.py))

| Exception | HTTP | Code |
| --- | --- | --- |
| `ResourceNotFoundError` | 404 | `resource_not_found` |
| `DuplicateEnrollmentError` | 409 | `duplicate_enrollment` |
| `CapacityExceededError` | 409 | `capacity_exceeded` |
| `DuplicateResourceError` | 409 | `duplicate_resource` |
| `InvalidGradeError` | 400 | `invalid_grade` |
| `UnauthorizedError` | 403 | `unauthorized` |
| `ValidationFailedError` | 422 | `validation_failed` |

All errors use a uniform envelope:

```json
{ "error": { "code": "duplicate_enrollment", "message": "...", "details": {} } }
```

## Services layer ([apps/*/services.py](apps/users/services.py))

Business logic lives in `services.py` per app, not in views:

- **UserService** — `register`, `authenticate`, `get`, `list_users`, `delete`
- **CourseService** — `create`, `get`, `get_by_instructor`, `update`, `delete`, `check_capacity`
- **EnrollmentService** — `enroll` (atomic, capacity + duplicate check), `update_status`, `withdraw`, `check_duplicate`, `check_capacity`
- **AssignmentService** — `create`, `get`, `by_course`, `update`, `delete`
- **SubmissionService** — `submit_file`, `get_all_submissions`, `grade_submission`
- **GradeService** — `record`, `upsert_for_submission`, `calculate_gpa`, `get_student_grades`
- **AuditLogService** — `log`, `get_logs`

## Schema docs

OpenAPI 3 schema served by [drf-spectacular](https://drf-spectacular.readthedocs.io/):

- Schema JSON: `/api/schema/`
- Swagger UI: `/docs/`
- ReDoc: `/redoc/`

## Running alongside the FastAPI backend

The repo root has both stacks. Default ports differ to avoid collisions when both are running:

| Stack | API port | Postgres | Redis |
| --- | --- | --- | --- |
| FastAPI (`docker-compose.yml`) | 8080 | 5433 | 6380 |
| Django  (`django_backend/docker-compose.yml`) | 8090 | 5434 | 6381 |

The React frontend points to whichever you set `VITE_API_BASE_URL` to.

## License

MIT
