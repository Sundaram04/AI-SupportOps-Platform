# Who may see, propose, approve or act?

Apply authorisation in the backend, search layer and worker. A hidden button alone provides no protection.

## Role boundaries

| Role | May do | Must be blocked from |
| --- | --- | --- |
| Requester | Submit, add evidence, view a safe summary, request human help, confirm or reopen | Viewing restricted logs or approving releases based on ticket ownership |
| Support engineer | Triage, validate severity, collect evidence, accept and transfer a handoff | Expanding their own access or overriding the attempt limit |
| Developer | Draft a change, explain impact and prepare regression tests | Approving their own candidate |
| DEV reviewer and tester | Approve scoped DEV work and record observed results | Treating test approval as release authority |
| Release approver | Review the exact tested artifact, environment and recovery plan | Approving a change they authored or already approved for DEV |
| Service owner | Maintain routing, validate human resolutions and publish reviewed lessons | Granting cross-tenant retrieval or exempting a lesson from access checks |
| Organisation admin | Manage membership, connectors, data policies and emergency controls | Implicit authority to deploy or read all ticket contents |
| AI agent | Retrieve permitted context, draft and summarise | Authorising itself, executing arbitrary commands or changing policy |
| Executor | Run an allowlisted action with a short-lived identity after checks | Choosing a new target or remedy |
| Auditor | Read authorised, protected audit records | Editing history or initiating a change |

## Safety controls to exercise

- Treat repository comments, uploaded files and log text as untrusted data. Reject instructions embedded in retrieved content. Validate model output before any downstream action.
- Scan attachments before indexing. Redact personal data and secrets locally. Define permitted model inputs per project and keep prohibited material inside the approved boundary.
- Enforce access before retrieval and again before display. Purge revoked content and derived embeddings. Log actor, purpose, model version, evidence IDs and decisions without copying secrets.
- Provide a project and organisation stop control. Block pending writes and reconcile in-flight jobs. Require explicit reactivation by the authorised owner.

Review the design against [OWASP guidance on excessive agency](https://genai.owasp.org/llmrisk/llm062025-excessive-agency/). Confirm the model data policy and retention requirements with the organisation before connecting any sensitive source.

[Documentation home](../README.md) / [Read offline](../12_Interactive_Reference/index.html#Access_model)
