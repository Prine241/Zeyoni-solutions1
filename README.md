# Zeyoni

Zeyoni is an India-focused service booking app. The React/Vite frontend uses
Express for authentication and gateway routing, FastAPI for business data and
booking, and MongoDB for persistent storage. The backends do not insert sample
customers, services, staff, or appointments.

## Requirements

- Node.js 18 or newer
- Python 3.10 or newer
- A reachable MongoDB instance (local or hosted)

## Configure MongoDB and JWT

Copy each backend's `.env.example` to `.env`. Set the same `MONGODB_URI`,
database name (`zeyoni` by default), and `JWT_SECRET` in both files. Use a
cryptographically random secret of at least 32 characters. For example:

```powershell
node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
```

In `backend\node-api\.env`, the database setting is `MONGODB_DB`; in
`backend\fastapi\.env`, it is `MONGODB_DATABASE`.
For encrypted staff date-of-birth and clinic medical records, also set
`PRIVATE_DATA_ENCRYPTION_KEY` in `backend\fastapi\.env`. Generate it with
`python -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"`,
keep it secret, and back it up securely. Do not change or lose the key after
creating encrypted records.

## Start the services

Run each service in its own PowerShell window.

In VS Code, run the `Start Zeyoni Backends` task to start Node and FastAPI
together. Run `Start Zeyoni Frontend` separately only when Vite is not already
running.

### FastAPI domain API

```powershell
Set-Location backend\fastapi
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env
# Configure .env, then:
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

### Express auth and gateway

```powershell
Set-Location backend\node-api
npm install
Copy-Item .env.example .env
# Configure .env with the same MongoDB database and JWT_SECRET, then:
npm run dev
```

### React frontend

```powershell
Set-Location frontend
npm install
npm run dev
```

Open the Vite URL shown in the terminal (default `http://localhost:5173`).
Vite forwards `/api` requests to Express on port 4000; Express proxies domain
requests to FastAPI on port 8000.

## Create an owner account

Open `/register` to create a business and owner account. Registration creates an
empty business, sets its timezone to `Asia/Kolkata` and currency to `INR`, and
signs the owner in. It does not create sample services, staff, customers, or
appointments. The booking URL slug must be unique.

Administrators can still provision the first owner with `npm run provision:owner`
from `backend\node-api` by setting `OWNER_EMAIL`, `OWNER_PASSWORD`, `OWNER_NAME`,
`BUSINESS_NAME`, `BUSINESS_SLUG`, and `BUSINESS_INDUSTRY` in the environment.
Keep owner credentials and `.env` files out of source control.

The business defaults to `Asia/Kolkata` and `INR`. Prices are stored as integer
paise. Check service readiness at `/api/health` on Express and `/api/health` on
FastAPI; FastAPI's OpenAPI docs are at `/docs`.
