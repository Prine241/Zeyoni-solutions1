# Node API

This service owns login/session authentication and forwards authenticated `/api/data/*`
requests to the FastAPI business-data service. MongoDB stores users, refresh-token
hashes, and businesses; FastAPI remains responsible for domain CRUD.

## Setup

1. Install Node.js 18 or newer.
2. From `backend/node-api`, run `npm install`.
3. Copy `.env.example` to `.env`. Set `MONGO_URI`, `MONGODB_DB`, and a randomly
   generated `JWT_SECRET` of at least 32 characters. `FASTAPI_URL` defaults to
   `http://127.0.0.1:8000` in development and the deployed FastAPI service URL in
   production; override it if the service URL changes. `PORT` defaults to `5000`.
   Set `MONGO_URI` to the same MongoDB cluster used by FastAPI and `MONGODB_DB`
   to the same database name as FastAPI's `MONGODB_DATABASE`. `MONGODB_URI` is
   also accepted for compatibility.
4. Start FastAPI separately, then run `npm start` (or `npm run dev` while developing).
   On Render, the production default is
   `https://zeyoni-solutions1-5.onrender.com`; override `FASTAPI_URL` on the Node
   API service if the FastAPI service URL changes (without `/api`).

`GET /api/health` reports whether MongoDB can be pinged. Authentication uses
httpOnly, SameSite=Lax cookies; cookies are Secure when `NODE_ENV=production`.
FastAPI must use the same JWT secret and issuer (`zeyoni`).

## Provision the first owner

Set `OWNER_EMAIL`, `OWNER_PASSWORD`, `OWNER_NAME`, `BUSINESS_NAME`, `BUSINESS_SLUG`,
and `BUSINESS_INDUSTRY` in the environment, along with `MONGO_URI` and
`MONGODB_DB`, then run `npm run provision:owner`. The script normalizes the email
and slug, hashes the password, and creates a business with Asia/Kolkata timezone,
INR currency, and default opening hours before adding the owner. It does not create
sample customers, services, staff, or appointments. Keep provisioning credentials
out of source control and clear them from the environment after use.

## Endpoints

- `POST /api/auth/login` with `{ "email": "...", "password": "..." }`
- `GET /api/auth/me`
- `POST /api/auth/refresh`
- `POST /api/auth/logout`
- `POST /api/auth/clinician-invitations` (clinic owner only)
- `POST /api/auth/accept-invitation` (single-use invitation link)
- `GET /api/health`
- Protected `/api/data/*` gateway to FastAPI `/api/*`

Auth login and `/api/auth/me` return `{ "user": { "id", "name", "email", "role",
"businessId" } }`. The data gateway passes FastAPI response status, headers, and body
through unchanged; FastAPI list endpoints should therefore return `{ "items": [...] }`.
Requests under `/api/data/public/*` are forwarded without requiring or sending an
access-cookie token. Other `/api/data/*` requests require the access cookie.

Run the local checks with `npm test`.
