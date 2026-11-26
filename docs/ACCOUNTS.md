# Accounts

There are two account sets. The local demo account uses a fixed development-only
password; the Supabase seed creates fresh random passwords unless you explicitly
override them. Never reuse the demo password in a connected or deployed system.

## 1. Development demo accounts (works with no database)

Enabled by `VITE_DEMO_MODE=true` in `frontend/.env` and only in a dev server
(`npm run dev`). A production build never resolves them. The accounts and a
small data set are written to `localStorage` on first load.

| Role | Username to type | Password | Lands on |
| --- | --- | --- | --- |
| Administrator | `admin` | `NexPlate#2026` | `/dashboard` |
| Security operator | `operator` | `NexPlate#2026` | `/dashboard` |
| Customer | `DEMO0001` | `NexPlate#2026` | `/customer/dashboard` |

The demo customer signs in with a synthetic test ID, not an email. Connected
customer accounts use their registered plate number as the login name.

## 2. Supabase accounts (real database, real sessions)

`backend/scripts/seed-accounts.mjs` creates the same three identities in
Supabase Auth plus the matching `profiles`, `customers` and `vehicles` rows.
The schema only allows `ADMIN` and `CUSTOMER` in `profiles.role`, so the
security operator is an `ADMIN` with a different display name.

Prerequisites:

1. `supabase/schema.sql` and both files in `supabase/migrations/` applied.
2. `backend/.env` containing `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`.

Then run the seed script without a password override. It generates and prints
unique passwords once; do not pass a shared or demo password to a real project.

```bash
npm --prefix backend run seed
```

The customer seed uses the synthetic ID `DEMO0001`, not a real vehicle plate.

| Role | Username | Supabase auth email |
| --- | --- | --- |
| Administrator | `admin` | `admin@nexplate.internal` |
| Security operator | `operator` | `operator@nexplate.internal` |
| Customer | `DEMO0001` | `demo0001@nexplate.internal` |

`backend/src/server.js` maps a username to `<username>@nexplate.internal`, which
is why those addresses exist.

## Removing demo access

Delete `VITE_DEMO_MODE` from `frontend/.env` (or set it to `false`) and restart
the dev server. The demo rows already in `localStorage` can be removed with
`clearDemoData` / "Clear demo data" in Diagnostics.
