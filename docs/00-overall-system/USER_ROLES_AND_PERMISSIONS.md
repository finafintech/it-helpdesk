# User Roles and Permissions

## Roles in the MVP
- **Requester** — submits and follows their own issues.
- **Helpdesk agent** — works the full queue, assigns issues, changes status/priority/category.
- **Administrator** — everything an agent can do, plus category management.
- **Vendor user** — not implemented (Phase 3). The database role check does not include it.

Each user has exactly one role. Multiple roles have not been implemented.

## Implemented permission matrix
| Capability | Requester | Agent | Administrator |
|---|---|---|---|
| Sign in / view own profile | Yes | Yes | Yes |
| Create issue | Yes | Yes | Yes |
| List / search issues | Own only | All | All |
| View issue detail and attachments | Own only | All | All |
| Edit subject, description, category, priority | Own issue while `submitted` | Any issue | Any issue |
| Change status | No | Valid transitions only | Valid transitions only |
| Assign / unassign issue | No | Yes, to active agents/admins | Yes, to active agents/admins |
| Upload attachment | Own issue while `submitted` | Any issue | Any issue |
| Download attachment | Issues they can view | All | All |
| Manage categories | No | No | Yes (create, edit, activate/deactivate) |
| Create a draft ticket + requester link | No | Yes | Yes |
| Create a vendor link | No | Yes | Yes |
| Fill a ticket through a requester link | Public link holder (no sign-in) | — | — |
| View/add vendor notes, move vendor status | Public vendor link holder (no sign-in) | — | — |
| Delete categories | No | No | No — deactivate instead, so existing issues keep their category |
| View issue history | Issues they can view | All | All |

## Data access rules
- All rules are enforced in the API; the UI only hides actions for usability.
- Requesters receive `404` for issues they may not see instead of `403`, so they cannot probe other users' issue ids.
- Attachments are only downloadable through the API and only when the caller can view the parent issue.
- Administrative actions require the `admin` role server-side.
- The API resolves the current user and role from the database on every authenticated request, so deactivation and role changes take effect without waiting for token expiry.

## Open decisions
- Whether users can hold multiple roles.
- Whether vendor organizations can have multiple accounts and how vendor isolation is modelled.
- Whether requesters may cancel their own issues or reopen resolved ones.
