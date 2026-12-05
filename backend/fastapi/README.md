# Zeyoni FastAPI domain API

MongoDB-backed CRUD and booking service. This service owns domain data; the
Node Express gateway remains responsible for authentication/session handling
and forwards `/api/data/*` requests to these `/api/*` routes.

## Run locally

```powershell
cd backend\fastapi
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env
# Set JWT_SECRET to the same secret used by the Node gateway.
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

Configure `MONGO_URI`, `MONGODB_DATABASE`, and `JWT_SECRET` in `.env`.
For MongoDB Atlas, set `MONGO_URI` to your cluster connection string. The backend
also accepts the legacy `MONGODB_URI` variable.
Use the same MongoDB cluster URI, database name, and JWT secret in both backend
`.env` files so Node-created business records are visible to FastAPI.
For staff date-of-birth and clinic medical-record encryption, set
`PRIVATE_DATA_ENCRYPTION_KEY` to a generated Fernet key. Generate one with:

```powershell
python -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"
```

Keep the key private, back it up securely, and keep it stable: encrypted records
cannot be decrypted if this key is lost or changed.
Startup pings MongoDB and creates empty collections for appointments, attendance,
customers, medical records, services, staff, and users. This makes the
collections visible in MongoDB before records are added; startup does not seed
any business data. Startup fails fast if the database is unavailable or the
collections cannot be initialized.
`GET /api/health` also performs a MongoDB ping and reports database readiness.
Interactive OpenAPI documentation is available at `/docs`.

Run the backend's timezone and report-period checks with
`python -m unittest discover -s tests`.

## Shared contracts

Private routes require a bearer JWT signed with `JWT_SECRET`, using HS256 and
issuer `zeyoni`. The token must contain `sub`, string ObjectId `business_id`,
and `role`. Every private query is scoped by the claim's `business_id`.
Public business availability and booking routes do not require a token.

MongoDB collections used: `businesses`, `users`, `services`, `staff`, `customers`, and
`appointments`, plus `attendance` and `medical_records`. Domain records use BSON ObjectIds and are serialized as string
`id` values. Prices are integer INR paise. Appointment start/end values are
stored as UTC datetimes; timezone interpretation for business hours defaults
to `Asia/Kolkata`, and currency defaults to `INR`.

Default opening hours are configured in `app/api.py` (09:00–18:00 Monday
through Saturday, closed Sunday). They are response/runtime defaults only;
startup does not create business records or seed data. Businesses can store
their own `openingHours` as weekday keys containing `{ "open": "HH:MM",
"close": "HH:MM" }` intervals.

## Routes

- `GET /api/health`
- `GET/PATCH /api/business/me`
- `GET /api/business/subscription`, `POST /api/business/subscription/payments`
- `GET /api/dashboard`, `GET /api/reports?range=weekly|monthly`
- `GET/POST /api/services`, `PATCH /api/services/{id}`
- `GET/POST /api/staff`, `PATCH /api/staff/{id}`
- `GET/POST /api/attendance`, `GET /api/payroll`
- `GET/POST /api/customers`, `GET /api/customers/{id}`
- Clinic-only `GET /api/medical-records/patients`, `GET/POST /api/medical-records`
- `GET/POST /api/appointments`, `PATCH /api/appointments/{id}`
- `GET /api/availability?date=YYYY-MM-DD&serviceId=...&staffId=...`
- `GET /api/public/businesses/{slug}`
- `GET /api/public/businesses/{slug}/availability?date=YYYY-MM-DD&serviceId=...&staffId=...`
- `POST /api/public/bookings/{slug}`

List routes return `{ "items": [...] }`; create routes return the created
resource directly, except public booking returns `{ "appointment": ... }`.
