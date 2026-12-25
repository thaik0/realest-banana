# Quant Prep Tracker Phase 1

Phase 1 was developed from the reconciled Phase 0 baseline `7fb037b`. The account revision 154 snapshot is a local rehearsal input. Production cutover still requires a fresh export and owner authorization.

## Persistence

Migration `0001_tracker_records.sql` adds account, question, attempt, Zetamac and operation receipt tables. Account initialization validates the legacy export and backfills one account in a D1 batch. The batch checks the source revision, foreign keys, uniqueness and row counts. The legacy row remains available through authenticated `GET /api/tracker`. Legacy writes are rejected for migrated accounts, including writes that race initialization. New clients write only through `/api/tracker/operations`.

Each save sends changed records and their expected previous values. D1 transactions apply the record changes and receipt together. A generation guard retries storage races against fresh rows. Record conflicts return 409 and retain the browser operation for review. Independent attempts can commit together. Simultaneous new questions with identical metadata are matched by canonical source key. Different metadata requires review. Attempt outcome is user-reported. Uninstrumented active time, hint use, solution use and correctness are recorded as unknown.

The queue is durable in browser storage under the authenticated account. It retries on reconnect, focus, and while the tracker stays open. An interrupted response can be replayed using the same operation ID. A saved account copy lets a loaded tracker work during a sync interruption. A cold offline navigation still depends on browser access to the tracker page and its assets. The status banner offers retry and a recovery download, with explicit discard for conflicted operations. Older browser snapshots are kept for manual recovery. Refresh to load other devices' committed changes. Matching is based on expected record contents.

Imports validate question URLs, stable IDs, references, outcome and session fields before staging. Conflicting records are rejected. The operation is committed as a batch. Account backup downloads contain the latest committed data. The recovery download also includes pending operations and the earlier browser copy and needs review before import.

## Capture

Install the updated Quick Save bookmark from the tracker to use selected-text capture. Existing bookmarks continue opening the outcome form. Select authorized statement text and then invoke Quick Save, or paste the statement or a personal summary in the form. Review the preview before saving. The fragment transports a bounded selection and is removed when the form opens. The tracker stores plain text and preserves line breaks and math characters already present in the selection. Copy manually when rendered math, choices or tables need correction. Images and rich HTML are outside the supported format.

QuantGuide's published terms restrict automated access and extraction. Keep unsolicited statement extraction disabled pending clear source authorization and verification against representative page layouts. The source adapter preserves the existing title and metadata workflow for QuantGuide and QuantProf. No attempt timing or hint telemetry is inferred from page content. [QuantGuide Terms of Use](https://www.quantguide.io/terms.html)

## Local verification

From the repository root:

```sh
cd site
npm ci
npm run build
./node_modules/.bin/tsc --noEmit --incremental false
TRACKER_REHEARSAL_BACKUP=/path/to/private/account-export.json bash scripts/test-baseline.sh
```

The build enables the built-Worker HTTP test. The D1 tests run Miniflare on loopback using isolated local databases. Omitting the backup variable runs the same backfill checks against a synthetic fixture. The revision 154 rehearsal preserved all 140 questions, 141 attempts and 195 Zetamac sessions with exact field parity. Physical iPad/Safari and hosted cross-device testing remain open.

## Deployment and recovery handoff

1. Confirm the reconciled Site source, deployment identity and owner-only access. Confirm the fresh account export and SHA-256 locally. Run the Phase 0 backup validator and rerun the D1 rehearsal against that exact export. Obtain owner approval before enabling cutover.
2. Deploy the additive schema and reviewed source together. Keep the legacy response and backup. Verify normalized export equality before normal use, then test first save, repeat save and retry across real devices. Verify the original bookmark and updated selection workflow on iPad and desktop.
3. If backfill fails, inspect the validated legacy export and retry initialization after correcting the cause. A failed transaction leaves the legacy row available. If rollback is needed after commits, pause writes and preserve both the normalized export and each device's pending operations. Rehearse restoring the normalized export as a legacy payload in an isolated D1 database and verify all records and IDs. Only then plan a production rollback to that reconciled dataset. Reverting the frontend alone would strand the post-cutover records.
