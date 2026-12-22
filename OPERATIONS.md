# Connected pilot guide

For Render use the [prod profile and cloud deployment guide](DEPLOYMENT.md). The standalone settings below also support separately authorized integrations. The Render profile rejects external operations, repository scanning and live releases.

For this PC, use the [local PostgreSQL guide](PILOT.md). Review the [production readiness checklist](PRODUCTION-READINESS.md) before enabling external integrations. The local pilot ignores inherited provider credentials and uses its own encrypted Gemini key for Harbor Checkout only.

Start with the [local workflow](README.md). Use a separately authorised, non-production service and synthetic telemetry to exercise the integration contracts. The application includes the client for an operations bridge. Your organisation supplies the trusted bridge, DEV runner and deployment pipeline. No cloud, source control, messaging or model credential is bundled.

## Configuration

Pass settings through a protected service environment. The launcher reads inherited variables. It does not load a `.env` file. Never put secrets in source, a screenshot, a ticket or this guide.

| Setting | Purpose |
| --- | --- |
| `SUPPORT_DEMO` | Defaults to `true`. Use `false` with a separate database and named operator accounts. Database mode is recorded to prevent accidental reuse between modes. |
| `SUPPORT_BIND`, `PORT` | Default `127.0.0.1` and `8092`. The launcher accepts `-Port`. Keep the service on loopback behind a controlled HTTPS gateway. |
| `SUPPORT_ORG` | Organisation label. Operate separate instances for distinct organisational trust boundaries. |
| `DB_URL`, `DB_USER`, `DB_PASSWORD` | Use a dedicated PostgreSQL database in connected mode, e.g. `jdbc:postgresql://db.example.invalid:5432/supportops`. The application initialises its schema on startup. H2 under OneDrive is for synthetic local data only. |
| `SUPPORT_ACCOUNTS` | Comma-separated `username:ROLE:bcryptHash` entries. Use lowercase account IDs, a 60-character bcrypt hash without a prefix wrapper and at least one `ADMIN`. Roles are `ADMIN`, `REQUESTER`, `SUPPORT`, `TESTER`, `RELEASE` or `AUDITOR`. Accounts load at startup. |
| `SUPPORT_MODEL`, `GEMINI_API_KEY`, `GEMINI_MODEL` | Model access defaults to `none`. For an approved project use `google-genai`, a provisioned key and an available model ID. The configured model name defaults to `gemini-3.5-flash-lite`. Specify it explicitly in prod and enable access separately per project. [Spring AI integration](https://docs.spring.io/spring-ai/reference/integrations/models/google-genai/chat.html) |
| `SUPPORT_REPOSITORIES`, `GITHUB_READ_TOKEN` | Comma-separated `projectId=owner/repository` pairs and a token restricted to repository content reads. Match casing exactly. No token is required for permitted public sources. |
| `SCAN_INTERVAL_MS` | Delay after the full refresh finishes. Default 300000 ms. |
| `SUPPORT_EVENT_KEYS` | JSON mapping for the authenticated inbound endpoints below. Disabled in demo. |
| `OPS_BRIDGE_URL`, `OPS_BRIDGE_TOKEN` | Fixed HTTPS base URL without a trailing slash and a bearer token for the organisation's pipeline gateway. Disabled in demo. |
| `ALLOW_LIVE_RELEASES` | Defaults to `false`. Keep it disabled during DEV onboarding. A live target requires the gateway, verified route, fresh release evidence and an independent approval. |

1. Start connected mode without live permissions. Sign in as an administrator and create a project from the project selector. Record the generated project ID.
2. In **Project settings**, grant only the required memberships. Add a service, provider, release, primary team, channel, backup and acknowledgement window. Use internal channel references. The application masks email-like strings.
3. Verify both contacts before checking the route checkbox. Set up dedicated services named `Incident response` for critical cases, `Security response` for sensitive incidents and `Project support` as the general fallback. Missing routes are flagged for human handling. Verify on-call coverage separately.
4. Add an approved repository to the server allowlist, restart, then map that repository and its branch on the service. Check **Repositories** and **Environments** after **Sync now**. Leave the GitHub references excluded.
5. Review data handling before enabling Gemini. Requests may include the ticket title, description, service evidence, matching excerpts, earlier attempts, feedback and a reviewed lesson. Pattern-based masking can miss sensitive material. Connect only sources approved for this processing. A model timeout, invalid result or exhausted budget hands the case to a person. Without project model access, connected mode offers local advice and routes change requests to a human.
6. Integrate the pipeline in an isolated DEV environment. Test denial, rollback and unknown-result handling before a live pilot. Keep production authority outside the application.

### Coverage and retention

A scan reads one configured branch at a commit, reuses unchanged files and fetches at most 100 new blobs per pass. The next pass continues the same revision when **Indexing** is shown. File selection includes Java, Kotlin, TypeScript, JavaScript, Python, Go, C#, Markdown, Terraform, YAML and SQL. It excludes common secret paths, generated content, dependencies and files over 80,000 bytes. A service stores at most 2,000 files and 30,000 cleaned characters per file. Truncated trees, large files or the file ceiling may leave partial coverage. A failed scan clears its cached index. A changed mapping clears the previous source cache.

Retrieval uses a term overlap score and at most three files with five matching lines each. Evidence older than 30 minutes is excluded from new source retrieval. Existing ticket evidence can retain excerpts. Reviewed resolutions expire from retrieval after 90 days. Expiry does not delete stored records. Define and test retention, deletion, backup and access controls for the database, event fingerprints, ticket text and activity records before onboarding real data.

## Inbound events

Configure one entry per source and route. The following JSON is illustrative. Replace every value, including the example credential, in the protected service environment.

```json
{
  "edge-alerts": {
    "project": "your-project",
    "service": "Edge",
    "kind": "alertmanager",
    "environment": "Production",
    "key": "replace-with-a-unique-random-secret-of-at-least-32-characters"
  }
}
```

Send JSON to `POST /api/inbound/edge-alerts`. A valid request returns 202. Bodies are limited to 512,000 bytes. The endpoint fixes the project, service and environment. An exact body replay on that endpoint is ignored. A monitoring incident correlates by service, environment and title. A recovery signal adds an observation. A person confirms closure.

| Kind | Expected event and authentication |
| --- | --- |
| `github` | Branch push with `repository.full_name` and `ref`. Verify the [GitHub signature](https://docs.github.com/en/webhooks/using-webhooks/validating-webhook-deliveries) over raw bytes via `X-Hub-Signature-256`. A matching event requests a refresh. Polling works without a webhook. |
| `aws` | [CloudWatch alarm state change](https://docs.aws.amazon.com/AmazonCloudWatch/latest/monitoring/cloudwatch-and-eventbridge.html) with `detail.alarmName` and `detail.state.value` of ALARM or OK. |
| `azure` | [Azure Monitor common schema](https://learn.microsoft.com/en-us/azure/azure-monitor/alerts/alerts-common-schema) with `data.essentials.alertRule` and `monitorCondition`. Sev0 is critical. |
| `gcp` | [Cloud Monitoring](https://docs.cloud.google.com/monitoring/alerts/using-channels-api) incident with `policy_name` and `state` of open or closed. |
| `alertmanager` | [Alertmanager](https://prometheus.io/docs/alerting/latest/configuration/) grouped webhook with `commonLabels.alertname`, `status` and optional `commonAnnotations.summary`. Use a critical severity for immediate handoff. |

Monitoring endpoints require `Authorization: Bearer <endpoint key>`. Use a verified forwarding service where the provider cannot supply this header directly. Set a distinct secret for each endpoint. Do not configure hooks on the two reference repositories.

## Operations bridge

The [client](backend/src/main/java/io/supportops/Integrations.java) sends HTTPS requests with `Authorization: Bearer <OPS_BRIDGE_TOKEN>`. Responses use JSON. The bridge is a separate trusted service with a server-side mapping of project and service to an approved target and pipeline. Keep all execution credentials there. The model cannot choose a URL, repository, pipeline or credential.

### Observe a service

`POST /observe` receives `project`, `service` and `provider` strings. Return `observedAt` as UTC epoch milliseconds, `release` as a stable nonempty baseline identifier and a short sanitised `summary`. A missing reading, an observation over 15 minutes old or a baseline change blocks new dispatch. The deployed release stored against a ticket must match the observed service release when a job is queued.

### Run an approved operation

`POST /run` receives `project`, `service`, `provider`, `ticket`, `verifiedBy`, `job` and `candidate`. See [Domain.java](backend/src/main/java/io/supportops/Domain.java) for the complete serialised Run and Attempt records. The bridge should validate the following items independently.

- `job.id` is the unique idempotency key. Bind it to the payload and target before dispatch. Return the original operation on a duplicate request.
- `job.stage` is `DEV`, `Production` or `Rollback`. Check `job.base`, `job.attempt`, `job.actor`, the author, approval identities and times. Reject stale, changed or unverifiable requests.
- For DEV, review `candidate.diff` as untrusted text. Validate file paths and policy, apply the reviewed change to an isolated disposable checkout of the verified baseline and run approved tests. Keep model text out of command lines. Store the exact built artifact with provenance.
- For Production, require an independent release reviewer, DEV verification and an exact match to the stored digest. Promote the tested artifact once. Enforce a staged rollout, observation window, stop thresholds and recovery plan inside the pipeline.
- For Rollback, recover the recorded previous release for that particular rollout. The returned `artifact` identifies the **candidate being rolled back**. Record the actual restored version and health in `detail` and the next observation.

### Result and reconciliation

Acknowledge within the client's 20-second request timeout. Long operations return `{"runId":"<job.id>","state":"Running"}`. SupportOps asks `GET /runs/{job.id}` for an update roughly every 15 seconds. The polling endpoint returns the same result schema. Dispatch is never replayed by the poller.

```json
{
  "runId": "the-original-job-uuid",
  "state": "Passed",
  "artifact": "sha256:0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef",
  "verified": true,
  "detail": "Reproduction passed, regression suite passed, artifact retained."
}
```

Use `Failed` and a nonempty `detail` for a known failure. A failed production run requests rollback when still authorised. A timeout on initial dispatch, a mismatched result or a missing final status after one hour requires operator reconciliation. Compare the stored run ID with the provider before taking action. Pausing prevents new dispatch and background indexing. It cannot stop an already running external job.

## Before production

- Verify OAuth or SSO requirements, account provisioning, gateway TLS, secure session cookies, rate limits and access reviews. The pilot currently uses local accounts and server sessions.
- Run the manual [acceptance cases](Doc/13_Research_Handoff/Acceptance_cases.md) against a dedicated PostgreSQL instance and an isolated pipeline. Verify logs, alerts, model data policy, access revocation, backup restoration and manual takeover.
- Establish approved provider mappings, service-specific monitoring thresholds, rollback tests, a data retention schedule and external audit storage. Audit history in this UI returns the latest 500 project events.
- Use a single application instance for the pilot. Project data is serialised as one locked record with a separate event log and file cache. Validate throughput and migrate to finer-grained persistence before scaling.
- The current release has automated local tests. It has no live-provider certification. Do not treat simulated evidence as permission to deploy.
