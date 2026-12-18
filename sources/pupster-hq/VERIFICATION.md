# Pupster HQ 1.3.0: repair and verification

## Requested changes

- Website is removed from the HQ module list, analytics, data tables and data API. Its old URLs report that the module was removed. Existing database records are retained for recovery.
- Security is part of Settings: password and username changes, protection details, session revocation and audit activity. Old Security bookmarks redirect to Settings.
- Profiles use three independent columns, each with its own module order and height. Modules move vertically and horizontally using drag-and-drop or arrow buttons. Arrange / swap offers explicit placement; Shift-drop swaps two modules.
- New staff account creation also creates that account’s profile, default three-column layout and checklist state in the same transaction. Older accounts gain any missing defaults without overwriting their existing profile edits.

## Module repair pass

| Area | Repairs and verification |
| --- | --- |
| Profiles | Independent columns, saved moves/swaps, custom module placement, checklist persistence, zero position/opacity values and private file uploads. |
| Contacts | Refreshes from accepted server records and restores the canonical view after a rejected save. |
| Job sheets | Saves selected apps, parts and time entries; time-entry staff selectors populate; parts accept a real reference; resetting clears added rows; View displays the saved details. Approval labels reflect committed status. |
| Calendar | Date validation and approval labels; accepted server changes refresh the event view. |
| Kanban | Re-renders accepted records and rollback state rather than leaving a failed move visible. |
| Projects | Uploaded images and attachments store real bytes; attachments have download links. Canonical saves/rollbacks refresh the board. |
| Discover | Current projects occupies the large middle panel; the compact Create project shortcut and updates are beside it. Create project opens the actual project editor. |
| HR | Staff names and selectors use real accounts. Payroll gross/deductions/net, edits, status and removal keep source, summary hours and wages together in one guarded transaction. A simulated concurrent dependent edit proves rollback. |
| Invoices | Server-calculated NZD cents, mixed GST and discounts, linked receipts, overpayment checks, valid dates/numbers, printing and recipient-confirmed email. Private attachments remain separate from small email-delivery snapshots. Provider errors leave drafts unissued. |
| Payments, wages and staff hours | Pending/reversed receipts are excluded, received payments reconcile to invoices without double counting, cents are retained, pending hours and payroll summaries are excluded from approved daily hours, linked payroll rows require edits through HR. |
| Reports and analytics | Website displays removed, inaccessible staff app links hidden, record refreshes repaired, CSV formula-like text escaped. |
| Login hours and email | Active/idle/hidden-tab accounting, overlapping tabs, team/own privacy, CSV report, NZ daylight-saving boundaries, encrypted sender settings, verified recovery addresses, neutral throttled requests, token expiry/replay, password/session invalidation and invoice send idempotency. |
| Messaging and teams | Existing participant checks, team isolation, account pausing, first sign-in and session revocation regression checks pass. |
| Storage and performance | Bootstrap reads the record scopes together; public static assets do not query the database. Record-size checks stay below the cloud database row limit. |

## Approval verification

16 focused checks exercise submission, approval, decline, permissions, self-review rejection, stale records, concurrent approve/decline and duplicate approval, failure rollback, atomic payroll, team/own privacy, CSRF, metadata pagination and record loading. A review note, decision, audit and shared data now commit in the same transaction. The review screen shows readable additions, changed fields and removals and marks stale requests.

`APPROVAL-CHECK.md` contains a repeatable check and manual walkthrough. The launcher packaging gate runs the isolated approval tests before building the HQ app. The Mac wrapper integrates printing, downloads, file selection and the local authenticated backend; native compilation is a target-Mac check.

## Automated verification

`npm test` passes 93 regression checks. It exercises security and permissions; save/reload for 21 data areas; profile creation and backfill; horizontal/vertical moves, exact swaps, empty columns and saved reloads; private and team file access; finance restrictions; upload and record limits; asynchronous rapid saves and rollback; and retained analytics adapters.

`node scripts/check-pages.mjs` checks 16 active HTML documents and their JavaScript, direct assets, duplicate element IDs and removed personalisation. The Worker build is validated with its append-only database migration.

File uploads are limited to 1 MB per file. Files are stored separately from profile/project/invoice records, with access checked on every download. Older filename-only attachments need their original files re-attached.

## Verification boundaries

The previous cloud-browser attempt reached the private ChatGPT sign-in gate; authenticated visual inspection remains dependent on the owner’s browser sign-in. Automated API and layout-model tests do not replace device-by-device visual testing.

The local HTTP runtime is verified on Linux with Node 24, including real login/password rotation, mail-key creation and permissions, new assets and Discover markup. The generated Worker is also exercised with a D1-compatible SQLite adapter for login, password rotation, mail bindings, asset decompression and activity reporting. Mac/Windows command files and final integration into a separate Pupster Launcher binary still need a run on those target environments. Local and hosted installations use separate databases.

This is a repair pass with regression coverage, not a guarantee that the software has no remaining defects. No real email sender credentials have been supplied, so delivery to an actual inbox remains unverified. Email tests use an isolated transport with no external messages. No payment provider or tax/payroll filing service is connected.

## Local desktop default

The Mac app starts the local service automatically. Bundle mode is local, with no hosted workspace URL or hosted sign-in. A real isolated HTTP test checks local launch, a staff submission and approval, and account/record persistence after restarting the service. Native app compilation and window behaviour remain target-Mac checks.
