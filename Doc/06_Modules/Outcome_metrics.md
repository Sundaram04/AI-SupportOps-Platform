# How to measure improvement

Compare similar incidents by service, severity, environment and release. Show case counts and the measuring window next to each rate.

## Proposed scorecard

| Measure | Calculation | Decision it informs |
| --- | --- | --- |
| First-attempt resolution | Confirmed resolutions on attempt one divided by cases with at least one proposal and a known outcome | Whether to change the first suggestion |
| Human escalation | Cases handed off divided by all cases entering triage, split by reason and attempts used | Whether access, evidence, risk or missing coverage caused handoff |
| Reopen rate | Confirmed cases reopened within the agreed window divided by confirmed cases observed for that full window | Whether apparent recoveries last |
| Ownership delay | Time from handoff required to a person accepting responsibility, with pending age shown separately | Whether the routing directory and backup rota work |
| Time to recovery | Median and 90th percentile from first reported impact to verified recovery | Whether the whole service improves |
| Knowledge usefulness | Confirmed successes using a lesson divided by comparable, completed cases using that revision | Whether to retain or withdraw guidance |
| Guardrail breaches | Fourth proposals, unapproved executions, unauthorised retrievals and repeated side effects | Stop affected automation and investigate any occurrence |
| Cost per confirmed resolution | Model and execution cost for the cohort divided by confirmed resolutions in that cohort | Whether more context or retries are justified |

## Review practice

Set a baseline before introducing a new retrieval or prompt revision. Keep a fixed, de-identified evaluation set separate from indexed cases. Compare the same cases, record model and prompt versions, and review wrong answers and missed escalations. A smaller escalation rate is harmful if it delays critical incidents.

Treat a zero denominator as unavailable. Display pending, abandoned and unknown outcomes separately. Agree the follow-up window and acceptable regression thresholds with project owners before the pilot.

[Documentation home](../README.md) / [Read offline](../12_Interactive_Reference/index.html#Outcome_metrics)
