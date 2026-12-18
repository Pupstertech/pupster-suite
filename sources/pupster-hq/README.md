# Pupster HQ 1.3.0

Pupster HQ is a standalone Pupster workspace prepared for the Pupster Launcher. This replaces the supplied incomplete PHP overlay with a runnable app. It does not need Hostinger, PHP, Composer, MySQL or an npm dependency install.

## Start

Requires Node.js **22.13 or newer**. Node 24 was used for verification. For an older Intel Mac, use a Node release that supports its macOS version. A launcher distribution should bundle its compatible Node runtime.

- Mac: open `Start-Pupster-HQ.command`.
- Windows: open `Start-Pupster-HQ.bat`.
- Terminal, inside this folder: `npm start`, then open `http://127.0.0.1:4387/`.
- To start and open the browser from Terminal: `node scripts/launch.mjs`.
- If macOS removed the command file’s executable flag: `chmod +x Start-Pupster-HQ.command`.

First sign-in: **username `admin`, password `admin`**. A new password of at least 12 characters is required before any workspace data is accessible. Change the username later under **Settings → Account → Username → Change**. Password changes, active sessions and security activity are together under **Settings → Security**.

The app creates the first account only when its database is empty. Restarting, updating or rebuilding does not reset an existing account.

## Launcher integration

`launcher.json` provides the module ID, icon, runtime requirements, health check and start command. The parent launcher should run `server/local.mjs` with a compatible bundled Node executable, wait for the health endpoint, and open the entry URL in its web view. It should stop the child process when appropriate.

The package is prepared as an independent launcher module. It does not modify or rebuild a separate Pupster Launcher checkout, and is not a signed/notarised Mac application or DMG.

Pupster HQ runs locally on this computer. The launch command always starts or opens the loopback service. Each computer has its own database; records are not automatically shared between computers.

## Data

SQLite data is saved separately from the app:

- macOS: `~/Library/Application Support/Pupster/HQ/workspace.sqlite`
- Windows: `%LOCALAPPDATA%\Pupster\HQ\workspace.sqlite`
- Linux: `~/.local/share/pupster/hq/workspace.sqlite`

Override with `PUPSTER_HQ_DATA_DIR`. Keep the database and its WAL/SHM sidecars together while the app is running. For a simple file backup, stop the app before copying its entire data folder.

Do not delete the data folder to update the app. Replace the application files and restart.

## What changed

- Real username/password verification replaces browser-only sign-in and fake unlock/reset/verification controls.
- First-run credentials match the requested `admin` / `admin`, with mandatory password replacement.
- Passwords use random salts and a versioned six-stage PBKDF2-SHA256 derivation, totalling 600,000 iterations. Only derived hashes are stored.
- Opaque sessions are stored hashed on the server. Cookies are HttpOnly, SameSite=Strict, and Secure under HTTPS. Sessions expire after 30 idle minutes and have an absolute lifetime.
- Every protected page and API checks active account status, team membership and server-side role permissions. Browser edits cannot grant access.
- CSRF and cross-origin checks, prepared SQL statements, input validation, restrictive content policy and login throttling protect the request paths.
- Senior Admin can create teams and accounts, edit roles, pause accounts, reset temporary passwords and manage team members. Removing access invalidates affected sessions.
- Creating a staff account creates its own profile, checklist state and default three-column layout. Its photos, colours, custom modules, qualifications and whiteboard belong to that account. Older profiles receive missing defaults without losing existing edits.
- Enable **Edit layout** to drag modules across or within the three independent columns. Arrow buttons and **Arrange / swap** also work with keyboard and touch. Hold Shift while dropping onto another module to swap their positions.
- Conversations are restricted to their participants and active team. Authors come from the authenticated account.
- Operational data is separated by team. Staff and Regional Admin changes queue for review; another admin must approve them. Senior Admin work saves directly.
- Record versions prevent silent overwrites between windows. Failed saves show a visible error and reload the canonical data.
- Pupster logos, yellow/black branding and generic defaults replace the old personal business details.
- Existing operational pages remain available: contacts, job sheets, CRM, calendar, Kanban, HR, invoices, accounting, data tables, analytics, projects and Discover.
- Website is removed from HQ. Security is included in Settings.
- Profile, project and invoice uploads store real files, with download access enforced by account/team/finance permissions. Each file may be up to 1 MB.
- The audit repaired checklist saving, dropped job fields, empty staff selectors, false approval labels, stale views after saves and filename-only attachments. See `VERIFICATION.md`.

## People, teams and login hours

The Senior Admin sees **Teams** in the navigation. Other users see **Team**. In that area, use **Add person** to create a user, **New team** to create a team, or **Edit** on a team card to rename it. New users receive a private profile automatically. **Settings → People & teams** links directly to these controls.

**Teams / Team → Login hours** shows signed-in and estimated active hours, with a date filter and CSV export. Admins can see members of their current team; staff can see themselves. Dates use Pacific/Auckland, including daylight-saving changes. Active time pauses when the tab is hidden or after five minutes without interaction. Concurrent tabs count once. Passive message polling does not extend the sign-in idle timeout. Tracking starts when this version is used, with no fabricated historical active hours. Login estimates do not create approved work hours or wages.

## Connect email

1. As Senior Admin, open **Settings → Email**.
2. Verify a sender domain in Resend and create a sending-only key for that domain. Enter the sender name, sender email, reply mailbox, app address, service key and your current HQ password. The app uses the Resend HTTPS API in both runtimes; this does not connect a mailbox inbox.
3. Under **Settings → Account**, add or verify your recovery email. Confirm the link received in that inbox.
4. Use **Send a test to me** to test delivery to your verified recovery address.
5. Each staff member should verify their own recovery address after first sign-in. Admin-created email addresses start unverified. Password resets are available from **Reset password by email** on the login screen. Senior Admin temporary-password resets remain available under **Teams → People**.
6. On **Invoices**, save an invoice with the client's email, then choose **Email invoice** and confirm the recipient. Only Senior Admin can send an approved invoice. The service acceptance message does not claim inbox delivery. Print is also available, including the browser's Save as PDF option.

No service key or real sender account is bundled. Mail was verified with an isolated mock transport; no real invoice, verification or test messages were sent during development. Resend setup: https://resend.com/docs/dashboard/domains/introduction and https://resend.com/docs/dashboard/api-keys/introduction.

Service keys are encrypted with AES-GCM before database storage. The local app generates a separate `mail.key` in its data folder with owner-only permissions. Keep it in a secure backup with the database; if the key is lost, reconnect the sender.

Email sending uses the configured email service and needs an internet connection. Recovery links for this local app open on the computer running HQ. The desktop app uses its own local sign-in and data folder.

## Accounting workflows

Invoices recalculate totals on the server in NZD cents, with discounts applied before GST. Draft and cancelled invoices do not add issued debt. For a new receipt, use **Staff & client records → Client payments**, select the invoice, and choose Received. Pending and Reversed receipts do not reduce debt. Changing a receipt's status updates the linked balance. Unallocated receipts stay separate; opening/manual receipts on an imported invoice are added once. Do not enter the same receipt in both places.

Overpayments, duplicate invoice numbers, mismatched client links, invalid dates and unsupported GST rates are rejected. A paid invoice's payments must be reversed before cancellation. Remove a linked payment before removing its invoice. Legacy filename-only attachments need reattaching.

HR payroll creates or updates its matching payroll-summary hours and wage rows atomically. Edit its status and values in **Human resources → Payroll**. Remove it there to remove its matching rows. Payroll-summary hours are displayed in the hours register but excluded from approved daily work-hour totals, so payroll does not count the same work twice. Net pay is gross less the entered deductions. Approved work hours, login estimates and payroll summaries remain separate. These features track records; no bank payment, tax deduction calculation or payroll filing integration is connected.

## Approvals

Open **Approvals → View changes** to compare a proposal with current team records. Approve becomes available after loading the changes. Approve or Decline can include a review note. Out-of-date requests cannot overwrite newer work. Concurrent reviewers cannot produce conflicting decisions. Financial changes and their matching approval status commit together.

Read `APPROVAL-CHECK.md` for the 16 focused checks and a short manual confirmation procedure. In a native Pupster HQ Mac build, invoice printing uses the system print dialog and attachments/CSV exports use a save dialog. The launcher update includes the app, its verified runtime and its launcher entry. Clicking Pupster HQ opens its local desktop window automatically. No mode flag or hosted sign-in is required.

## Verification

Run `npm test` for 93 security and workflow checks, including local startup and persistence after restart. Run `npm run validate` for script syntax, duplicate IDs, direct local assets and removed personalisation. The Node source app needs no build step. The Mac desktop bundle is built by the Pupster Suite HQ helper.

See `VERIFICATION.md` for tested coverage and boundaries.
