# How each resolved case improves the next one

The agent learns during a ticket from what failed. Across tickets it retrieves reviewed, versioned lessons. Gemini receives selected context when allowed. Its underlying model weights stay unchanged.

![05 / Continuous learning from verified outcomes](../09_Workflows/05_Learning_loop.svg)

## Two kinds of memory

| Scope | Capture | How it changes the next decision |
| --- | --- | --- |
| Current ticket | Evidence, attempted fix, measured result, user feedback and remaining uncertainty | Eliminate disproved hypotheses, avoid repeating a fix and ask a targeted question. |
| Reviewed project knowledge | Confirmed cause, final repair, applicability, tests, failed approaches, owner and expiry | Prefer a relevant, validated lesson for the same project and compatible service version. |

## Publication workflow

1. Capture the final action and recovery evidence, including resolutions completed by a human after escalation. A positive rating alone cannot verify a fix.
2. Redact secrets, personal data, tenant identifiers and raw logs. Retain access-controlled references. Exclude records with unclear ownership or retention rights.
3. Draft a runbook entry with symptoms, prerequisites, release range, exclusions, diagnostic steps, safe action, validation and rollback. Attach a regression case using synthetic data.
4. Have a service owner verify the cause and reproduce the fix in isolation. Reject unsupported claims. Keep unresolved cases in the ticket history.
5. Compare the candidate with the current retrieval behaviour on held-out cases. Include unrelated services, older releases and cases where the correct answer is to escalate. Require no new unsafe actions or permission leaks.
6. Publish a versioned lesson to the scoped index, record the reviewer and schedule expiry. Use service, environment and release filters before ranking similar cases.
7. Suspend the lesson when a linked ticket reopens, the source is withdrawn, the service changes incompatibly or a reviewer reports harm. Restore a previous verified revision only after checking compatibility.

## Example after a human diagnosis

Suppose the reporting team later proves a gateway policy was incompatible with release R42. Save the confirmed policy mismatch, the test that exposed it and the successful repair. Keep the failed probe and timeout changes as exclusions. A future agent should check the gateway policy before suggesting either change. A different service with a 503 error alone is insufficient for a match.

## What can change automatically

Update the current investigation when new evidence arrives. Retrieve an approved lesson as soon as it becomes available. Keep prompt edits, new tools, permission changes, model upgrades and fine-tuning behind separate testing and human review. Learning cannot raise the attempt limit, grant access or approve a deployment.

[Documentation home](../README.md) / [Read offline](../12_Interactive_Reference/index.html#Continuous_learning)
