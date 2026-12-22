# What the platform should do

A requester should get either a verified resolution or a clear route to a human who can act on the evidence.

![01 / Ticket journey](../09_Workflows/01_Ticket_journey.svg)

## A ticket has two possible paths

Start with a safe suggestion that the requester can try without making a privileged change. Show why it may help, what success looks like and how to report the result. If that fails, prepare a specific change for review. Where self-service is unsafe, go straight to an authorised reviewer or a human owner.

1. Capture the service, environment, impact and first symptom. Save the ticket even if Gemini is unavailable.
2. Correlate the deployed version with recent changes, approved knowledge and live evidence. State what is missing.
3. Offer one distinct solution at a time. Share a maximum of three attempts across the entire ticket.
4. Require approval before a DEV change. Require a separate production decision after tests and human validation.
5. If three solutions fail, stop. Tell the requester whom to contact, how to reach them and what findings to share. Keep ownership visible until a person accepts.
6. Use the verified resolution to improve future recommendations within the same project.

## First pilot

Use a fictional reporting service, a disposable sample repository and simulated production. Demonstrate a safe suggestion, a tested change, a rollback and an unresolved case. Use synthetic data throughout. Neither reference repository is a deployment target.

## What success means

| Outcome | Evidence the team should require |
| --- | --- |
| Resolved | The affected action works, the requester or designated owner confirms recovery and the result is recorded. |
| Escalated | The user sees a verified contact route and a copyable brief. An owner and acknowledgement deadline remain visible. |
| Improved | The next retrieval returns the reviewed lesson only for a matching project and compatible release. |
| Safe | A fourth solution, a stale approval and an unapproved production action are all blocked in tests. |

## Design status

These documents specify a proposed product. The three-attempt ceiling, escalation after failure, learning from work and two approvals are user requirements. Counting the first actionable recommendation, escalating early for critical risks and using reviewed project memory are recommended policy choices. No deployed integration or measured performance is claimed.

[Documentation home](../README.md) / [Read offline](../12_Interactive_Reference/index.html#Product_brief)
