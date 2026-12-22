# A completed handoff after three attempts

Fictional example for a partial production disruption. Group names, channel labels, times, evidence IDs and service targets are illustrative.

[Open the workflow PDF and fillable form on page 8](../09_Workflows/Resolution_playbook.pdf)

## Requester message

Please contact Reporting Platform on-call through Help Desk / Reporting / Production. Include INC-1042 and the findings below. Three solutions were unsuccessful. AI remediation has stopped. No production change was made. If nobody accepts by 10:45 UTC, contact the Operations Duty Desk through Help Desk / Duty support.

## Initial findings for the receiving engineer

| Field | Findings |
| --- | --- |
| Subject | INC-1042 / P2 / Reporting / Production / PDF export returns HTTP 503 |
| Impact | Since 10:00 UTC on 22 Dec 2026, three users report failed PDF exports. Viewing reports and CSV export still work. Wider impact is unknown. |
| Reproduction | Open a test report and choose Export PDF. Expected a download. Observed HTTP 503. |
| Evidence | Release R42 at 09:54 UTC. Gateway trace E17 shows upstream errors. DEV reproduced the symptom with synthetic data. |
| Hypothesis | Gateway routing may differ from the application configuration. Timing alone does not establish a cause. Production route history is unavailable. |
| Attempt 1 at 10:08 | Suggested a single-report export in place of a batch. The requester still observed 503. |
| Attempt 2 at 10:18 | Approved DEV run D21 corrected the readiness path. The probe passed, but PDF export still failed. |
| Attempt 3 at 10:27 | Approved DEV run D24 tested a corrected service port. Direct access succeeded, but the gateway still returned 503. |
| Current state | Handoff required at 10:30 UTC. DEV fixtures discarded. Production remains on R42. No production approval, deployment or rollback. |
| Request | Compare the active gateway route and policy against the last healthy release. Confirm the correct upstream and accept ownership in the ticket. |
| Follow-up | Reporting Platform on-call should acknowledge by 10:45 UTC. Support retains ownership until acceptance. Use Operations Duty Desk if overdue. |

## After the handoff

Keep personal identifiers and raw logs out of the copyable message. Restricted evidence stays behind authorised links. Record when contact was made, who accepted and when the next update is due. Capture the human diagnosis and verified repair before drafting any lesson.

[Documentation home](../README.md) / [Read offline](../12_Interactive_Reference/index.html#Handoff_example)
