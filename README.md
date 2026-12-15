# API Contract Guardian

A complete MERN MVP for deterministic semantic API-contract comparison.

## Quick start

1. `npm install`
2. Start MongoDB: `docker compose up -d`
3. Copy `.env.example` to `backend/.env`
4. `npm run dev`
5. Open `http://localhost:5173`

The API runs on `http://localhost:4000`. MongoDB is optional for a local smoke run; the backend uses an in-memory store if MongoDB is unavailable.

## Features

- JSON/YAML upload and paste
- OpenAPI 3.0/3.1 and Swagger 2.0 detection
- Local `$ref` resolution and cycle detection
- Deterministic endpoint, parameter, request, response, and schema findings
- Stable finding IDs and severity summaries
- MongoDB persistence, history, search, reopen, and delete
- JSON and Markdown reports
- Responsive Fluent UI v9 interface

## Commands

- `npm run dev` – run frontend and backend
- `npm run build` – production build
- `npm test` – tests
- `npm run typecheck`
- `npm run lint`

## API

- `POST /api/contracts/validate`
- `POST /api/comparisons`
- `GET /api/comparisons`
- `GET /api/comparisons/:id`
- `DELETE /api/comparisons/:id`
- `GET /api/comparisons/:id/report?format=json|markdown`
- `GET /api/health`

## Environment

See `.env.example`. `MAX_CONTRACT_BYTES` is configured in the backend, while request-body limits are enforced by Express.
