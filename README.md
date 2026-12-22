# AI SupportOps Platform

**[Open live demo](https://ai-supportops-platform.onrender.com/)** · [Preview the workflow](#workflow-preview) · [Run locally](#start-on-windows) · [Deployment guide](DEPLOYMENT.md)

AI SupportOps helps teams investigate incidents across public cloud, private cloud, DevOps, development and production support. A requester opens a ticket, support reviews the proposed fix, and separate reviewers approve DEV testing and release. After three unsuccessful proposals, the platform prepares a handoff with the evidence, attempted fixes and team contacts.

## Live demo

[Launch SupportOps](https://ai-supportops-platform.onrender.com/) · [Open Harbor Checkout](https://ai-supportops-platform.onrender.com/?project=8b743cb6-642) · [Check service health](https://ai-supportops-platform.onrender.com/healthz)

**Recruiters and evaluators can explore without registering.** On the [sign-in page](https://ai-supportops-platform.onrender.com/), select **Explore Demo Account** to fill both fields, then select **Sign in**. The card also lets you reveal or copy the current demo password. The first visit after idle time can take a minute or more while [Render wakes the service](https://render.com/docs/free).

### Try the Harbor Checkout incident

1. In **Overview**, select **Checkout returns 503 after a release** (INC-1042).
2. Review the proposed readiness change in **Solution**. The gateway checks `/obsolete` instead of the healthy `/readyz` endpoint.
3. Open **Runs** for the sample DEV result, **Approvals** for the release review and **Knowledge base** for an example of a verified fix.

The evaluator account opens a **read-only sample workspace**. All proposals and runs there are illustrative. Visitors cannot access operator projects, submit tickets, invoke Gemini or approve changes. [Try all six roles locally](#start-on-windows) for the interactive workflow.

Named operators with project access can open **Harbor Checkout - Cloud Demo** separately and review the saved Gemini response under **Tickets → INC-1042 → Solution**. That project uses Spring AI and Neon PostgreSQL. Use synthetic data only. Repository scanning, external pipeline execution and live releases are disabled on this deployment.

## Workflow preview

These screenshots come from the [local integration test](testing/README.md) with synthetic tickets and a simulated release. Select an image to see the full screen.

| Support reviews the proposed fix | A tester verifies the DEV result |
| --- | --- |
| [![Proposed change from /obsolete to /readyz with a test plan and rollback steps](testing/reports/01-proposal.png)](testing/reports/01-proposal.png) | [![DEV run reproduces the 503 and checks that checkout and a control both return 200 after the fix](testing/reports/02-dev.png)](testing/reports/02-dev.png) |

[Simulated release](testing/reports/03-release.png) · [Mobile view](testing/reports/04-mobile.png) · [Human handoff after three attempts](testing/reports/05-handoff.png) · [Flowcharts and playbook](Doc/09_Workflows/Resolution_playbook.pdf)

## How it runs

Spring Boot on Java 21 serves the React and TypeScript UI and API from one Docker service on Render. Spring AI calls Gemini from the server. Flyway manages the PostgreSQL schema. See the [architecture and deployment guide](DEPLOYMENT.md), [deployment audit](DEPLOYMENT-AUDIT.md) and [production readiness checklist](PRODUCTION-READINESS.md).

| Environment | Access | What you can try |
| --- | --- | --- |
| [Evaluator demo](https://ai-supportops-platform.onrender.com/) | Public demo login on the sign-in page | Review sample tickets, proposed changes, simulated test results, escalation and reporting |
| [Hosted operator workspace](https://ai-supportops-platform.onrender.com/) | Named cloud account | Ticket intake, Gemini advice, saved history and PostgreSQL persistence |
| [Local H2 demo](#start-on-windows) | Six built-in roles on port 8092 | Full approval workflow with local playbooks, isolated DEV checks and simulated release and rollback. No API key required. |
| [Local Harbor Checkout](PILOT.md) | Six password-protected accounts on port 8096 | Separate PostgreSQL database, optional Gemini calls and a simulated checkout service |

## Start on Windows

To start the **local H2 demo**, open PowerShell in `AI-SupportOps-Platform` and run the launcher.

```powershell
.\Start-SupportOps.ps1
```

Open [http://127.0.0.1:8092](http://127.0.0.1:8092). The first visit signs in as `support`. Use the top-right account menu to change roles. The demo password for all six accounts is `local-demo`. Keep the demo on this machine and use synthetic information only.

- The launcher searches for JDK 21, including IntelliJ's bundled runtime when it includes the compiler. Supply `-JdkHome 'C:\path\to\jdk-21'` to select a JDK.
- A first build needs Maven 3.9+, Node.js 22.12+ and npm on PATH. The launcher builds if the packaged JAR is missing. After source changes run `.\Start-SupportOps.ps1 -Build`.
- Stop with Ctrl+C in the launching terminal. The default H2 database persists in `backend/data`. For a disposable workspace use `.\Start-SupportOps.ps1 -Temporary -Port 8095`. Each run gets a fresh database.
- If a local preview is already running, open the link directly. Use a different port **and** `-Temporary` for a second demo instance.

### Manual build

Use a Java 21 shell. Build the UI first so Maven can package the compiled files with the API.

```powershell
Set-Location frontend
npm.cmd ci
npm.cmd run build
Set-Location ..\backend
mvn.cmd -B -ntp package
java -jar .\target\supportops-0.1.0.jar
```

For UI development, run `npm.cmd run dev` from `frontend` in a second terminal. Vite serves the UI on 5173 and proxies `/api` to 8092. All commands and data paths belong to this project.

## Try the full workflow locally

1. As **requester**, create a P2 ticket for **Reporting API** in **Production**. Try the title `PDF export returns 503` and describe which requests fail.
2. Select **Suggest solution**. If the problem remains, select **Still affected** and describe the result. The advice used attempt 1.
3. As **support**, open the ticket and select **Prepare change**. Inspect the proposed diff, tests, risk and rollback in **Solution**. This is attempt 2.
4. As **tester**, open **Approvals**, select the ticket and **Approve DEV test**. The local lab reproduces the synthetic failure, applies the exact allowed diff, checks the target and a control, and records a SHA-256 digest. Check **Runs**, then select **Verify DEV result** and record the manual result.
5. As **release**, inspect the evidence and select **Approve production**. The demo promotes the same digest in a simulation. A different digest is rejected. Non-production tickets go directly from verified DEV to recovery confirmation.
6. As **requester**, **Confirm resolution**. A separate reviewer can publish the draft in **Knowledge base** with evidence. **Reopen ticket** suspends related lessons and routes the issue to support.
7. As **auditor**, inspect the project history. As **admin**, use **Project settings** to configure services, teams, acknowledgements, access and the automation pause.

Allow a few seconds for background jobs and screen refreshes. **INC-1042** is a ready-made production incident. The seeded tickets use the same deadlines as new tickets, so older ones can move to human support.

### Exercise failures

| Scenario | Expected result |
| --- | --- |
| Fail advice, then reject two distinct changes as tester | Three attempts used. **Handoff required** includes the primary group, backup, deadline, initial findings, attempts and run history. A fourth proposal is blocked. |
| Include `[fail-dev]` in a demo ticket title | The fixture control fails. Production approval remains unavailable. |
| Include `[fail-prod]` in a demo ticket title | A failed simulated canary requests rollback. A person must verify recovery. |
| Enter a P1 incident or report a recognised security incident | Immediate escalation without spending an AI attempt. |
| Pick **Ask for human help** | Stop the automation early. Copy the handoff for the named team. Support can accept it and record a manual fix for confirmation. |

A proposal consumes one of three slots when offered. A rejection or failure keeps the slot. Testing, approval and rollback do not consume additional attempts. Successful attempt 3 can close normally. One advice step and two change fixtures are available in the local playbooks. The workflow escalates early if no distinct remedy is available. The application prepares a handoff for the user and tracks acknowledgement in the UI. It sends no external messages.

## Local Harbor Checkout with Gemini

On a configured Windows pilot, open [Harbor Checkout](http://127.0.0.1:8096/?project=harbor-checkout). Select `pilot.requester` in [Pilot-Logins.cmd](Pilot-Logins.cmd) and on the sign-in screen. Open the local **INC-1042** or create a fresh **Checkout 503** scenario. Follow the prompts to change roles with the same ticket open.

The local and hosted projects have separate accounts and data, even when ticket numbers match. Only Harbor Checkout can send ticket information to Gemini on the local pilot. Use synthetic data. DEV, release and rollback run on an in-memory fixture. The [pilot instructions](PILOT.md) cover setup, role transitions and key replacement.

## Implementation by delivery stage

| Stage | Working implementation | Boundary |
| --- | --- | --- |
| 1. Ownership | Project membership, six roles, service directory, primary and backup routes | Demo contacts are examples. Connected accounts use operator-provided bcrypt hashes. |
| 2. Ticketing | Intake, search, list and board, notes, duplicate links, deadlines, assignment, audit and analytics | One organisation per server. Ticket updates lock a project row. |
| 3. Advice | Classification, evidence, read-only GitHub polling and push notifications, local playbooks and Spring AI / Gemini | Suggestions are user-initiated. The repository index has file and size limits. |
| 4. Learning | Confirmed repairs become reviewable lessons. Compatible cases can reuse approved lessons for 90 days. Reopening suspends them. | Retrieval is scoped to project, service, release and terms. Model weights are unchanged. |
| 5. DEV | Reviewer approval, isolated fixture tests, pipeline jobs and manual verification | Real builds require an approved operations bridge. Arbitrary generated code never runs in the web server. |
| 6. Release | Separate release reviewer, digest check, canary failure, rollback and human reconciliation | The default target is simulated. Live releases are disabled. |
| 7. Expansion | AWS, Azure, GCP and Alertmanager event ingestion, GitHub indexing, HTTPS observation and execution client | Real infrastructure, provider forwarding, a trusted pipeline endpoint and an authorised pilot remain deployment work. |

## End-to-end testing project

Review the [local integration results](testing/reports/offline.json) and [live Gemini test results](testing/reports/gemini.json) on GitHub. For the interactive report, open [testing/reports/index.html](testing/reports/index.html) in a browser after cloning the repository. The [testing guide](testing/README.md) explains the checkout scenario, approval and rollback tests, PostgreSQL persistence, separate live Gemini run and how to reproduce them. The automated release target is a loopback simulator.

## Verification

From `backend`, `mvn.cmd test` runs the workflow and connector tests with in-memory databases. The Google client wiring test uses a placeholder key and makes no model request.

For the end-to-end API suite, run a disposable server from the project root.

```powershell
.\Start-SupportOps.ps1 -Temporary -Port 8095
```

Then in another terminal from the project root run the following commands. The tests create tickets and refuse a server that reports connected mode.

```powershell
Set-Location frontend
$env:SUPPORT_TEST_PORT = '8095'
npm.cmd test
```

## Project map

- [Design documents](Doc/README.md) include the [offline workflow guide](Doc/12_Interactive_Reference/index.html), architecture and screen references. The React workspace uses Azure-DevOps-Research as a design reference.
- [Java 21 and Spring Boot API](backend/src/main/java/io/supportops) contains the workflow, model adapter, learning, indexing, provider ingestion, security and job worker.
- [React and TypeScript UI](frontend/src) contains the workspace, queue, ticket detail, approvals and project views.
- [SQL schema](backend/src/main/resources/schema.sql) and [server defaults](backend/src/main/resources/application.properties) support local H2 and a separately configured PostgreSQL database.
- [Render Blueprint](render.yaml), [Dockerfile](Dockerfile), [production profile](backend/src/main/resources/application-prod.properties) and [Flyway migrations](backend/src/main/resources/db/migration) define the hosted deployment.
- [Implementation tests](backend/src/test/java/io/supportops) and [HTTP tests](frontend/test/workflow.test.mjs) cover the automated scenarios. The earlier [acceptance workbook](Doc/04_Organisation_Settings/Routing_and_acceptance.xlsx) is a separate manual test plan.
- [Operations guide](OPERATIONS.md) explains the event and pipeline contracts, configuration, limits and remaining production checks.

The existing GitHub projects are reference material only. Both original repository names are blocked from the runtime indexer. This project has no GitHub write integration and requires no edits to the references.

## License

Copyright (c) 2026 Sundaram Pandey

AI-SupportOps-Platform is licensed under the [Apache License, Version 2.0](LICENSE).
