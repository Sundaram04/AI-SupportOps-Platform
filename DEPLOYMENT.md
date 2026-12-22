# AI SupportOps on Render and Neon

This is a public HTTPS pilot for synthetic cases. It runs one connected application with named logins. Do not connect customer systems, the existing local pilot database or either reference repository. Review the [initial audit](DEPLOYMENT-AUDIT.md) and [production checklist](PRODUCTION-READINESS.md).

## Architecture

```mermaid
flowchart LR
  Git[GitHub main] -->|approved push| Builder[Render Docker build]
  Builder -->|React assets inside Java 21 JAR| App
  User[Browser] -->|HTTPS| Edge[Render TLS endpoint]
  Edge -->|PORT| App[Spring Boot web service]
  App -->|JDBC verify-full| DB[(Neon PostgreSQL)]
  App -->|approved project evidence over HTTPS| AI[Gemini API]
```

The Docker build runs npm ci, TypeScript, Vite cloud mode and Maven package including tests. The final non-root JRE runs the prod profile. API calls use the same origin and the UI uses `?project=...` for workspace selection. Reloading the page returns to the workspace, not a specific tab or unsaved edit. Keep one instance. Sessions are in memory, workers are per process, and updates lock one project row. Do not add replicas or a second worker.

## Local development and verification

Follow [local development](README.md) for the H2 demo and [Harbor](PILOT.md) for the Windows-only PostgreSQL lab. Neither uses the prod profile. Build the regular UI again after cloud-mode tests before packaging a local demo. Use a fresh build directory so stale assets are not included. Do not clean a target directory while the local pilot is using a JAR in it.

Run from the repository root in a **clean checkout** with Node 24, Java 21 and Maven 3.9. The Windows commands below use PowerShell.

```powershell
Set-Location frontend
npm.cmd ci
npm.cmd run build:cloud
Set-Location ../backend
mvn.cmd -B -ntp package
Set-Location ..
docker build -t ai-supportops:render-verify .
Set-Location testing
npm.cmd ci
npx.cmd playwright install chromium
node.exe cloud.mjs
```

The cloud test requires Docker Desktop on the local Linux engine, the cached postgres:17.9-bookworm image and a JDK on PATH. It uses its own disposable database, synthetic identity, temporary certificate and a loopback port. It disables Gemini. Check the [broader test guide](testing/README.md) for isolated browser workflows. A passing local fixture is not evidence of a live model request or remote deployment.

## Neon

1. Select an approved free organization and a new project and database for this application. Match the Render region when available. Never point this at an existing pilot, a populated schema or a shared database. Keep a record of the project and branch identifiers without passwords.
2. In Connect, switch off pooled connections. Use the direct hostname with port 5432, database name and a dedicated role scoped to this database. It must own the new schema or have permission to create objects there. Do not use a shared administrator. Grant access to this application only.
3. In Render set `DB_URL` to a JDBC base URL shaped like `jdbc:postgresql://HOST:5432/DATABASE`. Do not paste a provider URI, query string, user or password into this value. Supply `DB_USER` and `DB_PASSWORD` separately. The app enforces [PGJDBC verify-full](https://jdbc.postgresql.org/documentation/ssl/) with JVM trust roots, and Hikari uses zero minimum idle and at most four connections.
4. Flyway applies V1 at first startup. It refuses a populated schema without migration history. Never use clean, force a baseline or edit an applied migration. Add a new, backward-compatible numbered SQL file under `backend/src/main/resources/db/migration`. Test a restore on a separate branch before any schema change. Runtime and migration use the same restricted database owner in this pilot. Separate their permissions before real production use.
5. Verify the Flyway history, connected marker and encrypted sessions in the Neon SQL editor. These queries do not read ticket contents.

```sql
SELECT version, success FROM flyway_schema_history ORDER BY installed_rank;
SELECT environment FROM instance_mode WHERE singleton = 1;
SELECT ssl, count(*) FROM pg_stat_ssl JOIN pg_stat_activity USING (pid)
WHERE datname = current_database() AND pid <> pg_backend_pid() GROUP BY ssl;
```

## Render configuration

Authorize the GitHub app for **Sundaram04/AI-SupportOps-Platform** only. From the [Render dashboard](https://dashboard.render.com/) choose New, Blueprint and select the reviewed commit on main. Inspect [render.yaml](render.yaml) before applying. It defines one free Docker web service built from the root Dockerfile and no other resources. If a paid plan, payment method or broader GitHub permission is requested, stop. Configure automatic deployment on commit to main. The GitHub connection deploys this application only. It does not give the incident agent repository access.

| Runtime variable | Value or source |
| --- | --- |
| DB_URL, DB_USER, DB_PASSWORD | Direct JDBC base URL and separate Neon role credentials. Enter via the provider's private settings. |
| SUPPORT_ACCOUNTS | Secret, comma-separated lowercase `username:ROLE:bcryptHash` entries. Require at least one ADMIN. Supply actual user-approved bcrypt hashes only. Use a password manager, unique passwords and cost 12 or higher. No plaintext, demo credentials or local pilot accounts. |
| SUPPORT_ORG | Non-sensitive organization display name. |
| SUPPORT_MODEL | `google-genai` in the Blueprint. Use `none` only for a clearly documented AI-off deployment. |
| GEMINI_API_KEY | A new restricted [Google AI Studio](https://aistudio.google.com/apikey) key with verified free quota. Never use an exposed key or upload a .dpapi file. |
| GEMINI_MODEL | `gemini-3.5-flash-lite`. Confirm availability in the selected project. |
| PORT | Assigned by Render. Defaults to 10000 locally. Bind address is 0.0.0.0 inside the container. |
| SUPPORT_DEMO and ALLOW_LIVE_RELEASES | Both false. The production guard also forbids Harbor mode, event keys, repo allowlists and operations bridge settings. |

Use the private environment fields for all `sync: false` values. Set them before the initial deploy. No secrets go in Git, Docker arguments, build logs or Vite variables. Never log the environment. Review any Dockerfile change before approving it. Use independent roles ADMIN, SUPPORT, REQUESTER, TESTER, RELEASE and AUDITOR as needed. Account creation is operator-managed. Changes require a restart. Login processing has a shared single-instance limit of 40 requests per minute. For broader use add trusted edge rate limiting and an identity provider.

## Live acceptance

Replace HOST below with the actual assigned service host. A URL in this guide is a template until tested.

1. Check the build and release logs for Java 21 startup, a successful migration, port binding and readiness. Visit `https://HOST/healthz`. Expect 200 and UP after app readiness and a database query. A running service without database access should return 503 and DOWN.
2. Request `https://HOST/` and load the static JS and CSS. Check `/api/session` for an anonymous session with demo and harbor false. Never publish the CSRF value or cookie. Unauthenticated `/api/projects` must return 401. Verify Secure, HttpOnly, SameSite=Strict and no permissive cross-origin access.
3. Sign in with the designated admin. Create an isolated test project and grant named operator roles in Project settings. Add one verified synthetic service with a release and test support channels. Refresh. Confirm an unassigned user cannot read it.
4. Enable Gemini on that project only after checking quota and data permissions. Submit a synthetic ticket as requester. Use Suggest solution and verify the Gemini label, one counted provider call and the returned action after reload. Verify persistence by signing in again after redeploy. Check that generic provider failures hand off to support without raw errors or automated replays.
5. Verify history, assignment, manual follow-up, independent confirmation and lesson review. The production profile has no Harbor simulator. A DEV or production dispatch must remain blocked without a trusted bridge. No external alerts, live changes, automatic messages or real deployments are provided by this setup.

## Redeployment and rollback

Review, test and authorize each push to main. Watch the deploy to completion, repeat HTTPS and authenticated checks, and record the actual URL, revision and timestamp. A deployment can briefly overlap the previous instance. Avoid deploying while work is in flight. Sessions reset on restart. For a failed deploy use Render's previous successful deploy or redeploy the last verified revision, then check readiness and data. Suspend auto-deploy while resolving a bad revision. Code rollback does not undo a database migration. Restore to a separate branch for validation or ship an additive corrective migration. Never drop a database or overwrite a branch as part of rollback.

## Troubleshooting and limits

- A cold service may take a minute to wake. Persistent 503 means inspect the running revision, Neon availability, user grants, certificate chain and direct endpoint. Do not disable TLS or relax the production guard. A failed first migration on a populated database requires a new empty database or a reviewed migration plan.
- A blank UI suggests a missing Vite build or stale JAR. Rebuild the image from the repository root. Use HTTPS for secure cookies. For 401 check the account and role, for 403 refresh the CSRF session and check membership, for 429 wait one minute before another login.
- If Gemini fails, check the project opt-in, model access, free quota and key validity. A timed-out or rejected provider response is counted and routed for human review. Never paste prompt data or secrets into support logs.
- [Render Free](https://render.com/docs/free) shares monthly instance hours, sleeps after idle periods and loses local files. Scheduled work is delayed while asleep. [Neon Free](https://neon.com/pricing) caps storage, transfer and compute. Background polling and health checks can keep the database active even without ticket traffic. [Gemini quotas and pricing](https://aistudio.google.com/docs/models/gemini-3.5-flash-lite) depend on the account and region. Use synthetic data only. Keep paid billing disabled. Monitor usage and stop before limits. This environment has no uptime commitment.
