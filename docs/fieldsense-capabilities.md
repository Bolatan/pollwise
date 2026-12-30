# FieldSense: capability expansion and migration

This is an independently implemented research platform. The comparison uses the publicly documented capabilities of [SurveyCTO](https://www.surveycto.com/) as a functional benchmark, not a copy of its interface or an assertion of full feature parity.

## New in this change

- Brand: FieldSense across application screens, emails, billing, package metadata and default/custom legacy brand display. Existing domain, GitHub repository name, database, JWT cookie, API keys and offline queue identifiers remain unchanged for compatibility. Existing custom organisation names are preserved.
- Cases: managers/admins create pseudonymous, unique per-project references and assign a field agent to one or more surveys already assigned to that agent. Agents navigate to Case management, start assigned visits, and see visit counts. Managers can close/reopen cases, view timestamped visit status history and delete empty closed cases. Case-linked submissions use the same authentication, consent, Nigeria location, project status, QA and offline submission paths. Moving a case-linked survey to a different project is blocked. Deleting a survey removes its case links; existing case records are retained.
- Reference datasets: project-linked tab-separated data, up to 30 columns, 2,000 rows, 500 characters per cell and 500,000 total cell characters. Managers/admins can create, inspect, replace, delete or export CSV; formulas are escaped in CSV. Admins can create a dropdown question by copying a dataset column into the current survey version (2–100 distinct nonempty options, no commas). No dynamic joins or respondent profile prefill. Do not store sensitive personal data in these datasets. Lists cap at 500 entries; case visit history at 500 visits.
- Form rules: optional hints, numeric minimum/maximum, text length, minimum/maximum multiple-choice selections, and conditional visibility driven by a prior visible answer (equality, inequality, membership and numeric comparison); checked in interview interface and server. Optional skipped/unanswered questions are not constrained; use Required separately.
- Timing audit: configurable per question minimum seconds; timing is captured only after informed consent, only configured visible question timings are retained. Short/missing timings are advisory flags when QA is required. Client reported timings are not tamper-proof. QA review decisions append a status/note/reviewer/date record; prior decisions made before deployment are not reconstructed.
- Design: retains the Lagos-inspired styling, with square corners on action buttons and interview controls.

## Existing capabilities retained

Research projects and milestones, integrated questionnaire builder, questionnaire versioning and manual or AI-assisted question drafting using Groq by default, optional OpenAI, client reports, agent assignments and quotas, attendance, all Nigerian states/FCT and LGAs, consent-based GPS, photos/audio/video/file uploads in MongoDB, offline queue of completed interviews, quality approval/rejection/return, analytics, NPS/cross-tabs, CSV/XLSX/PowerPoint and PDF printing, email/webhooks/API, finance and expenses, team/client administration, billing, role permissions, MFA and optional Microsoft/Google sign-in.

## Remaining parity gaps

Native Android/iOS collection apps, fully disconnected form installation, encrypted on-device storage, resumable offline drafts, local device-to-device transfer, advanced XLSForm imports/exports, repeat groups, complex formulas and randomisation, multilingual form translations, dynamic cross-form data prefill and joins, barcode/signature/drawing and sensor integrations, dedicated telephone collection channels, field audit event streams and audio audits, discrepancy correction and review version comparison, saved analytics views and external publishing connectors, granular organisation/project permissions, case reassignment and scheduling, independently verified security certification and public-key end-to-end encryption are not included. Existing browser offline queue requires a loaded questionnaire and authenticated session before going offline; closing a case before unsent interviews synchronise may require reopening before retry. No certification or legal compliance is implied.

## Deployment and verification

No new environment variables or services. Existing required values: MONGODB_URI, JWT_SECRET, APP_URL. Refer to [research workspace setup](research-workspace.md) for optional AI, mail, billing, OAuth and MongoDB media encryption settings. No Cloudinary or Redis. New MongoDB collections and optional fields are additive; back up first, ensure indexes are created and test with staging data. Existing deployment URL is intentionally not renamed.

Run `npm test` (or `pnpm test`), `pnpm install --frozen-lockfile`, `pnpm build`. Verify in staging: project with assigned agent, create case, start and submit a visit with consent, inspect QA review history, close/reopen case, confirm unassigned agent/client cannot access case/dataset endpoints, test dataset dropdown import and CSV export, and confirm queued legacy interviews can still sync. Local dependency installation was blocked by unavailable package mirror metadata, so a production build and live MongoDB/browser integration tests have not been verified.

Public self-service collection is documented in [Public surveys](public-surveys.md).
