# Architecture and trust boundaries

Use Java 21 and a modular Spring Boot backend. Keep execution credentials outside the model and isolate every environment-changing job.

![Who can make a change?](../02_Architecture/Architecture.svg)

## Request and execution paths

| Component | Responsibility | Boundary |
| --- | --- | --- |
| React and TypeScript | Ticket queue, investigation, change review, run history and contact summary | The server authenticates each action and rechecks scope. |
| Spring Boot and Spring Security | Accounts, projects, service catalogue, ticket state, routing, deadlines and approvals | Only this workflow service can grant a transition. |
| Spring AI and Gemini API | Classify, retrieve evidence, draft advice, propose changes and summarise results | Accept constrained, validated outputs. Treat documents, logs and tickets as untrusted input. |
| PostgreSQL and pgvector | Durable tickets, evidence references, versioned knowledge and search | Filter by organisation, project, service and access before retrieval. |
| Index and telemetry workers | Process webhooks, reconcile versions and fetch limited log windows | Read-only, scoped token for each integration. No deployment permission. |
| Approval service and job queue | Persist decisions and dispatch authorised work once | Recheck subject, target, expiry and artifact identity when claiming the job. |
| Isolated executor | Run an approved job in a disposable DEV worker or a restricted release pipeline | Use independent identities and preconfigured tasks. Never run free-form model commands. |

## Reliability

Persist the ticket before scheduling AI work. Commit state changes and outgoing events together. Give each event a unique delivery ID. A worker that loses contact with a pipeline checks the existing run ID before deciding whether any action is still needed. Mark uncertain results for human reconciliation.

## What to show when data is missing

A repository can establish what changed in source. It cannot establish which revision is live. Show the deployment record, observation time and missing signals alongside each hypothesis. If the live version is unknown, block changes and request the missing evidence.

## Integration references

Use the [Spring AI Google GenAI integration](https://docs.spring.io/spring-ai/reference/integrations/models/google-genai/chat.html) and scope repository permissions according to [GitHub App guidance](https://docs.github.com/en/apps/creating-github-apps/about-creating-github-apps/best-practices-for-creating-a-github-app). Use a provider-independent connector interface for cloud and private infrastructure.

[Documentation home](../README.md) / [Read offline](../12_Interactive_Reference/index.html#System_design)
