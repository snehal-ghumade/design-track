# DesignTrack — Client Approval & Milestone Tracker

Lightweight micro-SaaS for interior designers to manage room-by-room material approvals, client feedback, and project milestones.

## Structure
- `schema.sql` — PostgreSQL schema (`designers`, `projects`, `rooms`, `approval_items`, `milestones`)
- `backend/` — Spring Boot 3.4 (Java 17) REST API + Actuator

## Quick Start (Backend)
1. Create a PostgreSQL database (local or Neon/Supabase) and run `schema.sql`.
2. Set `DATABASE_URL`, `DB_USER`, `DB_PASSWORD` (or use defaults in `application.yml`).
3. Run:
   ```bash
   cd backend
   mvn spring-boot:run
   ```
4. Health check: `GET http://localhost:8080/actuator/health`

## Deploy & Log Monitoring (Next Friday Checklist)
- **Backend:** Deploy `backend/` to Render or Railway.
- **Frontend:** Scaffold `frontend/` with Vite + React + Tailwind and deploy to Vercel.
- **Log Monitoring:** Connect Better Stack (Logtail) or Grafana Cloud to your Render/Railway stdout logs + ping `/actuator/health` every 5 minutes.
