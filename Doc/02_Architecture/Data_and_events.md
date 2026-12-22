# Data model and event contracts

Every decision should be traceable from the ticket to its evidence, reviewer, exact proposed change and observed result.

## Records to persist

| Record | Minimum fields and relationship |
| --- | --- |
| Organisation and project | Tenant ID, membership, project ID, region and retention policy. Scope all child records to these keys. |
| Service and environment | Service ID, owner group, fallback group, repository paths, deployed commit, pipeline ID and health criteria. Many repositories can serve one service. |
| Ticket | ID, requester, service, environment, impact, severity, state, owner, first seen, due times, attempts used, version and parent incident. |
| Evidence | Source, observed time, revision or run ID, visibility, redaction status, expiry and restricted internal link. |
| Attempt | Ticket ID, ordinal 1–3, solution fingerprint, hypothesis, evidence IDs, action, success test, outcome and timestamps. |
| Change and review | Attempt, version, source commit, diff identity, target, artifact digest, environment plan, expiry, reviewer, role, decision and reason. |
| Run | Change version, job key, provider run ID, test report, observation window, status and recovery result. |
| Handoff | Trigger, attempts, resolved contact route, fallback, restricted evidence links, requester message, owner and acknowledgement time. |
| Knowledge revision | Scope, cause, verified fix, negative examples, compatible versions, source case, reviewer, expiry, status and predecessor. |
| Audit event | Actor, role, tenant, project, timestamp, request ID, action, target, state before and after, reason and policy version. |

## Events

- TicketCreated schedules classification. EvidenceUpdated rechecks freshness and access without publishing a solution.
- SolutionPublished allocates an ordinal once. AttemptFailed ends the candidate and evaluates the stop rule in the same transaction.
- ReviewRecorded binds a decision to its exact version. DevVerified requires test evidence and human verification. ReleaseRequested checks production approval again.
- HandoffRequired locks new AI actions and starts the acknowledgement clock. HumanAccepted records who took responsibility.
- ResolutionConfirmed creates a draft lesson. LessonPublished updates the scoped index. TicketReopened suspends linked lessons and retains the counter.

## Concurrency and retention

Use a row lock or a version check, a unique ticket and ordinal pair, an ordinal range constraint and a unique delivery key. A competing worker must read the winning result. Remove expired content from retrieval, derived embeddings and caches. Retain the minimal audit record permitted by the organisation.

[Documentation home](../README.md) / [Read offline](../12_Interactive_Reference/index.html#Data_and_events)
