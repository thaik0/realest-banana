# Quant Prep Tracker Phase 0

Phase 0 is complete for starting local migration implementation. The verified account snapshot is authoritative for the baseline. The owner accepted the possibility of losing older records that never synced, and deferred iPad and other historical browser recovery. The historical-only attempt remains in the private archive. Production cutover still requires a fresh verified account export and cutover authorization.

## Source

- GitHub main was verified directly at `5dd1da8629dc205694203c9b342cb842954097d3`.
- Sites reported v33 as the latest saved version, with a successful publish to the production tracker. The authenticated source checkout matched `0351411121e8cd2c9f0d01de0cc1333eb0b76090`.
- Comparing Site HEAD to GitHub's `site/` found changes to `public/app.js` and `public/bootstrap.js`, a new Quick Save test, and a Site-only `node_modules` symlink. The first reconciliation commit copies the exact deployed files and omits the dependency symlink. The second commit adds the unpublished QuantProf support from the original working tree. The original bootstrap and Quick Save test matched v33 byte for byte.
- The canonical local development checkout is `.phase0-checkout/` inside the original workspace, on branch `phase-0-baseline`. The first two commits are `4f69687` (v33 source) and `bfff77d` (local QuantProf). The first commit is the production behavior reference. The second and subsequent Phase 0 commits are the development baseline. The original workspace and historical copies remain available. The branch is local.
- Restricted shell Git failed DNS for both GitHub and `git.chatgpt-team.site`. Network-enabled Git reached both. The Site endpoint challenged for authentication, and the official Sites helper then checked out the exact v33 SHA using a short-lived credential via stdin. Use a fresh credential and separate network-enabled checkout for future Site source verification. Keep credentials out of logs and do not opt into publish-on-push.

## Snapshots and restore

The authenticated production `GET /api/tracker` on 2026-12-25 returned account revision 154. Original response bytes were preserved in the owner-only `.phase0-private/account-rev154.json` directory in the original workspace. This is the authoritative committed account snapshot at capture time.

| Snapshot | Problems | Attempts | Zetamac sessions | Restore |
| --- | ---: | ---: | ---: | --- |
| Account rev 154 | 140 | 141 | 195 | Passed |
| Historical recovered JSON | 40 | 41 | Field absent | Passed |

Both snapshots passed unique per-collection ID, problem-reference, and canonical source-key checks. The restore used the checked-in legacy D1 schema in isolated in-memory SQLite under a synthetic account key. It verified exact payload and revision round-trip, SQLite integrity, and rejection of a stale revision. This proves the legacy row can be restored locally. D1 hosting, normalized schema and UI import were outside this restore exercise. The current UI importer does not preserve Zetamac history.

The historical export shares all 40 problem IDs and 40 attempt IDs with the account snapshot. Eleven shared problems have tag changes. One historical-only attempt has no exact content match on the same problem in the account snapshot. Preserve it separately and ask the owner whether it was intentionally deleted. Account metadata is the working baseline. Avoid reapplying historical tags or inferring a deletion or restoration decision from a missing ID.

## Repeatable checks

From the development checkout, with Node 24 and Python 3.9 or later:

```sh
bash site/scripts/test-baseline.sh
python3 site/scripts/verify-tracker-backup.py ../.phase0-private/account-rev154.json
python3 site/scripts/verify-tracker-backup.py --legacy ../recovered-tracker.json
git diff --check
```

The test runner executes Zetamac and the Site suites from their required working directories. Eight tests passed, covering Zetamac logging/deduplication, technique/subtopic behavior, five QuantGuide Quick Save cases, and a synthetic QuantProf title/level capture. Real QuantProf page, iPad, cross-device, hosted build, and browser end-to-end checks remain pending.

## Optional recovery and production cutover prerequisites

1. If the owner later requests historical recovery, capture browser exports from each relevant device and profile before refreshing existing Quick Save tabs, reconnecting the extension, or clearing any site data. For Chrome desktop, the API response page shares the tracker origin and avoids booting the tracker app. If a tracked browser never opened the production origin or previously used a different tracker origin, inspect the origin actually used as well.
2. For each origin/profile, preserve the exact local values of `quant-tracker-v1`, `quant-tracker-unsynced`, `quant-tracker-zetamac-v1` and each `quant-tracker-recovery-*` key. Preserve `quick-save-draft` from session storage in any open Quick Save tab. Use the existing browser backup button if already visible, or inspect storage on the device directly. On Chrome with the Zetamac extension, also export its local `sessions` array from the extension context. Record device/profile, origin and export time with each file. Keep files in private local storage. The browser automation's read-only page scope could not read localStorage.
3. For any later recovery, compare the exports against a fresh authenticated account GET by collection and stable ID. Report browser-only IDs, equal IDs with differing values, canonical source URL collisions and dangling references. Treat pending deletions and edits as conflicts requiring owner review. Review the historical-only attempt with the owner before any later recovery import.
4. Before any production cutover, capture a fresh authoritative revision, hash it, rerun the validator and rehearse the normalized backfill against a separate local database. Preserve IDs and reference integrity and verify field parity, account isolation and retry behavior. Confirm the deployment target and legacy JSON rollback snapshot. Plan how writes recorded after cutover would be preserved in a rollback. Obtain owner authorization for the production cutover.
