# Student Management System

A specification and setup kit for building a demo-ready college Student Management System (SMS). The planned application gives office staff tools to manage academic records and gives each student read-only access to their own information.

> **Project status:** This local folder currently contains this README only. The linked upstream folder contains the project specifications and development guides, but no `backend/` or `frontend/` application source code or screenshots. The run and test commands below apply after those components have been created and implemented.

## What the application is intended to do

### Admin

- Sign in to an admin dashboard with student, course, enrollment, and department summaries.
- Create, search, filter, edit, deactivate, and reactivate student records.
- Manage courses and enroll active students.
- Record attendance and assessment marks.
- Review student details, attendance percentages, marks, and grades.

### Student

- Sign in and view their own profile, courses, attendance, and marks.
- Change their own password.
- Never access another student's records or admin-only actions.

Authentication and authorization must be enforced by the Flask API; hiding frontend controls alone is not an access-control mechanism.

## Planned technology

| Area | Technology |
|---|---|
| Frontend | React 18, JavaScript, Vite, React Router, Axios, plain CSS |
| Backend | Python 3.11+, Flask 3, Flask-SQLAlchemy |
| API | Flask REST API, JSON, `/api/v1` |
| Database | SQLite |
| Authentication | Flask-JWT-Extended access tokens |
| Validation | Marshmallow |
| Testing | pytest and Flask test client; frontend lint and production build |

## Project documents in the upstream repository

These source documents are linked from the upstream folder; they are not copied into this local directory.

- [Requirements](https://github.com/AjayKamath10/ai-assisted-dev-lab/blob/main/Student%20management%20system/requirements.md) — scope, priorities, functional requirements, and acceptance criteria.
- [API specification](https://github.com/AjayKamath10/ai-assisted-dev-lab/blob/main/Student%20management%20system/api-spec.md) — routes, request/response shapes, and access rules.
- [Database schema](https://github.com/AjayKamath10/ai-assisted-dev-lab/blob/main/Student%20management%20system/database-schema.md) — tables, relationships, constraints, and derived values.
- [Setup guide](https://github.com/AjayKamath10/ai-assisted-dev-lab/blob/main/Student%20management%20system/setup-guide.md) — prerequisites, environment setup, and local development commands.
- [Backend guidelines](https://github.com/AjayKamath10/ai-assisted-dev-lab/blob/main/Student%20management%20system/backend-guidelines.md) — Flask architecture, validation, security, and testing conventions.
- [Frontend guidelines](https://github.com/AjayKamath10/ai-assisted-dev-lab/blob/main/Student%20management%20system/frontend-guidelines.md) — React structure, API usage, UI conventions, and accessibility.
- [Testing and acceptance](https://github.com/AjayKamath10/ai-assisted-dev-lab/blob/main/Student%20management%20system/testing-and-acceptance.md) — manual checks, required tests, demo flow, and grading rubric.
- [AI-assisted workflow](https://github.com/AjayKamath10/ai-assisted-dev-lab/blob/main/Student%20management%20system/ai-workflow-guide.md) — planning, small implementation slices, review, and verification.

## Current folder structure

```text
Student management system/
└── README.md
```

## Planned application structure

The following target structure is described by the project guides. These directories are not present in the inspected local folder or linked upstream folder yet.

```text
backend/
  app/
    models/
    routes/
    schemas/
    services/
    utils/
  tests/
frontend/
  src/
    api/
    components/
    context/
    pages/
    styles/
    utils/
```

The backend follows a layered flow: **route → service → model**. Routes handle HTTP input and responses, services implement business rules, and models define database entities.

## Data model and API overview

The planned SQLite schema includes:

- `users` and `students`
- `departments` and `courses`
- `enrollments`
- `attendance` and `marks`

The API uses the base URL `http://localhost:5000/api/v1`. Its main resource groups cover authentication, students, courses, enrollments, attendance, marks, dashboard statistics, and student self-service (`/me/*`). Successful responses use a `data` envelope; paginated lists also include `meta`. Errors use a consistent `error` envelope.

Attendance percentages and course grades are derived from recorded attendance and marks rather than stored as independent values. Students' self-service endpoints derive the student identity from the authenticated token.

## Local development

Follow the [setup guide](https://github.com/AjayKamath10/ai-assisted-dev-lab/blob/main/Student%20management%20system/setup-guide.md) before running these commands. Create the application folders and source files first; this README-only folder is not itself a runnable application.

### Prerequisites

- Python 3.11 or newer
- Node.js 20 or newer (includes npm)
- Git
- VS Code and a REST client such as Thunder Client or Postman

### Backend

From the project root, after the backend has been created:

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install flask flask-sqlalchemy flask-jwt-extended flask-cors marshmallow python-dotenv pytest
pip freeze > requirements.txt
cp .env.example .env
python seed.py
python run.py
```

The API is expected at `http://localhost:5000`. Follow `backend/.env.example` for the required variable names and set unique development secrets in `backend/.env`; never commit `.env`. The documented `seed.py` resets and recreates the development database.

### Frontend

In a second terminal, after the frontend has been created:

```bash
cd frontend
npm create vite@latest . -- --template react
npm install
npm install react-router-dom axios
npm run dev
```

Run the Vite scaffold command only when `frontend/` is empty. The Vite development server is expected at `http://localhost:5173`. Configure `VITE_API_URL` as described in the [setup guide](https://github.com/AjayKamath10/ai-assisted-dev-lab/blob/main/Student%20management%20system/setup-guide.md).

## Tests and checks

After the application source has been implemented:

```bash
# Backend, from backend/
pytest -q

# Frontend, from frontend/
npm run lint
npm run build
```

Also complete the manual and authorization checks in [testing and acceptance](https://github.com/AjayKamath10/ai-assisted-dev-lab/blob/main/Student%20management%20system/testing-and-acceptance.md). A feature is not complete until its acceptance checks pass in the running application.

## Seeded demo accounts

The guides specify these development-only demo accounts after running `python seed.py`:

| Role | Email | Password |
|---|---|---|
| Admin | `admin@sms.test` | `Admin@123` |
| Student | `asha.rao@sms.test`* | `Student@123` |

*Use the student email only if the seed data includes Asha Rao; verify the seeded student list. Use seeded credentials only for local demos. Do not reuse them in production or real accounts.

## Security notes

- Store password hashes, never plaintext passwords.
- Keep secrets in local `.env` files and commit only `.env.example` files with placeholders.
- Enforce role and student-ownership checks in the backend on every protected endpoint.
- Deactivate student accounts instead of hard-deleting records.
- Do not expose a generated temporary password again after the student-creation response.

## Screenshots and next steps

No screenshots are available in the inspected local or upstream folder. Once the application is implemented and running, add screenshots of the admin dashboard, student list/detail, attendance or marks, and the student portal.

Recommended next steps:

1. Read the requirements and write the implementation plan before coding.
2. Set up the backend and frontend walking skeleton.
3. Implement and test features as small end-to-end slices.
4. Run the acceptance checklist, add screenshots, and update this README with any differences from the specification.

The MVP intentionally excludes email/SMS delivery, fees, timetables, file uploads, real-time features, and multi-college support. See the [requirements document](https://github.com/AjayKamath10/ai-assisted-dev-lab/blob/main/Student%20management%20system/requirements.md) for the full scope and stretch goals.
