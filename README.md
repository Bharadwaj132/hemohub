# Hemohub

Privacy-first blood donation and smart donor-matching Progressive Web App (PWA), combining blood bank inventory (mocking e-RaktKosh) with consent-protected individual donor discovery.

## Quick Start (Docker Compose)

```powershell
docker compose up -d --build
```

Open:
- **Hemohub PWA**: http://localhost:3000
- **API Health & Info**: http://localhost:4000/api/v1/health
- **PostgreSQL**: `127.0.0.1:5433` (`hemohub` / `hemohub_dev_password`)

## Demo Personas (On-Screen OTP)

Sign in at `/login` (OTP appears on-screen in demo mode and in the Simulated Alerts drawer):
- **Super Admin**: `+919000000001`
- **Multi-Org Admin** (manages 2 Hyderabad blood banks): `+919000000002`
- **Seeker**: `+919000000004`
- **Eligible Donor (Kondapur, O+)**: `+919000000101`
- **Cooldown Donor (donated 15 days ago — excluded from search)**: `+919000000102`

## Local Verification

```powershell
npm --prefix api test
npm --prefix web run typecheck
npm --prefix web run test
npm --prefix web run build
```
