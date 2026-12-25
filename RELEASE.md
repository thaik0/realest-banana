# Quant Prep Tracker production cutover

The cutover uses the existing owner-private Sites project and its existing D1 database. The implementation baseline is GitHub commit `c929441` on `phase-1-persistence-capture`. The additional release commit contains this runbook and snapshot-driven recovery verification. Keep the backup and digest in private local storage. No hosting, subscription, schedule, or permission change is needed.

## Before publishing

1. Obtain explicit owner authorization. Ask the owner to pause tracker saves and allow any connected clients to finish syncing before the final export. Keep existing browser recovery copies.
2. Refresh Sites metadata. Verify the same live URL, traced v33 source, Cloudflare project and owner-only policy revision. Require the same project ID and D1 binding in the release source. Reject any audience drift, unexpected deployment or source discrepancy.
3. Re-read authenticated `GET /api/tracker` before cutover. Compare the revision and digest with the rehearsed export. If either changed, preserve the new checkpoint and rerun backup validation and the migration and recovery rehearsal with that exact file before publishing.
4. Start from the verified v33 Sites source checkout. Compare it with the reconciled production baseline. Transfer the audited GitHub `site/` source without Git data, private backups, local runtime state or secrets. Build and package it with the Sites source helper. Keep automatic publication disabled and use the owner-private publishing flow for the existing project. Record the GitHub SHA, hosted source SHA, archive identifier and version.

## Verify the release

1. Wait for successful deployment. Recheck the project, live URL and owner-only access policy. Check signed-out rejection and second-account denial if a separate account is available.
2. Open the tracker as owner to initialize the account. Compare the committed normalized export with the rehearsed legacy snapshot before recording any test attempts. Match every historical record's ID and fields across questions, attempts and Zetamac sessions. Recheck the frozen legacy recovery row. Stop if the counts or fields differ.
3. Test the existing desktop bookmark and the updated bookmark against an authorized QuantGuide prompt. Confirm the expected source, preview, TeX where available, absence of hint or solution text, and preserved existing statements. Record a real owner-approved attempt, then check the committed export contains that attempt exactly once and retains the prior history.
4. Connect the private MCP plugin from the intended HQ chat. Verify an owner summary and one question-specific authorized statement. Confirm unauthorized callers cannot access evidence and that summaries and Notion candidates omit prompt text.
5. Run one owner-reviewed Notion candidate through the private evidence database procedure in [PHASE-2.md](PHASE-2.md). Read the exact Tracker key before writing. Read it again after the write and replay once. Require exactly one row, the expected Evidence version, and unchanged manual notes. Leave uncertain writes pending until the exact key can be reconciled. Keep scheduled sync disabled.
6. Record the version, parity and access results, Quick Save result and private pilot evidence in the Notion development log. Record any device or layout checks still pending separately.

## If a check fails

Stop further writes and preserve the observed evidence. Before initialization commits, the legacy export remains the recovery checkpoint. After any normalized saves, export the current normalized account and retain pending browser operations before attempting recovery. Rehearse restoration of that reconciled dataset in isolation and verify all historical and post-cutover IDs and fields. A frontend-only rollback to v33 would leave the normalized writes outside its read path. Do not change audience settings or rerun a possibly committed Notion create to recover.
