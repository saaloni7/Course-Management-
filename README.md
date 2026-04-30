# Course Management API

A production-ready, async Course Management API built with **FastAPI**, **SQLAlchemy 2 (async)**, **PostgreSQL**, **Redis**, and **Celery**, organized as clean architecture (Routes → Services → Repositories → Models).

## Features

- **JWT authentication** with access + refresh tokens, bcrypt password hashing.
- **Three RBAC roles**: `ADMIN`, `INSTRUCTOR`, `STUDENT`, enforced via dependency injection.
- **Resources**: Users, Courses, Enrollments, Assignments, Grades, Audit Logs, Analytics.
- **Business rules**:
  - Enrollment uniqueness (DB unique constraint + service-level check) → `DuplicateEnrollmentError`.
  - Course capacity enforcement → `CapacityExceededError`.
  - Grade validation `0 ≤ points ≤ max_points` → `InvalidGradeError`.
  - GPA calculation: `Σ(points/max_points * weight) / Σweight * 100`.
  - Course ownership: only the assigned instructor (or admin) may modify.
- **Async background jobs** via Celery + Redis: enrollment confirmations, grade
  notifications, periodic audit-log purge (Celery Beat).
- **Standardized JSON error envelope** for all exceptions.
- **Alembic** migrations with hand-written initial schema.
- **Docker Compose** stack: API, Postgres, Redis, Celery worker, Celery beat.

## Project structure

```
app/
├── api/
│   ├── deps.py                  # DI: get_current_user, require_roles
│   └── routes/                  # FastAPI routers
│       ├── auth.py              # register, login, refresh, logout, me
│       ├── users.py             # admin CRUD
│       ├── courses.py           # CRUD with instructor ownership
│       ├── enrollments.py       # enroll, list, update, drop
│       ├── assignments.py       # CRUD per course
│       ├── grades.py            # CRUD + GPA endpoints
│       └── analytics.py         # platform / course / instructor / student
├── config/
│   ├── settings.py              # pydantic-settings, .env-driven
│   └── database.py              # async engine + session factory
├── core/
│   ├── enums.py                 # UserRole, CourseStatus, EnrollmentStatus, AuditAction
│   └── security.py              # JWT + bcrypt helpers
├── exceptions/                  # AppException + domain exceptions
├── middleware/                  # request logging, error envelope handlers
├── models/                      # SQLAlchemy ORM models (Base + TimestampMixin)
├── repositories/                # async CRUD repositories
├── schemas/                     # Pydantic request/response models
├── services/                    # business logic
├── tasks/                       # Celery app + email/audit tasks
└── main.py                      # FastAPI app factory + admin bootstrap

alembic/
├── env.py
└── versions/0001_initial_schema.py
```

## Quick start (Docker)

```bash
cp .env.example .env
docker compose up --build
```

The API will be available at `http://localhost:8000` (`/docs` for the OpenAPI UI).
On first boot the `INITIAL_ADMIN_*` from `.env` is created automatically. Migrations
run via `alembic upgrade head` as part of the API startup command.

## Local development (without Docker)

```bash
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env  # adjust DATABASE_URL to point at a local Postgres
alembic upgrade head
uvicorn app.main:app --reload
# In a second shell:
celery -A app.tasks.celery_app.celery_app worker --loglevel=info
celery -A app.tasks.celery_app.celery_app beat --loglevel=info
```

## API overview (prefixed by `/api/v1`)

### Auth
| Method | Path | Auth | Description |
| ------ | ---- | ---- | ----------- |
| POST | `/auth/register` | public | Self-service register (`STUDENT`/`INSTRUCTOR`) |
| POST | `/auth/login` | public | Returns `{access_token, refresh_token}` |
| POST | `/auth/refresh` | refresh token | Mint a new access token |
| POST | `/auth/logout` | bearer | Logs out + audit |
| GET | `/auth/me` | bearer | Current user |

### Users (admin)
`GET / POST /users` · `GET /users/{id}` (self or admin) · `PATCH/DELETE /users/{id}` (admin)

### Courses
`GET /courses` · `POST /courses` (instructor/admin) · `GET /courses/{id}` (with capacity)
· `PATCH/DELETE /courses/{id}` (owner instructor or admin)

### Enrollments
`POST /enrollments` (capacity + duplicate-check) · `GET /enrollments?student_id|course_id`
· `PATCH /enrollments/{id}` (status) · `DELETE /enrollments/{id}`

### Assignments
`POST /assignments` (instructor of course) · `GET /assignments?course_id`
· `GET/PATCH/DELETE /assignments/{id}`

### Grades
`POST /grades` · `PATCH/DELETE /grades/{id}` · `GET /grades/enrollment/{id}`
· `GET /grades/gpa/student/{student_id}` · `GET /grades/gpa/student/{student_id}/course/{course_id}`

### Analytics
`/analytics/platform` (admin) · `/analytics/courses/{id}` (instructor/admin)
· `/analytics/instructors/{id}` · `/analytics/students/{id}`

## Error envelope

All errors return:

```json
{
  "error": {
    "code": "duplicate_enrollment",
    "message": "Student is already enrolled in this course",
    "details": {}
  }
}
```

| Exception | HTTP | code |
| --- | --- | --- |
| `ResourceNotFoundError` | 404 | `resource_not_found` |
| `DuplicateEnrollmentError` | 409 | `duplicate_enrollment` |
| `DuplicateResourceError` | 409 | `duplicate_resource` |
| `CapacityExceededError` | 409 | `capacity_exceeded` |
| `InvalidGradeError` | 422 | `invalid_grade` |
| `ValidationError` | 422 | `validation_error` |
| `UnauthorizedError` | 401 | `unauthorized` |
| `InvalidCredentialsError` | 401 | `invalid_credentials` |
| `ForbiddenError` | 403 | `forbidden` |

## GPA formula

```
gpa_percentage = Σ(points_i / max_points_i * weight_i) / Σweight_i * 100
```

Letter grade mapping:
A ≥ 93, A- ≥ 90, B+ ≥ 87, B ≥ 83, B- ≥ 80, C+ ≥ 77, C ≥ 73, C- ≥ 70, D ≥ 60, F otherwise.

## Migrations

```bash
# Create a new revision after editing models
alembic revision --autogenerate -m "describe change"
# Apply
alembic upgrade head
# Rollback one
alembic downgrade -1
```

## Tech stack

- FastAPI 0.115 · Pydantic v2
- SQLAlchemy 2 (async) · asyncpg · Alembic
- python-jose · passlib[bcrypt]
- Celery 5 · Redis 7
- Postgres 16
- Uvicorn (ASGI)

## License

MIT
