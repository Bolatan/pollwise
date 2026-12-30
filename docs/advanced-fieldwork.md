# Advanced FieldSense fieldwork

Builds on PR #15. MongoDB remains the application database and media storage; no Redis, Cloudinary, native mobile app, new security subsystem or external media store is required.

## Structured forms

Import an XLSForm workbook with survey, choices, optional settings and external sheets. The extended bounded profile accepts nested image, audio, video, file, signature, geopoint, geotrace, geoshape, orientation, motion, battery, range and rank rows. Each sensitive field requires distinct respondent permission and the interview itself requires consent. Media is stored through the existing MongoDB StoredFile mechanism; nested answers store a file reference and consent instead of the data URL. Admin results link to the file via the existing authorised download route. Public and telephone structured-sensitive forms remain blocked from submission; the encrypted browser collector can capture offline. Client exports and external integration datasets omit sensitive structured questions in full. Media is not editable through QA correction; original attachments remain intact.

Declare a range using parameters such as `start=0 end=10 step=2`. Built-in field extension registry: appearance `fs:slider` or `fs:rating` for range, `fs:colour` or `fs:barcode` for text. New plugins are reviewed and registered in source (no arbitrary remote JavaScript). Browser/device APIs vary: orientation, motion, battery and GPS may be unavailable or require HTTPS and browser permission. GPS traces/shapes are manually collected vertices, not silent background tracking; maximum 100 vertices. A shape is not automatically closed in the collected response.

XPath adds selected-at, join, position(), position(..), last(), indexed-repeat (earlier repeat references within the bounded evaluator), translate, int, boolean-from-string, math and deterministic ISO date-to-decimal functions. Repeat aggregation alignment is preserved when fields are hidden. The engine deliberately rejects unsupported constructs; this is not complete XForms/ODK/SurveyCTO compatibility (arbitrary XPath axes, instance XML, all calculations and widget appearances remain outside this profile). No runtime evaluation or remote code.

## Offline cross-survey prefill

1. Assign both surveys to the same case/agent and configure compatible mappings in Survey design follow-up settings.
2. In the source interview, obtain explicit separate permission for approved mapped answers to be preloaded into an encrypted offline vault. Legacy answers do not automatically grant this permission.
3. Online, select the assigned target case and choose **Prepare previously authorised offline case prefill** before downloading. Only the latest approved source response with general consent, explicit offline reuse permission, matching versions and allowed non-free-text field mappings can supply data.
4. Disconnect, unlock the existing vault and start the case interview. Obtain fresh consent for participation and prior-answer reuse, then choose **Load encrypted offline prefill**. Confirm each answer. Snapshots expire 48 hours after preparation and are removed on vault unlock; downloads expire after seven days. No prefill retrieval network call is needed when a valid snapshot is present. Sync still rechecks assignment, case and questionnaire. Offline snapshots cannot receive immediate remote revocation; prepare just before fieldwork. No previous media, GPS, names or free-text fields are copied.

## Spatial analytics

Research workspace > Analytics > Spatial analysis: filter approved, consented GPS answers by date and all/radius/Polygon or MultiPolygon GeoJSON. Computes Haversine distance, point-in-polygon including holes, response count, mean reported accuracy, density cells (0.1/0.25/1 degree), selectable map extent and aggregate GeoJSON export. Geometry upload accepts a single feature, maximum 2,000 vertices, 10,000 responses per date range. Antimeridian polygons are unsupported. Boundary overlay and density grid use local SVG; there is no commercial map tile service or external transmission of respondent coordinates.

## Optional direct provider integrations

No new mandatory environment settings. Every provider action is explicit, requires an existing authorised administrator or assigned phone agent, and is disabled until configured. Provider tokens remain server-side; no call or publication happens during deployment. Existing provider scripts and manual workflows remain available.

- **Twilio Voice**: `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM_NUMBER` (E.164), `TWILIO_AGENT_NUMBERS` (JSON object mapping existing agent email to pre-authorised E.164 number). Field agent confirms permission to contact and clicks Connect via VoIP. Provider calls the configured agent first, then bridges to the task contact; no recording, no arbitrary dial input. Provider call status is the first leg's status, not proof of a respondent interview. External interview participation consent and task disposition are still required. Verify trial restrictions, approved telephone numbers, geographic permissions and possible call charges.
- **Google Sheets**: `GOOGLE_SHEETS_CLIENT_EMAIL`, `GOOGLE_SHEETS_PRIVATE_KEY` (service account PEM, newline or escaped newline), `GOOGLE_SHEETS_SPREADSHEET_ID`. Enable Sheets API, share only the intended spreadsheet with the service account. Admin selects survey/date/layout and confirms publication. Creates a new tab (never overwrites existing data) and writes RAW values. A failed write can leave a blank tab. Google Sheets is an explicit export destination, not application storage.
- **Power BI**: `POWERBI_TENANT_ID`, `POWERBI_CLIENT_ID`, `POWERBI_CLIENT_SECRET`, `POWERBI_WORKSPACE_ID`, `POWERBI_DATASET_ID`. Configure service principal access and existing FieldSense connector credentials in Power BI Service first. The button requests configured dataset refresh; provider acceptance is not refresh completion. License/capacity restrictions still apply.
- **Zapier**: `ZAPIER_WEBHOOK_URL` (exact HTTPS hooks.zapier.com/hooks/catch/... destination). Admin confirms export, and the configured hook receives approved/consented data as JSON (1 MB limit). Configure destination authorization and response-ID upsert in Zapier. Acceptance does not guarantee downstream workflow success.
- Existing SPSS/Stata local file tools remain available. No provider-native OAuth marketplace app, WebRTC embedded browser dialer, arbitrary third-party plugin runtime or licensed statistics software is bundled.

References: [Twilio Call resource](https://www.twilio.com/docs/voice/api/call-resource), [Sheets API write](https://developers.google.com/workspace/sheets/api/reference/rest/v4/spreadsheets.values/update), [Google service account authentication](https://developers.google.com/identity/protocols/oauth2/service-account).

## Verification

Run `npm test` and `npm run build`. Unit tests exercise nested attachment transformation, consent, sensor/plugin ranges, offline snapshot expiry/version, polygon/radius calculations and mocked native provider responses. A live microphone/camera/sensor, actual Twilio call, provider account permissions and real external publication require configured test accounts and explicit authorisation; they are not exercised by automated tests. The Vercel preview build is separate from these external runtime checks.
