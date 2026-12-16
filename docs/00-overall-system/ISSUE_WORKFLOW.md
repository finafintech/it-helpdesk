# Issue Workflow

## Implemented lifecycle
`Draft -> Submitted -> In Review -> In Progress -> Waiting -> Resolved`

Plus `Cancelled` as an alternative terminal state. `Resolved` and `Cancelled` are final and locked.

- `Draft` is created by an agent/administrator through a requester link. It is hidden from requesters' authenticated API access until submitted.
- The requester submits a draft through the single-use link, which moves it to `Submitted`.

## Implemented transitions
| From | Allowed to |
|---|---|
| Draft | Submitted (link), Cancelled |
| Submitted | In Review, In Progress, Cancelled |
| In Review | In Progress, Waiting, Cancelled |
| In Progress | Waiting, Resolved, Cancelled |
| Waiting | In Progress, Resolved, Cancelled |
| Resolved | — (terminal) |
| Closed | — (terminal) |
| Cancelled | — (terminal) |

- Only agents and administrators may change status. Requesters cannot.
- Every transition is validated in the API; invalid jumps return `400`.
- Entering `Resolved` sets `resolved_at`; entering `Closed` sets `closed_at`; leaving either clears the timestamp.
- Each status change writes an `issue_history` row with actor, old value and new value.
- `Resolved` and `Cancelled` are locked: no field, assignee, attachment or status updates are accepted by the API or shown in the UI.
- Cancelling an issue requires a reason; it is stored on the status-change history row and shown in the activity timeline.

## Priorities
`low`, `medium`, `high`, `critical`. Agents and administrators may change priority at any time. Requesters may set priority when creating an issue and while their issue is still submitted.

## Environment and project
Every issue is classified at submission:

- **Environment:** defined per project (for example `Production`, `UAT`, `Staging`).
- **Project:** `Digital`, `CBS`, `BPC`.

Administrators manage each project's environments on the **Projects** page. Only active environments for the issue's project can be selected. Agents and administrators may reclassify an issue at any time; requesters may change the values only while their issue is still `Submitted`. Both fields can be used as list filters, and changes are written to the issue history.

## Categories
- Administrators manage categories.
- Each category belongs to one project (`Digital`, `CBS`, `BPC`); only that project's categories can be selected on an issue.
- Category names are unique within a project.
- Inactive categories stay on existing issues but cannot be selected for new or edited issues.
- Categories are never hard-deleted in the MVP.

## Required issue information
- Reference number (`ISS-000001`, derived from the issue id)
- Subject (5–200 characters)
- Description (10–10,000 characters)
- Category (active category required)
- Environment (Production / UAT)
- Project (Digital / CBS / BPC)
- Priority
- Requester
- Assignee (optional)
- Created / updated timestamps, resolved / closed timestamps
- Status
- Attachments (optional)

## History and audit events
`issue_history` records: `created`, `intake_created`, `submitted_via_link`, `updated` (field-level), `status_changed`, `vendor_status_changed`, `assigned`, `attachment_added`, `jira_linked`, `jira_sync_failed`. Each row stores the actor, field, previous value, new value and timestamp. The issue detail page renders this as an activity timeline.

## Public magic links
**One ticket, one link.** The same `/share/<token>` URL has three stages:

- **Intake:** while the ticket is `Draft`, the link opens the requester form without an account. Single submission.
- **Waiting:** after submission the link shows a confirmation page; no vendor actions are available.
- **Vendor access:** an agent/admin enables vendor access on the same link. Vendors can then read the ticket and attachments, add investigation notes and move the ticket to In Review / In Progress / Resolved. Once the ticket is **Resolved**, the vendor status control is hidden and further vendor status updates are rejected; notes remain available.

The token is a random 32-byte value. Only its SHA-256 hash is stored for lookup, plus an encrypted copy so the helpdesk can re-copy the same link. On a draft or submitted ticket, **New requester link** (or `?new=true`) revokes the previous active link and issues a fresh 7-day requester link with vendor access off. Requester links start at 7 days; enabling vendor access extends the same link to 30 days. Vendor notes are stored in `issue_comments`; vendor status changes are recorded in `issue_history` with the actor shown as Vendor.

## Jira posting
Each project has its own optional Jira connection (base URL, project key, issue type, auth type and token). On creation the requester can tick **Also create this issue in Jira**; the option only appears when the selected project has an enabled connection.

- The local issue is created first, then posted to Jira synchronously (10-second timeout).
- Success stores the Jira key/URL and `jira_sync_status = synced`, with a `jira_linked` history entry.
- Failure keeps the local issue, sets `failed` and stores a truncated error, with a `jira_sync_failed` history entry. The user sees a warning on the issue.
- Later changes to the issue are not pushed back to Jira (one-way creation only in this MVP).

## Not implemented yet
Vendor visibility, comments and internal notes, SLA timers, notifications, requester cancellation, reopened state, and configurable statuses/priorities. See `docs/07-development/DEVELOPMENT_ROADMAP.md`.
