# Incoming WebRTC, geographic analytics and offline collection

This increment retains MongoDB-only server persistence, existing encryption, the square-corner interface, the existing Groq defaults and mandatory informed respondent consent. No Cloudinary, Redis or new mobile app. All new provider functionality is opt-in.

## Incoming telephone calls

Keep the previously configured outbound Voice variables (see `xpath-plugins-webrtc.md`) and add:

- `TWILIO_INBOUND_WEBHOOK_URL`: exact public HTTPS URL ending in `/api/telephone/webrtc/inbound`, e.g. `https://pollwise-three.vercel.app/api/telephone/webrtc/inbound`.
- `TWILIO_INBOUND_ROUTES`: JSON object mapping dedicated Twilio telephone numbers (E.164) to the MongoDB ObjectId of an existing authorised field-agent account. Maximum ten numbers. Example with placeholder: `{"+2348012345678":"aaaaaaaaaaaaaaaaaaaaaaaa"}`. Use your actual Twilio number and agent ID, not the example.

Configure each incoming number's Voice webhook as POST in Twilio Console (direct webhook, not a TwiML application). Keep the existing separate outbound TwiML app webhook. Calls arriving at the inbound URL must carry a valid Twilio signature, correct account, inbound direction and mapped destination. The agent must still be a verified field-agent at call time. The server returns only a configured receiver identity, never arbitrary routing; no recording or automatic case creation.

In Telephone interviewing, the mapped field agent selects **Receive calls**, permits microphone access and stays on the page. Accept, decline, mute, hang up or go offline. The SDK refreshes its five-minute incoming-only token. Incoming receiver identities are separate from outgoing dial identities. An incoming caller may not be a survey participant; verify identity and obtain informed consent separately. Open the correct assigned interview in a separate tab to retain the call. Calls do not automatically match caller IDs to cases. No background ringtone when browser is closed, no queue or voicemail, no caller number or audio saved.

An administrator can select **Check live configuration (no call)** in Telephone interviewing. The check uses read-only Twilio API requests to verify the account, outbound app's URL/method and incoming numbers' webhook configuration; no secrets returned or paid test call initiated. Mocked tests verify these requests. An actual test requires authorised Twilio credentials, a configured DID, browser microphone permission, an assigned field agent and an authorised test caller. Test register, ring, accept, mute, hang up, expiry, invalid signature, and unconfigured numbers; then test the existing outbound flow. Provider usage charges may apply. No live call or account request was made in this execution environment.

## GIS and geographic coverage

Research workspace > Analytics > Spatial analysis: density heat grid or aggregate clusters (rebinned existing density cells by extent; no raw coordinates returned). Boundary coverage accepts 1–100 named Polygon/MultiPolygon GeoJSON features, maximum 10,000 vertices overall, 1 MB upload. Results count approved consented GPS responses within each area; overlapping areas are counted separately and reported, unmatched locations are shown, polygon holes are respected. Date filter and aggregate GeoJSON export available. Maximum 10,000 responses per query. Use accurate, licensed user-supplied geographic boundaries. A local pan/zoom choropleth renders the uploaded layer, no street tile requests. No built-in nationwide boundary dataset or commercial basemap.

Download **offline boundary layer** (geometry/name only) and import in the offline collector. The encrypted vault keeps the layer and draws it offline. Optional consented GPS position is displayed locally and classified against downloaded areas, not sent to a third-party map provider; the usual submission GPS consent governs MongoDB storage. GPS accuracy and boundary precision can affect classification. No automatic rejection based on geofence.

## Analytics workbooks

Select one to five survey questions across current questionnaire versions. Numeric fields show mean, median, minimum/maximum, standard deviation, quartiles (in JSON export), missing values and 1.5 × IQR outliers (minimum ten values). Fixed-choice questions show counts and percentages, visibility and missingness; multiple-choice percentages can exceed 100%. Only approved/legacy-approved consented responses; hidden questions, incompatible versions and free-text/media fields excluded. These are aggregate, not row-level joins, weighted sampling or inference. 2,000 responses/3 MB per metric limit. Save up to 30 private configurations per authorised analyst, rerun or export aggregate JSON. Existing scheduled quality summaries and provider exports remain intact.

## Offline collection

Refresh assignments online, choose download mode (case packages, surveys or both) and optionally request previously authorised offline prefill. Download up to 50 distinct form/case packages, with a seven-day form expiry. Bulk preparation reports unavailable packages or snapshots; no prefill without documented consent and fresh consent at interview. Downloaded case packages show due dates and pending response counts; expired forms and obsolete assignments are checked at server sync. Delete packages without deleting queued interviews. The existing encrypted export/import works for trusted device transfer; encrypted boundary layer can travel with it. Vault plaintext is capped at 70 MB before encryption and queue at 500.

Each downloaded form gets ten server-signed audit sampling slots valid for sync for 30 days. Where selected and separately consented, the browser can record a bounded audio audit, stop or withdraw, encrypt the recording with the response and sync it to existing MongoDB media storage. No recording is retained in unfinished drafts. Response IDs are independent of audit proofs to avoid accidental duplicate submissions when a vault is copied. Slot proofs are authenticated and bound to survey/agent/version; repeated copies of a vault can replay the sampling designation, so do not share an active vault between field agents/devices. If slots are exhausted, interviews remain available but no preselected offline audio prompt is provided; QA can flag missing selected recordings. If configuration changes or proof expires before sync, supervisor review may be necessary.

Each pending interview gets a sync result and retry action. Permanent validation/version/assignment conflicts stay encrypted for review; automatic retries only attempt transient failures. Existing request/media size cap still applies. There is no direct local-Wi-Fi server, chunked/resumable upload protocol, offline server-side case creation/reassignment or multi-draft editor. Native apps remain deferred.

Run `npm test`, `npm run build` and verify Vercel preview. Stage-test signed webhooks, live inbound/outbound calls, actual browser recording/permissions, offline launch and resync, map boundary holes, overlap, and role restrictions with non-production data.
