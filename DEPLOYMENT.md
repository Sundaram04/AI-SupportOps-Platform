# AI SupportOps on Render and Neon

This public HTTPS pilot supports named operators and an isolated evaluator preview. Do not connect customer systems, the existing local pilot database or either reference repository. Review the [initial audit](DEPLOYMENT-AUDIT.md) and [production checklist](PRODUCTION-READINESS.md).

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

The Docker build runs npm ci, TypeScript, Vite cloud mode and Maven package including tests. The final non-root JRE runs the prod profile. API calls use the same origin and the UI uses `?project=...` for workspace selection. Reloading the page returns to the workspace. Tabs and unsaved edits reset. Keep one instance. Sessions are in memory, workers are per process, and updates lock one project row. Do not add replicas or a second worker.

All three base images are pinned by digest. Review upstream Node, Maven and Eclipse Temurin security releases, update the corresponding digest with its tag and repeat the build and tests below before publishing an update.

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
npm.cmd run test:demo
npm.cmd test
node.exe cloud.mjs
```

The Windows harness requires Docker Desktop on the local Linux engine, the cached `postgres:17.9-bookworm` image and JDK 21 on PATH. The demo launcher provides a disposable API on a random loopback port for the frontend tests. Calling `npm test` directly in frontend expects an already running demo on port 8092. Run these suites in a disposable copy because they regenerate files in testing/reports.

The cloud test uses a non-superuser owner of a temporary TLS database, two synthetic identities, a temporary certificate and a loopback port. It checks the production image, login and project isolation, blocked inbound events, persistence across restart, and a database outage. It disables Gemini. The [broader test suite](testing/README.md) uses a local response fixture unless explicitly run with an authorized live key. Record live model and public deployment results separately.

## Neon

1. Select an approved free organization and a new project and database for this application. Match the Render region when available. Never point this at an existing pilot, a populated schema or a shared database. Keep a record of the project and branch identifiers without passwords.
2. In Connect, switch off pooled connections. Use the direct hostname with port 5432, database name and a dedicated role scoped to this database. It must own the new schema or have permission to create objects there. Do not use a shared administrator. Grant access to this application only.
3. In Render set `DB_URL` to a JDBC base URL shaped like `jdbc:postgresql://HOST:5432/DATABASE`. Do not paste a provider URI, query string, user or password into this value. Supply `DB_USER` and `DB_PASSWORD` separately. The app enforces [PGJDBC verify-full](https://jdbc.postgresql.org/documentation/ssl/) with JVM trust roots, and Hikari uses zero minimum idle and at most four connections.
4. Flyway applies V1 for workspaces and V2 for the isolated evaluator account. An existing V1 database receives only the new table. Flyway refuses a populated schema without migration history. Never use clean, force a baseline or edit an applied migration. Add a new, backward-compatible numbered SQL file under `backend/src/main/resources/db/migration`. Test a restore on a separate branch before any schema change. Runtime and migration use the same restricted database owner in this pilot. Separate their permissions before real production use.
5. Verify the Flyway history, connected marker and encrypted database connections in the Neon SQL editor. These queries do not read ticket contents. Web sessions are in JVM memory.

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
| SUPPORT_EVALUATOR_ENABLED | The Render Blueprint opts in with `true`. Otherwise off by default. Only the production profile can create this preview. Reserve the username `evaluator` and keep it out of SUPPORT_ACCOUNTS. |

Use the private environment fields for all `sync: false` values. Set them before the initial deploy. No secrets go in Git, Docker arguments, build logs or Vite variables. Never log the environment. Review any Dockerfile change before approving it. Use independent roles ADMIN, SUPPORT, REQUESTER, TESTER, RELEASE and AUDITOR as needed. Account creation is operator-managed. Enter the complete bcrypt strings including dollar signs. Duplicate usernames, malformed hashes, cost below 12 and a missing administrator stop production startup before migrations. Changes require a restart. Login processing has a shared single-instance limit of 40 requests per minute. For broader use add trusted edge rate limiting and an identity provider.

## Evaluator access

The evaluator preview is independent of the loopback demo. On the hosted login page, select **Explore Demo Account**, then **Sign in**. The first click fills the ordinary form. Authentication still requires Spring Security, a valid CSRF token and the current password. Each browser gets its own session.

On each enabled startup the single instance generates a new public password and stores a cost-12 bcrypt hash in `evaluator_account`. The display value stays in server memory and is returned only in the anonymous session response. Anyone can retrieve it from the sign-in card. Never use it for any other account. After a restart, reload an old sign-in page to get the new value.

The evaluator has the AUDITOR role and can read only the synthetic preview at `GET /api/evaluator`. It has no workspace authority, membership or access to operator tickets, repository data, model calls or pipeline jobs. The sample incidents are built from fixed examples. Preview changes are never written to PostgreSQL. The existing global login limit applies to evaluator and operator sign-ins together.

To turn the preview off, set `SUPPORT_EVALUATOR_ENABLED` to `false` in the Blueprint and redeploy. Startup then skips the evaluator login entirely. Keep V2 in place. Never enable `SUPPORT_DEMO` in production.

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
