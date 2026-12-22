# Who should take the next action?

Use a service directory owned by the organisation. The AI may describe the issue, but only verified directory entries determine whom the requester should contact.

![04 / Human handoff and acknowledgement](../09_Workflows/04_Human_handoff.svg)

[Open the routing and test workbook](../04_Organisation_Settings/Routing_and_acceptance.xlsx)

## Resolution order

1. Check emergency policy first. Route a critical outage to the incident duty team and suspected exposure to the restricted security response team. Do not wait for three attempts.
2. Resolve the exact organisation, project, service and environment. Prefer an active person on the service rota if the requester may see their name and business contact.
3. Otherwise show the verified service group and approved channel. Include the reason for the match, coverage window, timezone and acknowledgement deadline.
4. If no active match exists, show the project support queue, then the organisation duty desk. An ambiguous match requires human triage.
5. If the directory is unavailable, use a previously verified, unexpired fallback. If none exists, flag Routing blocked, keep the case in the internal unassigned queue and direct the user to the organisation’s existing help desk. Never invent a contact.

## Examples for configuration

| Signal | Suggested group | Evidence to include |
| --- | --- | --- |
| Public cloud load balancer or resource | Cloud Operations | Resource alias, region, health and recent change |
| Private virtualisation or storage | Private Infrastructure | Cluster alias, event window and affected workloads |
| Pipeline, image or deployment job | DevOps Engineering | Run ID, stage, artifact and error excerpt |
| Reproducible application regression | Application owner | Release, endpoint, expected and observed behaviour |
| Production service degradation | Service on-call group | Impact, incident window, version and current health |
| Security or data exposure | Security Response | Restricted incident reference and minimal impact summary |

## Ownership while waiting

Ask the user to contact the displayed person or group. Present Copy findings and Open approved channel. Opening the channel does not send the draft. Distinguish draft prepared, contact confirmed and acknowledged. Keep support accountable until the receiving person accepts. On timeout show the verified backup and flag the duty lead in the internal queue. Escalation never resets the service deadline.

## Organisation decisions

Define who can change the directory, how often to revalidate it, which emergency routes must be staffed, and who owns the fallback queue. Verify a primary and a backup before enabling any project. The workbook contains illustrative groups and blank contact fields only.

[Documentation home](../README.md) / [Read offline](../12_Interactive_Reference/index.html#Ownership_and_routing)
