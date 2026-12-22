# What counts as one of the three attempts?

One distinct, actionable remedy offered to the requester or submitted for review uses one attempt. The first suggestion counts. Three is the maximum across every agent working on the same issue.

![02 / Three-attempt decision](../09_Workflows/02_Three_attempts.svg)

[Open the workflow PDF and fillable form on page 8](../09_Workflows/Resolution_playbook.pdf)

## Counting rules

| Event | Counter behaviour |
| --- | --- |
| Intake, clarification, reading logs or comparing commits | No change. Bound technical retries separately by time and cost. |
| First actionable suggestion or proposed fix | Reserve and record the next ordinal before showing it. Each proposal contains one remedy. |
| DEV and production work for that exact remedy | Keep the same ordinal. A job can execute only under its own valid environment approval. |
| Failed verification, rejection or withdrawal | Keep the consumed ordinal. Log the reason. A materially different remedy uses the next available slot. |
| More context or a wording correction | Keep the existing ordinal. Recheck approvals if the reviewed content changes. |
| Duplicate proposal, webhook, worker retry or refresh | Return the existing record. Never repeat the change or increment the counter. |
| Reassignment, restart, linked duplicate or reopening the same incident | Preserve the canonical counter. At three unresolved attempts, return to the human owner. |

## Decision after an attempt

1. If the action worked, obtain confirmation from the requester or authorised service owner. A successful third attempt can close normally.
2. If the outcome is pending, wait with a visible deadline. Lack of response is neither success nor permission to try again. Route overdue cases to a person.
3. If unsuccessful, record the observed failure, eliminate the failed remedy and check the remaining allowance. At three, atomically set Handoff required and reject further AI solution jobs.
4. Below three, proceed only with fresh evidence and a materially different, safe remedy. Ask for missing facts or hand off early when a credible alternative is unavailable.
5. If harm is possible, a production rollout fails, the user asks for a person or a critical deadline is threatened, stop early. Carry out only an already authorised recovery procedure.

## Examples

A workaround followed by two different DEV fixes uses all three attempts. Two test stages on one approved change use one attempt. Three agents racing for the last slot can publish only one candidate. An unknown deployment result prevents automatic resubmission.

## Operational guard

Use one active candidate per incident. Compare the proposed action, target and expected result against earlier remedies. Suppress cosmetic rephrasing. Recheck the state immediately before each tool call. A prompt, administrator setting or new chat cannot authorise a fourth AI solution.

[Documentation home](../README.md) / [Read offline](../12_Interactive_Reference/index.html#Attempt_policy)
