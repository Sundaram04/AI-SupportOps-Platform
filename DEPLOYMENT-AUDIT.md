# Pre-deployment audit

Baseline `b102e32` on main, 22 December 2026. This records the state before cloud changes. See [deployment instructions](DEPLOYMENT.md) for the resulting configuration.

## Architecture and scope

- The Java 21 Maven module uses Spring Boot 4.1.1 with MVC, Spring Security, JDBC, Jackson and Spring AI 2.0.1. Maven copies the prebuilt Vite output into the JAR. React 19 and TypeScript use relative /api paths, query parameters for project selection and in-memory tabs. Vite's loopback proxy applies only to development. There is no separate frontend environment file or path router.
- H2 and a loopback demo with shared credentials are the defaults. A separate Windows launcher provisions a Docker PostgreSQL pilot. It decrypts local Windows credentials for the child process. Its Harbor fixture is deliberately restricted to loopback. Neither the data nor credentials should migrate to a public service.
- Connected mode authenticates named accounts against bcrypt hashes. Sessions reside in one JVM. Project membership and ticket roles are enforced by the server. Ticket transitions, model budgets, history and job decisions are persisted. Each mutation locks and rewrites one project JSON record. Some model calls hold that lock. Workers poll the database every few seconds. Scheduled deadlines and jobs pause during service sleep.
- Source reads require a repository allowlist. Inbound hooks use separate signatures. External DEV and release work needs a trusted operations bridge. No such integration is in scope here. Only the isolated labs simulate releases. A new connected database starts without any workspaces.
- The existing tests cover H2 domain logic, connected wiring, browser workflows and a disposable PostgreSQL stack with a loopback provider. Archived evidence predates deployment. Live Gemini tests require a separately authorized key.

## Findings and required changes

| Area | Blocker or exposure | Decision |
| --- | --- | --- |
| Hosting | Windows launchers, no Linux build definition, loopback binding. PORT is already supported. | Build assets first, package once and run one non-root Java 21 service on 0.0.0.0. |
| Data | Ephemeral disk cannot hold H2. SQL init runs on every startup. No migration history, explicit TLS verification or cloud pool limits. | Dedicated empty Neon database, verified TLS, bounded pool and versioned migrations. Refuse automatic adoption of populated schemas. |
| Access | Public hosting cannot rely on the demo, pilot role picker or shared passwords. POSTs use CSRF except signed webhooks. No permissive CORS needed. | Enforce connected-only startup, secure host-only cookies, named accounts, login throttling and inactive external integrations. Keep public diagnostics minimal. |
| Reliability | No public database readiness probe. Concurrent instances could duplicate worker activity. Active polling may consume Neon compute. | Check readiness against PostgreSQL, retain one instance, reduce idle work and document free-tier sleep and recovery. |
| AI | Older model default, timeouts and invalid responses can cause an unexplained handoff. The local key is bound to Windows. | Use an explicit supported model, server-only key, opt-in per project, bounded provider calls and safe handoff messages. Never send real incident data during tests. |
| Secrets | Public source, local reports and build caches must be excluded from the image context. Demo login literals are present in the local UI bundle. | Restrict Docker input, exclude demo sign-in code in cloud builds, validate configuration and scan artifacts. Never reuse a key disclosed in chat. |

## External prerequisites and cost

GitHub main publication requires the owner's push authorization. Render needs repository access and a free workspace. Neon needs a free project with a dedicated database, a direct endpoint and PostgreSQL credentials. The operator must supply independently provisioned named login hashes and a restricted Gemini key from a project confirmed eligible for free usage. No billing changes, real releases, live operational credentials or customer data are authorized.

Target incremental cost is $0 within allowances. [Render Free](https://render.com/docs/free) sleeps after 15 minutes of idle traffic, has an ephemeral filesystem and shares 750 instance hours per month across a workspace. [Neon Free](https://neon.com/pricing) limits compute, storage and transfer. Continuous polling can exhaust its compute allocation. [Gemini 3.5 Flash-Lite](https://aistudio.google.com/docs/models/gemini-3.5-flash-lite) has a free tier subject to project availability and quotas. Verify the account's actual plan before use. Treat this as a public pilot. SSO, MFA, retention policy, restore drills, load testing, durable sessions and independent operational oversight remain enterprise readiness work.

## Deployment sequence

1. Add a dedicated production profile, migration and readiness check. Retain local H2 and Harbor defaults.
2. Create a [multi-stage Docker build for Render's Java runtime](https://render.com/docs/docker) and a one-service Blueprint.
3. Exercise the build, existing tests, isolated PostgreSQL initialization and restart, authorization, response redaction, browser and artifact checks. Test Gemini only with authorized credentials.
4. After the GitHub push is approved, connect the exact tested revision, provision a free database and configure runtime secrets through the providers. Never copy local pilot data.
5. Monitor the first deploy and verify HTTPS, database writes across restart, authenticated UI/API, a synthetic AI response and the absence of live operations. Record actual evidence separately from planned checks.

## Follow-up review of local revision `f32e0ad`

GitHub main is still at `b102e32`. The three local commits implement the initial plan. This review found these remaining issues before publication.

- Connected login parsing currently checks only the hash length and prefix. Malformed, duplicated or weak account definitions can reach database initialization or leave the operator unable to sign in. Validate the production account list before migration and test the failure cases without printing hashes.
- The production image uses moving base tags. Record the actual image digests used by the verified build. Repeat the build and acceptance suite when refreshing them.
- The production test currently uses PostgreSQL's administrative role. Repeat it with a dedicated non-superuser database owner. Verify that unassigned users, inbound hooks and live operations are blocked in the prod profile itself.
- The frontend workflow test expects an existing demo by default. Running it directly fails on a clean host. Use the isolated test launcher to create a disposable server and avoid pointing tests at existing records.
- Neither an image build nor a disposable database proves remote connectivity. Verify the public service separately after the push, account sign-ins and runtime secret configuration.
