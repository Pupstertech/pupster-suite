# Approval checks for Pupster HQ 1.3.0

16 focused checks pass using real authenticated requests against a disposable in-memory database. No real staff accounts, records, passwords or outgoing messages are used.

Verified: staff submissions remain pending; another admin can approve; declining leaves shared records unchanged; staff cannot review; Regional Admin cannot review their own request; stale proposals cannot replace newer work; concurrent approve/decline and duplicate approval produce exactly one decision; a storage failure rolls back the records, versions, status and review history together; payroll approval saves source, matching hours and wages atomically; team and account privacy; CSRF and anonymous request rejection; queue pagination and selected-record loading; direct Senior Admin and private profile saves; readable change comparisons.

The fix makes the shared records, decision, review note and audit entry one transaction. The review page loads the selected change before enabling Approve, shows changed fields, and marks stale requests as out of date. A decline may include a note for the submitter.

## Repeat the automated check

From this folder, with Node 22.13 or newer:

```sh
node --test tests/approvals.test.mjs
```

The launcher update includes Check-Approvals-Mac.command. It downloads a checksum-verified Node runtime into its own build cache and runs these same checks. Packaging HQ also runs the check first, and stops if it fails.

## Confirm it in the app

1. As Senior Admin, create a Staff account under Teams → Add person. Complete that account’s first password change in another browser profile or private window.
2. As Staff, add a contact called “Approval check”. The app should say it was submitted for approval. The contact must remain absent from shared Contacts.
3. As Senior Admin or another Regional Admin in the same team, open Approvals → View changes. Confirm the proposed contact appears, choose Approve and add an optional note. Refresh Contacts and confirm the contact is now saved.
4. Repeat with another contact and choose Decline. That contact must stay absent. The submitter can see the decision and review note under Approvals.
5. As Regional Admin, submit a change and confirm your own Approve/Decline buttons are absent. Another admin must review it.

Senior Admin edits save directly. Use a Staff or Regional Admin account to exercise the approval queue. Profile edits are private and save directly.

Automated checks verify the approval backend and comparison logic. The local HTTP startup test also verifies accounts and approved records after restarting the service. For the manual steps, keep the HQ window open and use http://localhost:4387 in another browser profile on this computer. Native Mac compilation and window behaviour must be verified on the target Mac.
