# Integrations: pull-only Syncs on Payload Jobs, with per-center credentials in the database

Date: 2026-12-10

Status: accepted

## Context

Avalanche Centers on the shared Salesforce architecture (designed by Duncan, assessed by Pedal Lucid in spring 2025) manage events as Salesforce Campaigns, with the standard `Type` field separating Awareness classes from other events. NWAC runs 100 to 150 awareness classes a year, and about a quarter change after confirmation. Staff currently re-create each one in AvyWeb by hand, which takes about 20 minutes per class and means every change is edited twice. [#46 — CRM automatically pulls events into CMS](https://github.com/NWACus/web/issues/46) asks for Salesforce to be the source of truth.

This is the first time AvyWeb has held a center's credentials for an outside system, and the first background work it runs on a schedule. Several forces shaped the design:

- **Each center has its own Salesforce org and its own credentials.** Environment variables would grow with every center and need a deploy to change.
- **The Salesforce side is built by hand in each org during the pilot.** Pedal Lucid recommends piloting without a managed package, so anything AvyWeb needs inside Salesforce is rebuilt per org.
- **Salesforce push is unreliable without extra machinery.** Record-triggered Flow HTTP callouts have no documented automatic retry. Outbound Messages retry but are SOAP-only. Platform Events and Change Data Capture need a long-lived subscriber or AWS EventBridge, neither of which fits Vercel.
- **Synced classes land as drafts** that a center editor finishes and publishes, so a few minutes of latency costs nothing.
- **Payload's job queue cannot start itself on Vercel.** In Payload 3.94, `jobs.autoRun` is documented as unsuitable for serverless platforms. `GET /api/payload-jobs/run` exists so an external cron can run queued and scheduled jobs.

## Decision

1. **An Integration is a tenant-scoped record of one center's connection to one outside system.** A center has at most one Integration per outside system. Each kind of data it carries is a Sync with its own settings, e.g. the Awareness Class Sync with its start date and default content template. A center's settings for a public service that need no credentials, such as its YouTube channel, are not Integrations: they live in Settings.

2. **Syncs pull; outside systems do not push.** The Awareness Class Sync asks Salesforce for Awareness Campaigns changed or deleted since its last run, using OAuth client credentials for a read-only integration user. Each center's Salesforce setup is one External Client App and one integration user, with no Flow to build or maintain. A run that is missed or fails is caught up by the next one. Editors can also start a run from the Events list.

3. **Syncs run as Payload Jobs, started by one Vercel Schedule.** Each Sync is a Payload task with a `schedule`, so retries and the job history come from Payload. One Vercel Schedule calls `/api/payload-jobs/run` with a secret, every 15 minutes to start. The same mechanism is meant for later background work, such as AFP syncing and push notifications.

4. **Credentials are encrypted in the database with one master key from the environment.** Credential fields can be written but never read back through the API, the admin or MCP, by anyone, Super Admins included. This follows the same pattern as Payload's own API keys, which are encrypted with `PAYLOAD_SECRET`. We did not adopt an external secrets manager.

5. **A Synced Event's Salesforce-supplied fields are edited in Salesforce.** An Event records which Sync created it (`externalSource`) and the outside record's ID (`externalId`). While its Sync is on, the fields that Sync supplies are read-only in AvyWeb, and each run overwrites them. The center's own additions (images, content, EventGroups, EventTags) are never touched. Unlinking a Synced Event turns it back into an ordinary Event.

6. **Integrations are a normal RBAC collection** under [ADR 004](004-rbac.md). Read shows status and settings; update changes settings and replaces credentials. No center Role gets it by default. The write-only credential fields extend ADR 004 rather than contradict it: no permission makes a credential readable.

## Consequences

- **Latency is the polling interval.** If a Sync ever needs to be instant, add a push from Salesforce as a "run now" signal on top of the pull, not instead of it.
- **Every scheduled run costs database calls, even when nothing changed.** Turso calls are already the largest share of Observability events, so shorten the interval only with a reason. Completed jobs are deleted rather than kept.
- **The master key is a single point of failure.** Rotating it means re-encrypting every stored credential. Losing it means every center re-enters its credentials.
- **Each Sync's field mapping is fixed in code** to the shared Salesforce architecture. An org that differs fails with an alert, and the fix is to bring the org back to the standard, not to add per-center mapping.
- **Failures alert the AvyWeb team through Sentry**, tagged with the center and the Sync. The Integration record shows the last success and last error to center admins. There are no change notifications.
- **Integrations hold secrets.** They are excluded from MCP and must be deleted with their tenant through `TENANT_SCOPED_COLLECTIONS`.
- **A Sync only creates Events dated on or after its start date**, so turning one on never duplicates Events entered by hand. Backfilling existing Events means setting their `externalId`, not re-importing them.
