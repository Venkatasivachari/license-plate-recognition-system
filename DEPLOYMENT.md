# Local Docker Deployment

This Compose setup runs the NexPlate dashboard, Node API, and Python AI service on one host. It binds the browser entry point to `127.0.0.1:8080`; the API and AI ports are not published to the host.

This is a private evaluation deployment, not a public production release. The AI frame endpoint does not authenticate browser callers, and the project's documented OCR accuracy is not suitable for unattended access decisions. Do not expose this stack to the internet or use it as an automatic gate controller.

## Requirements

- Docker Engine with Docker Compose v2.
- A Supabase project with the migrations applied as described in [SUPABASE_SETUP.md](SUPABASE_SETUP.md).
- `backend/.env` configured with production Supabase credentials, `DEMO_MODE=false`, and a strong `SERVICE_TOKEN`.

## Configure and start

Keep any existing local environment files. Only create a file from its example if it does not already exist:

```powershell
if (-not (Test-Path backend\.env)) { Copy-Item backend\.env.example backend\.env }
if (-not (Test-Path deploy\.env.ai)) { Copy-Item deploy\.env.ai.example deploy\.env.ai }
```

Set the real `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, and a unique `SERVICE_TOKEN` in `backend/.env`. Set `LPRS_AI_TOKEN` in `deploy/.env.ai` to the exact same value as `SERVICE_TOKEN`. Never commit either file.

For the local-only setup, the browser origin is `http://localhost:8080`. To build for a different trusted origin, add `NEXPLATE_PUBLIC_ORIGIN=https://your-trusted-host` to the root `.env` before building. The reverse proxy, firewall, TLS, backend CORS origin, and AI allowed-origin policy must all be configured for that same host before remote use.

Start the services:

```powershell
docker compose config --quiet
docker compose up --build -d
docker compose ps
```

Open [http://localhost:8080](http://localhost:8080). The browser camera is available on localhost, which browsers treat as a secure context. To stop the stack without deleting persisted evidence or OCR cache:

```powershell
docker compose down
```

Do not use `docker compose down -v` unless you intend to delete the persistent Compose volumes.

## Model and performance notes

The base vehicle model is included. The trained plate detector is not bundled; mount its weights under `runs/` at the configured path or the AI service will report degraded mode and use its fallback. First startup may download EasyOCR model files into a persistent volume. This setup uses CPU inference; measured local processing and OCR quality are not production benchmarks.

## Before remote or public deployment

1. Add authenticated access to frame processing and rate limits; browser-origin checks are not authentication.
2. Provide HTTPS and restrict access to a trusted LAN or VPN. Do not publish port `5001`.
3. Configure and verify Supabase roles, migrations, secrets, backups, and retention.
4. Evaluate plate recognition on representative camera footage and enforce manual review for uncertain reads.
5. Test the final image and deployment on the actual target hardware before making access decisions.
