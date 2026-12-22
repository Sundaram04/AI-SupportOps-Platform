# What to decide before the pilot

Start with one service, one team and a simulated production target. Demonstrate the failure path as carefully as the successful path.

## Proposed delivery order

| Stage | Deliverable | Exit condition |
| --- | --- | --- |
| 1. Ownership | Service catalogue, identity, routing and fallback | A test requester can reach a verified primary and backup. |
| 2. Ticketing | Intake, queue, state history and deadline tracking | The ticket survives a model outage and remains visible to support. |
| 3. Advice | Read-only indexing, evidence links and limited suggestions | The system refuses a fourth proposal and hands off a complete brief. |
| 4. Learning | Review queue, retrieval, withdrawal and evaluation | A verified human fix helps a compatible case and stays hidden elsewhere. |
| 5. DEV | Controlled change review, isolated tests and human verification | A failed test blocks release and a stale approval cannot execute. |
| 6. Simulated release | Second reviewer, health checks and recovery rehearsal | An unhealthy canary stops and restores the simulated service or calls the recovery owner. |
| 7. Expansion | Provider connectors and limited pilot for a separately authorised project | Operational owners approve data boundaries, access, monitoring, recovery and release policy. |

## Decisions to record

| Priority | Decision and proposed owner | Why it matters |
| --- | --- | --- |
| Before onboarding | Service owner specifies the first service, deployment record, group directory and backup channel. | Source code alone cannot establish live state or ownership. |
| Before onboarding | Support lead defines severity, response hours, acknowledgement deadlines, pauses and emergency routes. | A major incident should reach a person immediately. |
| Before indexing | Data owner approves source paths, excluded fields, Gemini data boundary, region and retention. | An embedding or cached excerpt can carry sensitive information. |
| Before automation | Engineering lead agrees how recommendations count, who approves each gate and what triggers early escalation. | Removes ambiguity about retries, repeated actions and approvals. |
| Before release | Operations lead defines health thresholds, observation windows, recovery targets and a tested rollback plan. | A failed production run needs a rehearsed recovery. |
| Before learning | Knowledge owner selects reviewers, expiry rules, evaluation cases and acceptable regression thresholds. | Incorrect advice needs a fast withdrawal path. |

## Improvements worth prioritising

Group duplicate tickets under one incident with a shared counter. Give requesters a service status update without exposing other users’ reports. Add a visible emergency stop and a cost ceiling per case. Require a short incident review for rollbacks, repeat failures and missed handoffs. Link each follow-up to a named owner and retest date.

[Documentation home](../README.md) / [Read offline](../12_Interactive_Reference/index.html#Pilot_and_decisions)
