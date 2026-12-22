# How the agents work together

The orchestrator coordinates specialist tasks. The ticket service owns the attempt limit and all permission checks.

## Specialist responsibilities

| Role | Input and work | Output |
| --- | --- | --- |
| Triage | Ticket text, impact, service catalogue, deadlines | Proposed category, severity, likely team and missing information |
| Repository analysis | Relevant code, dependency graph and deployment record | Versioned excerpts and a change timeline |
| Cloud and operations | Read-only metrics, logs, traces, configuration and events | Affected resource, time window, baseline and anomalies |
| Application and DevOps | Evidence, manifests, recent builds and runbooks | Ranked hypotheses, conflicting facts and a verification plan |
| Solution author | Strongest supported explanation and failed approaches | One user action or proposed change, risks, success test and recovery plan |
| Test coordinator | Approved change and trusted test catalogue | Failing baseline, regression checks, DEV result and human validation request |
| Release coordinator | Verified artifact, approvals and allowed job | Request to the controlled executor and a link to the run |
| Knowledge curator | Verified human or agent resolution | Redacted draft lesson, applicability, failure conditions and test case |

## Distinguish the five support domains

Public cloud covers provider resources and account configuration. Private cloud covers internal infrastructure and restricted networks. DevOps covers build and deployment workflows. Development covers application behaviour. Production support describes live impact and may involve any of the other four. Store environment and technical category separately.

## Minimum evidence

Each finding needs an observation time, source and scope. Display observed facts separately from hypotheses. When two sources disagree, identify the contradiction and request the narrowest useful check. A service can have multiple contributing causes but only one accountable owner at a time.

[Documentation home](../README.md) / [Read offline](../12_Interactive_Reference/index.html#Agent_responsibilities)
