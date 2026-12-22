# How to onboard a service

A useful connection maps source code, the running version, telemetry and the people who own the service.

## Onboarding checklist

1. Choose the organisation, project, service, owner, backup and approved channel. Check membership and time zone. Record who verified the route.
2. Connect only selected repositories with read-only access. Select included paths, branches, exclusions, runbooks and supported languages. Keep secrets, generated bundles and customer data out of the index.
3. Link each environment to a release record, workload identity, monitoring source and permitted pipeline. Record where a private worker may connect and what data can leave the network.
4. Define impact levels, response deadlines, change windows, test commands from a trusted catalogue, rollback owners and acceptable health thresholds.
5. Run a read-only dry run. Show source coverage, missing versions, stale connectors, redaction results and predicted routing. Enable advice only after the owner checks the result.
6. Enable DEV and production separately, each with a rehearsal, expiry rules and a revocation test. Keep production disabled during the pilot.

## Continuous indexing

Start with an approved baseline at a known commit. Validate incoming webhook deliveries, deduplicate event IDs and update changed paths and dependent components. Use a periodic comparison to detect missed updates. Record the last successful scan, commit and last telemetry time. Resolve rollbacks against the deployed revision.

## Stale or revoked access

If a webhook arrives out of order, compare the repository head before publishing an index. If a permission is removed, deny retrieval immediately, cancel affected jobs and purge inaccessible chunks and caches. If monitoring is unavailable, show the gap and seek human confirmation. Never treat missing metrics as a healthy system.

## Provider reference

Select the required events from [GitHub webhook events](https://docs.github.com/en/webhooks/webhook-events-and-payloads). A private-cloud deployment may need an outbound-only connector with a local redaction step. Obtain approval for the model data boundary before indexing private code.

[Documentation home](../README.md) / [Read offline](../12_Interactive_Reference/index.html#Connect_a_service)
