# How an approved fix reaches production

The proposed change must pass two separate human decisions. Passing tests alone never authorises production.

![03 / Development and production approvals](../09_Workflows/03_Release_gates.svg)

[Open the workflow PDF and fillable form on page 8](../09_Workflows/Resolution_playbook.pdf)

## Gate 1. Development

The author presents a readable diff, evidence, scope, risk, expected result, test plan and recovery plan. An authorised reviewer approves the exact candidate for an isolated DEV environment. Only then can a restricted worker create a change branch in a separately authorised target and run the allowed pipeline.

## Verification

Reproduce the initial failure when safe. Build once, run unit, integration, regression and relevant policy checks. Compare expected and observed behaviour using synthetic data. Attach results with run IDs. A tester records a manual reproduction of the original user journey. Failed checks end the attempt. Uncertain outcomes require reconciliation.

## Gate 2. Production

A separate release approver checks the immutable build digest, production target, scope, health baseline, observation window, recovery owner and rollback evidence. Promote the tested build without rebuilding. For infrastructure, review a fresh target-specific plan from the same versioned source. Never use a DEV plan against production.

## Invalidations

Changing the remedy requires a new attempt and new approvals. An expired decision, drifted environment, changed digest or revoked role blocks execution. A reviewer may renew an unchanged decision after revalidation. A rejected change cannot execute. Require new evidence before any different proposal.

## Monitor and recover

Deploy to a limited portion of traffic where supported. Check technical health and the affected business action. If checks fail, pause, invoke the pre-approved recovery when safe, verify its result and hand over immediately. If recovery is unsafe, stop for the incident lead. A rollback never consumes a fourth attempt. Keep rollback evidence and production state visible.

## Provider controls

Enforce decisions in the application and executor. Confirm [GitHub environment protection availability](https://docs.github.com/en/actions/how-tos/deploy/configure-and-manage-deployments/manage-environments) for the selected plan. Prefer short-lived workload credentials through [OIDC](https://docs.github.com/en/actions/concepts/security/openid-connect) where supported.

[Documentation home](../README.md) / [Read offline](../12_Interactive_Reference/index.html#Release_controls)
