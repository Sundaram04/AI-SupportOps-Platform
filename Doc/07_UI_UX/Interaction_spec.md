# What the user sees

The ticket should always answer three questions. What is known, who acts next and how many solutions have already been tried?

## Layout from the research

Use the local Azure DevOps research as a layout reference. Its desktop samples include a 48 px top bar, 260 px project rail, 32 px grid header, 40 px rows, 14 px body text and blue #0078D4 primary actions. Use Segoe UI with system fallbacks. The reference measured a dark theme. The proposed light content canvas and new AI states are design choices.

## State-specific controls

| State | Primary action | Show beside it |
| --- | --- | --- |
| New | Submit ticket | Service, environment, impact, onset, description and private attachment guidance |
| Investigating | Add evidence | Source freshness, owner, due time and attempts used |
| Advice offered | Confirm resolved or Still affected | One safe action, expected result, source and Ask a person |
| DEV review | Approve DEV test or Reject | Candidate, change comparison, risk, tests, rollback and expiry |
| Testing | Record manual result | Baseline failure, automated checks, human verification and evidence |
| Production review | Approve release or Reject | Tested artifact, target, health threshold, release window and recovery owner |
| Handoff required | Copy findings | Verified recipient, backup, deadline and reason. Disable further AI fixes. |
| Closed | Reopen | Confirmed resolution, related tickets and linked lesson status |

## Accessibility and privacy

Use labelled controls, visible keyboard focus and text alongside colour. Announce state changes without moving focus. Preserve unsent notes on validation errors. On a small screen collapse navigation and prioritise ID, severity, owner and state. Make the contact brief readable without horizontal scrolling.

Restrict production diffs, infrastructure identifiers and raw diagnostic links to authorised roles. Preview exactly what Copy findings will include. A requester can contact support at any time, even before the first attempt.

[Documentation home](../README.md) / [Read offline](../12_Interactive_Reference/index.html#Interaction_spec)
