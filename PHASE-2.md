# Quant Prep Tracker Phase 2

Development baseline is Phase 1 commit `1632bb5`. Phase 2 adds no database migration. Attempt annotations are optional fields in the existing attempt payload. Older attempts retain their original contents.

## Evidence and diagnostics

The attempt form supports the ten HQ error codes and an optional whole-attempt assistance report. Technique recognition remains separate from whole-attempt assistance. A recorded hint outcome establishes assisted practice. Other older outcomes keep assistance unknown. The tracker never assigns error causes from the outcome or free-text notes. Multiple saved question techniques contribute to each relevant technique’s denominator. Saved tags are editable and technique counts describe the tagged question set.

The Site MCP tools use the authenticated Site-scoped user ID for every D1 read. An authorized chat uses its connected account. Sharing a chat or supplying another user’s identifier does not delegate access. Keep Sites access restricted to the owner. The endpoint accepts only enumerated read tools and typed filters. Pages default to ten items and cap at twenty. Histories exceeding 5,000 questions or attempts return an explicit error. The account must first initialize through the Phase 1 tracker. MCP calls never initialize it.

First-recorded means the earliest saved attempt per question. Same-question retest output includes the first outcome and elapsed hours. This can support a retention discussion. It provides no fresh transfer, experimental control, or mastery score. Coverage is exact tag evidence for selected published HQ priorities. Missing tags and missing practice both reduce observed coverage. HQ owns the curriculum and readiness interpretation. Question evidence returns the title, canonical source link, saved metadata and structured attempt evidence. A question-specific request can also return a saved, authorized QuantGuide prompt. Free-text notes and legacy manual statements stay in the tracker.

## On-demand Notion run

Use one Quant Prep HQ chat with the private tracker plugin and the existing Notion connection. Serialize runs across chats. Sync only owner-reviewed candidates. The destination is [Difficult Questions & Weakness Evidence](https://app.notion.com/p/441567c299ee81baaa6fe2208acd73a7), data source `collection://441567c2-99ee-81af-9da7-000bb4582db8` under Quant Interview Prep.

1. Get a small `notion_candidates` page. Review the proposed question records and choose the keys to publish. An eligible question has at least one struggled, hint, or failed outcome. Its proposed record summarizes the most recent difficulty, the latest outcome and assistance denominators.
2. For each selected key, use Notion's data-source rows query with a text `string_is` exact filter on **Tracker key**, inspecting up to two matches. Read **Evidence version** and the row URL. A query failure or incomplete lookup leaves the key pending. If a prior run left an uncertain create, reconcile that key before processing it again.
3. Call `notion_sync_plan` with the candidate question ID, observed match count (2 means at least two), and the existing version if available. Set `uncertainCreate: true` if a prior create started and remains unverified. Compare the returned key with the queried key.
4. For **create**, record the key as pending in the HQ chat before calling Notion create pages with a data-source parent. For **update**, change only the properties in the plan on the uniquely matched page. Leave **Manual notes**, comments and page body outside the write. For **skip**, report current. For **stop**, report the key, relevant page links and reason. Treat unresolved keys as pending on any interruption.
5. After a write, repeat the exact lookup. Confirm a single row and the expected version before marking the item verified. When a create times out, re-query and reconcile a found row by key and version. If no row is visible, leave it pending and have HQ confirm the earlier request did not commit before issuing a new create. Notion has no unique constraint on this text field. A single writer and explicit reconciliation are required. Leave intentional archives to HQ review before re-creating a key.
6. Report counts for verified creates, verified updates, current, and pending or blocked. Include the keys for unresolved writes. A later run starts with those keys and re-reads Notion. Tracker saves and exports continue independently.

The destination schema and exact-key query were verified with the connected Notion tool. Creating the database verified schema-level write access for this connection. Row permission and the live tracker-to-Notion path still need to be tested in the intended HQ chat after deployment. No external integration token, model inference, paid subscription, or schedule is required.

## Verification and cutover

From the Phase 1 development checkout, run:

```sh
cd site
npm run build
./node_modules/.bin/tsc --noEmit --incremental false
TRACKER_REHEARSAL_BACKUP=/path/to/private/account-export.json bash scripts/test-baseline.sh
```

Node 24.18.0 passed the build, TypeScript check and all 22 tests with the retained revision 154 rehearsal export. The compiled Worker test covers unsigned requests, a second account, rejected identity overrides and unknown tools. Synthetic tests cover evidence denominators and Notion write planning after an interrupted create.

Phase 1 cutover still needs a fresh authenticated export, rehearsal against that exact snapshot, and owner authorization. After a permitted deployment, check the Site plugin from the actual HQ chat. Exercise an authorized read, anonymous rejection, platform isolation with a second account, and a reviewed single-row Notion create/update/replay with manual notes. Only assess unattended use after that flow passes.


## Authorized QuantGuide capture

Save the updated Quick Save bookmarklet, sign in to the tracker and open an authorized QuantGuide question with its **Prompt** tab selected. Run Quick Save. Review the captured statement and choose an outcome to save it. If a question already has a statement, the form keeps that version until you choose **Use newly captured prompt** and save. Selecting text before running Quick Save preserves the selection workflow. Manual paste remains available. QuantProf continues to use its existing metadata and fallback behavior.

The extractor checks the Prompt tab's relationship to its panel and matches the nearby visible title to the current URL slug. It reads one positively identified statement block and, when present, an identifiable ungraded choice group. It preserves TeX annotations, paragraph breaks, ordered choices and tab-separated table cells as text in the preview. It rejects ambiguous layouts, graded choice regions, and unsupported media or math without TeX. Hidden and recognized hint, solution and feedback content is excluded. Capture runs in the open browser tab on demand. The statement travels in a bounded URL fragment and is cleared after ingestion. Oversize prompt fragments fall back instead of truncating. Existing bookmarks continue to work without automatic capture.

Only confirmed automatic QuantGuide captures with versioned provenance are returned by the private, account-scoped question evidence tool. If you edit the capture before saving it, it becomes manual text and remains outside tutor retrieval. Summaries, Notion, and candidate lists exclude statement text.

Scrapling's adaptive selectors and element-similarity matching informed the decision to use multiple structural signals. Similarity matching is too permissive for the prompt and solution boundary. The browser already has the rendered prompt and subscriber session, so the implementation needs no Scrapling dependency. [Scrapling repository](https://github.com/D4Vinci/Scrapling)

Chrome inspection covered an available plain prompt and a math prompt after in-site navigation, including the current panel ownership and TeX annotation locations. Automated fixtures covered stale titles, missing or ambiguous regions, ungraded choices, tables and withheld solution or feedback content. The compiled Worker exercised owner retrieval, second-account denial, exclusion from Notion and summary payloads, and withdrawal of tutor access after replacing a capture with manual text. Live multiple-choice and table layouts, actual bookmarklet transfer on iPad/Safari, protected subscriber-only layouts, and the hosted HQ connection still need verification. Production release remains subject to the existing backup and migration gates.
