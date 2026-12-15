# Project Plan: API Contract Guardian

**Status**: Approved
**Created**: 2026-12-14
**Mode**: Manual

## 1. Project Overview

Build a complete MERN MVP for analyzing and comparing API contracts. The application accepts a baseline contract and a candidate contract, validates them, performs semantic comparison, classifies changes, displays a navigable diff, persists comparison history, and exports reports.

The MVP supports JSON and YAML input through file upload or pasted text. Supported contract formats are OpenAPI 3.0 and 3.1, with Swagger 2.0 normalization when present in the source specification. The system compares API operations and their effective schemas rather than relying on raw-text differences.

### MVP outcomes

- Create a comparison from a baseline contract and a candidate contract.
- Validate input syntax, contract shape, and supported specification versions.
- Produce deterministic endpoint, parameter, request-body, response, and schema diffs.
- Classify changes as breaking, non-breaking, or informational.
- Show a summary and detailed, filterable findings.
- Persist comparisons and contract snapshots for later review.
- Re-open prior comparisons and export machine-readable or human-readable reports.
- Provide clear, actionable validation and server errors.

### Scope boundaries

- No user accounts or identity-provider integration in the MVP.
- No external API URL fetch by default; the MVP accepts uploaded or pasted contracts.
- No automatic code generation or runtime traffic capture.
- MongoDB is the sole application datastore.
- The comparison engine is deterministic and does not call an LLM.

## 2. Architecture

The solution is a two-service monorepo with a React SPA and an Express REST API.

### Runtime topology

- `frontend`: React + TypeScript SPA served by Vite during development and built to static assets for production.
- `backend`: Node.js + Express REST API, written in JavaScript or TypeScript.
- `mongodb`: persistent store for contract snapshots and comparison results.
- `shared`: shared TypeScript types and Zod schemas consumed by frontend and backend where the build setup permits.

### Request flow

1. The user uploads or pastes baseline and candidate contracts in the React client.
2. The client performs basic size/content checks and submits multipart or JSON requests.
3. Express validates request shape, payload size, format, and content type.
4. The contract parser reads JSON/YAML, resolves local `$ref` references, validates the contract, and produces a normalized internal model.
5. The comparison engine performs a deterministic semantic diff.
6. The API persists contract snapshots and the comparison result in MongoDB.
7. The API returns a comparison identifier plus summary and findings.
8. React renders summary cards, filters, endpoint detail, schema diffs, and export controls.

### Key architectural rules

- Keep parsing, normalization, comparison, and report generation as pure backend modules.
- Never compare raw YAML/JSON text for semantic results.
- Keep API models separate from database documents and UI view models.
- Use stable IDs for findings so filtering and client navigation remain deterministic.
- Store normalized contract data only when required for re-use; store source text/hash for auditability.
- Use repository/service layers so MongoDB can be replaced or tested independently.
- Use centralized error handling and a consistent JSON error envelope.

## 3. Services

### Frontend service

- **Location**: `frontend`
- **Language**: TypeScript
- **Framework**: React 18+ with Vite
- **Routing**: React Router
- **State/data**: Tanach Query for server state; local React state for form and filter state
- **Forms**: React Hook Form with Zod validation
- **HTTP**: Axios or Fetch wrapper with centralized error parsing
- **Primary responsibilities**:
  - New comparison workflow
  - Contract input/upload and syntax feedback
  - Comparison summary and detail views
  - History and re-open
  - Report export
  - Responsive accessible UI

### Backend service

- **Location**: `backend`
- **Runtime**: Node.js 20+
- **Language**: TypeScript
- **Framework**: Express
- **Primary responsibilities**:
  - REST API and request validation
  - JSON/YAML parsing
  - OpenAPI/Swagger normalization
  - Semantic comparison
  - Report creation
  - MongoDB persistence
  - Centralized logging and error handling

### Shared package

- **Location**: `packages/shared`
- **Contents**:
  - Contract DTO types
  - Comparison result types
  - Zod request/response schemas
  - Severity and change-type constants
  - Common utility types

### Service contracts

- Frontend calls only backend REST endpoints.
- API responses use `application/json`.
- Mutating endpoints return explicit `201` or `200` statuses.
- Errors use:

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Human-readable message",
    "details": []
  }
}
```

## 4. Data Stores

MongoDB is the persistent datastore.

### Collections

#### `contract_versions`

- `_id`: ObjectId
- `sourceHash`: SHA-256 of the source contract
- `sourceFormat`: `json` or `yaml`
- `specVersion`: `swagger-2.0`, `openapi-3.0`, or `openapi-3.1`
- `title`
- `version`
- `sourceText`: original source, capped by configured size
- `normalizedContract`: normalized internal contract document
- `validation`: status, warnings, and errors
- `createdAt`

#### `comparisons`

- `_id`: ObjectId
- `name`: optional user-provided label
- `baselineContractId`
- `candidateContractId`
- `status`: `completed` or `failed`
- `summary`: counts by severity and change category
- `findings`: ordered semantic findings
- `report`: optional precomputed JSON report
- `createdAt`
- `updatedAt`

#### `projects` (optional MVP grouping)

- `_id`: ObjectId
- `name`
- `description`
- `comparisonIds`
- `createdAt`
- `updatedAt`

### Indexes

- `contract_versions.sourceHash` plus `specVersion` for deduplication.
- `comparisons.createdAt` descending for history.
- `comparisons.name` for lookup when names are used.
- `projects.name` unique where project grouping is enabled.

### Persistence behavior

- Deduplicate contract snapshots by source hash and normalized spec version.
- Save contract snapshots before creating a comparison.
- Store comparison findings atomically with summary and status.
- Use a repository interface and Mongoose models.
- Apply TTL only if the specification explicitly requests retention limits; otherwise retain history.
- Validate all database writes with Mongoose schemas and Zod API schemas.

## 5. Authentication & Authorization

The MVP is a single-user, unauthenticated application. The API is not exposed as a public production service without a deployment-specific access control decision.

- No sign-in flow, identity provider, or user roles are included.
- The frontend does not store credentials or tokens.
- The backend applies request-size limits and CORS allowlists.
- Production deployment must place the API behind the platform's network/access controls or add authentication in a future phase.
- Do not expose MongoDB credentials or internal database URLs to the browser.

## 6. Design System & UI

**Component Library**: Fluent UI v9

### Visual direction

- Professional developer-tool aesthetic with a neutral light theme and a restrained semantic palette.
- Fluent UI v9 components for buttons, tabs, dialogs, cards, dropdowns, badges, input fields, and progress indicators.
- A compact layout optimized for desktop and responsive enough for tablet/mobile review.
- Clear severity colors: breaking = red, non-breaking = amber, informational = blue.
- Never use raw `div` placeholders for primary UI primitives.

### Information architecture

- `/` — dashboard and recent comparisons
- `/compare/new` — create a comparison
- `/comparisons/:id` — comparison detail
- `/history` — comparison history
- `/about` — supported formats and comparison rules

### Core screens

#### New comparison

- Baseline contract input: upload `.json`/`.yaml`/`.yml` or paste text.
- Candidate contract input: upload or paste text.
- Optional comparison name.
- Validation status and errors per input.
- Compare action with progress state.
- Clear/reset action.

#### Comparison detail

- Summary cards for total findings, breaking, non-breaking, and informational changes.
- Endpoint count and contract metadata.
- Severity and change-category filters.
- Search by path, operation, parameter, or schema.
- Endpoint-level navigation.
- Side-by-side or stacked before/after value display.
- Finding detail with rule, location, old/new values, and explanation.
- Export menu for JSON and Markdown.

#### History

- Searchable and sortable comparison table.
- Name, date, baseline/candidate versions, summary counts, and status.
- Open and delete actions.
- Empty state and pagination.

### Accessibility

- Keyboard navigation and visible focus states.
- Labels and descriptions for all form controls.
- ARIA live regions for validation and progress.
- Semantic headings and tables.
- Status badges include text, not color alone.
- Sufficient contrast and reduced-motion support.

## 7. API Specification

### REST endpoints

#### `POST /api/contracts/validate`

- Accepts `{ source, format }` or multipart file.
- Returns normalized metadata, supported version, warnings, and errors.
- Never persists the contract.

#### `POST /api/comparisons`

- Accepts baseline and candidate sources, optional name, and optional project ID.
- Validates and parses both contracts.
- Creates contract snapshots when needed.
- Runs the comparison engine.
- Persists and returns `{ id, summary, findings }`.

#### `GET /api/comparisons`

- Supports `page`, `limit`, `search`, `sort`, and `status`.
- Returns paginated comparison summaries.

#### `GET /api/comparisons/:id`

- Returns full comparison details and contract metadata.

#### `DELETE /api/comparisons/:id`

- Deletes a comparison.
- Contract snapshots remain available unless a separate cleanup policy is added.

#### `GET /api/comparisons/:id/report`

- Query `format=json|markdown`.
- Returns a generated report or downloadable file.

#### `GET /api/health`

- Returns process, database, and timestamp health data.
- Avoids exposing internal connection strings.

### Request limits and validation

- Maximum source size: 2 MB per contract, configurable through environment.
- Maximum request body: 6 MB.
- Only `.json`, `.yaml`, and `.yml` file extensions are accepted.
- JSON parser and YAML parser reject duplicate keys where supported.
- YAML parsing uses a safe parser with aliases/anchors limited.
- Zod validates API DTOs and a centralized middleware converts validation failures to `VALIDATION_ERROR`.

## 8. File Structure

```text
API-Contract-Guardian/
├── .azure/
│   ├── requirements.json
│   └── project-plan.md
├── frontend/
│   ├── src/
│   │   ├── app/
│   │   ├── components/
│   │   │   ├── contract-input/
│   │   │   ├── comparison-summary/
│   │   │   ├── diff-view/
│   │   │   └── history/
│   │   ├── pages/
│   │   ├── hooks/
│   │   ├── services/
│   │   ├── types/
│   │   └── utils/
│   ├── public/
│   └── package.json
├── backend/
│   ├── src/
│   │   ├── api/
│   │   │   ├── middleware/
│   │   │   ├── routes/
│   │   │   └── controllers/
│   │   ├── config/
│   │   ├── contracts/
│   │   │   ├── parser/
│   │   │   ├── normalizer/
│   │   │   └── validator/
│   │   ├── comparison/
│   │   │   ├── engine/
│   │   │   ├── rules/
│   │   │   └── reporters/
│   │   ├── persistence/
│   │   │   ├── models/
│   │   │   └── repositories/
│   │   ├── services/
│   │   └── app.ts
│   └── package.json
├── packages/
│   └── shared/
├── tests/
│   ├── fixtures/
│   ├── integration/
│   └── e2e/
├── docker-compose.yml
├── package.json
└── README.md
```

## 9. Implementation Phases

### Phase 1: Workspace and foundation

- Create npm workspaces for `frontend`, `backend`, and `packages/shared`.
- Add TypeScript, ESLint, Prettier, Vitest/Jest, and shared scripts.
- Add environment templates and Docker Compose for MongoDB.
- Add health endpoint and database connection lifecycle.
- Establish API error envelope and request logging.

### Phase 2: Contract parser and validator

- Implement JSON/YAML parsing.
- Implement safe YAML loading and source-size checks.
- Implement OpenAPI 3.0/3.1 and Swagger 2.0 detection.
- Resolve local `$ref` references with cycle detection.
- Normalize paths, operations, parameters, request bodies, responses, and schemas.
- Emit validation errors and warnings with JSON paths.
- Add parser fixtures and unit tests.

### Phase 3: Comparison engine

- Define internal normalized contract model.
- Implement stable finding IDs and deterministic ordering.
- Implement endpoint, parameter, request body, response, schema, and metadata rules.
- Apply breaking/non-breaking/informational classification.
- Add summary aggregation and report generation.
- Add golden fixtures for known changes.

### Phase 4: Persistence and API

- Add Mongoose models and repositories.
- Implement contract deduplication and comparison transaction flow.
- Add validation, compare, history, detail, delete, and report endpoints.
- Add pagination, search, sort, and not-found handling.
- Add integration tests with MongoDB memory server or test container.

### Phase 5: React frontend

- Create application shell, routes, Fluent UI theme, and responsive layout.
- Build contract input/upload/paste components.
- Build comparison creation workflow and validation states.
- Build summary, filter, endpoint navigation, finding detail, and diff components.
- Build history and report export.
- Add component tests and end-to-end tests.

### Phase 6: Hardening and delivery

- Add end-to-end validation with real fixtures.
- Run lint, type checks, unit/integration tests, and production builds.
- Add Docker production setup and deployment documentation.
- Verify error paths, large payloads, malformed YAML, cyclic refs, and database failures.
- Produce README with setup, API, and supported-rule documentation.

## 10. Testing Strategy

### Contract parser tests

- Valid OpenAPI 3.0/3.1 JSON and YAML.
- Valid Swagger 2.0 normalization.
- Malformed JSON/YAML.
- Unsupported or missing version.
- Duplicate keys and unsafe YAML tags.
- Local `$ref` resolution.
- Circular references.
- Missing references.
- Large and empty input.
- Parameter and schema edge cases.

### Comparison engine tests

- Endpoint addition/removal.
- HTTP method addition/removal.
- Path parameter changes.
- Query/header/cookie parameter additions/removals.
- Required/optional parameter changes.
- Request body requiredness and media type changes.
- Response status additions/removals.
- Response schema changes.
- Required property additions/removals.
- Type, format, enum, nullable, default, minimum, maximum, and array changes.
- AllOf/oneOf/anyOf normalization.
- Stable ordering and deterministic IDs.
- Breaking/non-breaking/informational classification.
- Exact summary counts.

### Backend tests

- Zod request validation and error envelope.
- Compare endpoint success and failure.
- Persistence and deduplication.
- History pagination/filter/sort.
- Detail and delete behavior.
- Report output.
- Database connection failure.
- Request-size limit.
- Health endpoint.

### Frontend tests

- Upload and pasted input.
- Validation error display.
- Loading, success, and error states.
- Filter/search behavior.
- Diff rendering.
- History navigation and delete confirmation.
- Accessibility with Testing Library queries.
- Responsive layout smoke tests.

### End-to-end tests

- Create a comparison from two fixture files.
- Verify summary counts and detail navigation.
- Re-open saved comparison from history.
- Export JSON and Markdown.
- Validate malformed input handling.
- Run against a real MongoDB test container.

### Quality gates

- Backend and frontend type checks pass.
- ESLint and Prettier checks pass.
- Unit/integration coverage for comparison rules is above 90%.
- No critical dependency vulnerabilities.
- Production builds complete.
- End-to-end smoke test passes.

## 11. Deployment

### Local development

- Run MongoDB through Docker Compose.
- Run backend and frontend concurrently through root npm scripts.
- Use `.env.example` for required variables.
- Frontend uses a Vite proxy for `/api`.
- Backend uses `MONGODB_URI`, `PORT`, `CORS_ORIGINS`, `MAX_CONTRACT_BYTES`, and `LOG_LEVEL`.

### Production

- Build frontend static assets and serve them through a CDN or static web host.
- Run backend in a container or managed Node.js service.
- Use a managed MongoDB service or secured MongoDB deployment.
- Inject secrets through platform-managed environment variables.
- Restrict CORS to the production frontend origin.
- Configure health checks against `/api/health`.
- Add reverse proxy/edge request-size limits consistent with backend limits.
- Enable structured logs and application monitoring.
- Add backups and restore testing for MongoDB.

### Delivery artifacts

- Root `README.md`
- `.env.example`
- `docker-compose.yml`
- Backend Dockerfile
- Frontend build configuration
- API route documentation
- Comparison-rule documentation
- Test fixture catalogue

## 12. Acceptance Criteria

The MVP is complete when all of the following are true:

1. A user can upload or paste both contracts and create a comparison.
2. JSON and YAML contracts parse successfully and invalid input receives actionable errors.
3. OpenAPI 3.0/3.1 and Swagger 2.0 contracts are detected and normalized.
4. The comparison engine produces deterministic endpoint, parameter, request body, response, and schema findings.
5. Every finding has a stable ID, location, severity, change type, explanation, and old/new value when applicable.
6. Summary counts match the detailed findings.
7. A comparison can be saved, listed, searched, reopened, and deleted.
8. JSON and Markdown reports contain the same summary and finding data shown in the UI.
9. The frontend is responsive, keyboard accessible, and uses Fluent UI v9 primitives.
10. Backend and frontend type checks, lint, unit tests, integration tests, and production builds pass.
11. End-to-end tests cover create, review, history, export, and invalid-input flows.
12. MongoDB connection, payload-limit, malformed-input, cyclic-reference, and database-error paths are covered.
13. No secrets or database credentials are committed or exposed through API responses.
