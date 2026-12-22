# AI SupportOps Platform

For the public pilot, see the [deployment audit](DEPLOYMENT-AUDIT.md) and [Render and Neon guide](DEPLOYMENT.md). The cloud profile serves the UI and API from one Java 21 process. Local credentials and Harbor fixtures stay on this PC.

Raise a ticket, investigate the affected service, review a proposed fix and track it through DEV and production approval. The application covers public cloud, private cloud, DevOps, development and production support. Its React workspace uses the local Azure-DevOps-Research navigation and layout as a design reference.

**H2 demo.** The default application runs on loopback with synthetic incidents and local playbooks. DEV checks run on isolated configuration fixtures. Production, health checks and rollback are simulated. No credentials, repositories or cloud accounts are needed to try it.

[Workflow guide](Doc/12_Interactive_Reference/index.html) · [Flowcharts and playbook](Doc/09_Workflows/Resolution_playbook.pdf) · [Connected setup](OPERATIONS.md) · [Design documents](Doc/README.md)

## Harbor Checkout with Gemini

Open [Harbor Checkout](http://127.0.0.1:8096/?project=harbor-checkout) on the configured pilot PC. Select `pilot.requester` in [Pilot-Logins.cmd](Pilot-Logins.cmd) and in the sign-in screen. Open **INC-1042** or create a fresh **Checkout 503** scenario. Follow the prompts to change roles with the same ticket open.

Only Harbor Checkout can send ticket information to Gemini on this pilot. Use synthetic data. DEV, release and rollback run on an in-memory fixture. The [pilot instructions](PILOT.md) cover setup, role transitions and key replacement.

## Local PostgreSQL instance

The [separate PostgreSQL pilot](PILOT.md) uses six password-protected accounts on [port 8096](http://127.0.0.1:8096/). Open the [production readiness checklist](PRODUCTION-READINESS.md) for provider access requirements and launch blockers. The instructions below are for the original H2 demo.

## Start on Windows

Open PowerShell in `AI-SupportOps-Platform` and run the launcher.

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

## Try the full workflow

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

Open the [interactive test report](testing/reports/index.html) to view the local and live model results, browser screenshots and artifact checks. The [testing guide](testing/README.md) explains the checkout scenario, approval and rollback tests, PostgreSQL persistence, separate live Gemini run and how to reproduce them. The automated release target is a loopback simulator.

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

- [Java 21 and Spring Boot API](backend/src/main/java/io/supportops) contains the workflow, model adapter, learning, indexing, provider ingestion, security and job worker.
- [React and TypeScript UI](frontend/src) contains the workspace, queue, ticket detail, approvals and project views.
- [SQL schema](backend/src/main/resources/schema.sql) and [server defaults](backend/src/main/resources/application.properties) support local H2 and a separately configured PostgreSQL database.
- [Implementation tests](backend/src/test/java/io/supportops) and [HTTP tests](frontend/test/workflow.test.mjs) cover the automated scenarios. The earlier [acceptance workbook](Doc/04_Organisation_Settings/Routing_and_acceptance.xlsx) is a separate manual test plan.
- [Operations guide](OPERATIONS.md) explains the event and pipeline contracts, configuration, limits and remaining production checks.

The existing GitHub projects are reference material only. Both original repository names are blocked from the runtime indexer. This project has no GitHub write integration and requires no edits to the references.

## License

Copyright (c) 2026 Sundaram Pandey

AI-SupportOps-Platform is licensed under the [Apache License, Version 2.0](LICENSE).
