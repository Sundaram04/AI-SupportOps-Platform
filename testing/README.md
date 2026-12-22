# Harbor checkout test project

[Open the interactive test report](reports/index.html) · [JUnit results](reports/junit.xml) · [Gemini run](reports/gemini.json) · [Local run](reports/offline.json)

This project exercises the packaged SupportOps app using a checkout incident, a disposable PostgreSQL database, Spring AI, a local HTTPS pipeline and Chromium. It creates a new project through the application's REST API for every run. The runner removes the test JVM, database, temporary credentials and certificate after the run. The evidence in `reports` is retained. No changes are required in the pilot or either reference repository.

## Persistent pilot check

For the isolated hosted profile, follow the [Docker test steps](../DEPLOYMENT.md#local-development-and-verification). The [cloud suite](cloud.mjs) runs [evaluator checks](evaluator.mjs) against an ephemeral loopback service. Chromium tests the login card at four viewport widths, copy and reveal controls, two independent sessions, sample data, denied operator routes and logout. The suite checks the hash format in PostgreSQL, password rotation on restart and preservation of operator records. It never uses the deployed login.

The saved report covers the disposable environments described below. To exercise the separate PostgreSQL pilot, run `.\Pilot.ps1 -Action CheckHarbor` from the project root. This optional [browser check](pilot.mjs) signs into the local pilot, creates a real sample in its database and requests two Gemini responses. It uses the local simulator, confirms the resolution and leaves the closed sample in the project. No keys, passwords or browser storage are saved by the check.

## Incident and acceptance criteria

A gateway returns HTTP 503 for checkout after a deployment. Its only readiness setting points to `/obsolete`. The telemetry and synthetic report show that `/readyz` is healthy and that the last working release used it. No real customer, repository or infrastructure data is provided.

1. A requester reports the problem. An initial suggestion consumes one attempt. The requester says the problem continues.
2. Support prepares a change. A reviewer inspects the proposed diff and validation plan. Stale approvals and approvals by the wrong roles must fail.
3. The isolated DEV bridge accepts only one known file, a single one-line unified diff and the exact expected before and after values. The bridge never executes model-generated commands or writes arbitrary project files. The mini-service in [gateway.mjs](fixtures/gateway.mjs) reproduces a 503 and checks that the patch produces 200 for checkout and a separate health control.
4. A tester records validation. A release reviewer approves the SHA-256 digest of the tested setting. A wrong digest is rejected. The local release simulator checks the digest again before promotion.
5. The requester confirms recovery. A different reviewer publishes the lesson. Reopening the ticket suspends it and preserves the attempt counter.

The main workflow is repeated in two environments. **Live Gemini** uses a real Google API request for advice and another for the change through the app's Spring AI integration. **Local integration** sends the Google SDK to an isolated HTTPS response fixture with a dummy key. A separate browser scenario repeats the user journey in the local run with distinct Chromium sessions. Approval actions are automated test actions. The production stage exists only inside the loopback simulator.

## Test coverage

| Suite | Behaviours checked |
| --- | --- |
| Java | Domain state transitions, concurrent updates, knowledge eligibility, deadlines, rollback, sensitive cases, webhook parsing and GitHub reads from synthetic fixtures |
| Demo API | Authentication, approval boundaries, recovery, three-attempt handoff and requester isolation against a fresh H2 demo |
| Live Gemini | Actual provider integration on synthetic text, advice, patch preparation, in-memory verification, simulated promotion, lesson lifecycle and cleanup |
| Local integration | Five service domains, escalation, project membership, CSRF, redaction, duplicates, role boundaries, model budgets, malformed output, stale releases, interrupted jobs, canary recovery, asynchronous results, PostgreSQL restart and authenticated alert replay |
| Browser | Role-specific desktop journey, queue and board, approval dialogs, handoff, audit, confirmation and a 390-pixel mobile viewport |

No live GitHub scan, cloud account, email, chat, DEV deployment or production change is part of this run. These tests cover one controlled patch shape. They do not measure the accuracy of other Gemini responses, production throughput or recovery from a real outage. The local target emulates response codes in process. The API, authentication, databases, browser and HTTPS bridge exchange real requests.

## Run on this Windows PC

Use JDK 21, Maven, Node.js 22.12+ and Docker Desktop's local Linux engine. The harness expects the cached `postgres:17.9-bookworm` image, the Spring Security crypto and Commons Logging Maven dependencies used by the pilot, and a Chromium installation for Playwright 1.60. It refuses remote Docker contexts. Docker runs a unique, temporary PostgreSQL container on a random loopback port with a disposable database user. Set `JAVA_HOME` to JDK 21 or use the installed IntelliJ JDK.

From the AI-SupportOps-Platform project root, build the app and run the local suites. Stop at any failing command. The app does not need to be left running.

```powershell
Set-Location frontend
npm.cmd ci
npm.cmd run build
Set-Location ..\backend
mvn.cmd -B -ntp package
Set-Location ..\testing
npm.cmd ci
npm.cmd run test:demo
npm.cmd test
npm.cmd run report
```

If browser binaries are missing on another PC, install them from `testing` with `npx.cmd playwright install chromium`. To prepare a missing local image, run `docker pull postgres:17.9-bookworm`. The harness never pulls an image automatically. Network access may be needed for dependency installation.

### Optional live model check

Run these commands from `testing` only when you intend to use Gemini quota. Enter a fresh test credential in the masked prompt. The wrapper passes it to the test process in memory. The live test requests one suggestion and one patch. Repeating a run can incur additional provider usage.

```powershell
.\Run-Gemini.ps1 -Model gemini-3.5-flash-lite
npm.cmd run report
```

The reporter reads the latest local and live JSON files, the last demo output, and the Java Surefire XML. **Running the offline suite does not refresh the Gemini result.** Check the UTC timestamps in the JSON files and report. A failing test sets a nonzero exit status. The exported JUnit report contains individual cases, including infrastructure startup and cleanup checks. The counts represent test executions, including overlap between suites.

## Files and boundaries

- [setup.mjs](setup.mjs) provisions PostgreSQL, test identities, a one-day TLS certificate and a fresh Spring Boot process. Only transient test processes have the simulated release switch enabled. The bridge always resolves to the test server bound to 127.0.0.1.
- [api.mjs](api.mjs) creates the workspace and seven service routes, opens sessions and validates the CSRF-protected API. The additional excluded account exercises project isolation.
- [lab.mjs](lab.mjs) implements the observer, pipeline, asynchronous polling and offline model response server. [The fixture configuration](fixtures/config/gateway.properties) remains unchanged on disk.
- [run.mjs](run.mjs), [matrix.mjs](matrix.mjs) and [browser.mjs](browser.mjs) execute the main workflow, failures and user journeys.
- [report.mjs](report.mjs) generates an offline, searchable HTML page and JUnit XML. Keep the report folder together so local image and evidence links work.

### Findings from the first runs

The first live patch contained the intended change but failed the test bridge's hunk-header check. The bridge blocked promotion. The proposal instructions now request a complete numeric unified-diff hunk. The new test run passed without relaxing the bridge validation. The local response fixture also needed a complete response envelope and headers. The application now masks the newer Gemini key pattern and logs only exception types on model failures.

A later review identified a duplicate-attempt gap. The same diff with a rewritten explanation could consume another slot. The app now compares patch lines as well as descriptions. The local regression suite exercises both identical patches and genuinely different proposals. The live run preceded this duplicate-only guard and was not repeated after it. It contains a single change following the advice step.
