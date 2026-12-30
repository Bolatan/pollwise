# Extended XPath, executable fields and WebRTC

This update is additive. Existing forms keep their deterministic legacy XPath profile, existing browser/offline collection paths and MongoDB-only persistence. No Redis, Cloudinary, new security subsystem, or native mobile app is required.

## Standards XPath engine

Install with the existing frozen pnpm lockfile. The optional XPath 3.1 profile uses FontoXPath and slimdom in both browser and server. In a structured XLSForm workbook, use a one-row `settings` sheet with `xpath_engine` = `3.1` and optionally a safe `form_id` (default XML root `data`). Existing workbooks without this setting work as before. The form compiler builds a local XML instance from canonical, visible, already resolved fields. Repeats become repeated sibling elements. Field calculations/constraints/defaults/relevance use the field node as context. The server recomputes the same results, never trusts the client calculation, omits hidden values and represents sensitive media/device readings as capture markers only.

Examples (root `household`):
- `count(/household/members[age >= 18])`
- `sum(/household//age)`
- `../age >= 18` (relevance, within a repeat)
- `if(${age} >= 18) then "adult" else "minor"`
- `regex(., '^[0-9]{7}$')` (bounded literal XML regex)
- `string(instance('regions')/root/item[code = ${region_code}]/label)` (the existing `external` worksheet, with dataset=regions and code/label columns). Instances are local snapshots, never remote XML downloads. No respondent records in external reference sheets.

Legacy extension expressions such as selected(), pulldata(), indexed-repeat() and position(..) are routed to the existing bounded interpreter where the entire expression fits that profile. Choice filters retain their existing semantics. The form engine is still a single ordered calculation pass; forward/circular dependencies and complete XForms event semantics are not implemented. Regex patterns are restricted to bounded literals, and dynamic function invocation, range generators, arbitrary iteration, document/network functions, time/random functions, arbitrary XML parsing and map/array construction are disabled. Expressions, AST size, response nodes and results have limits. This is a standards-based XPath profile, **not unrestricted XPath or complete ODK/SurveyCTO/XForms compatibility**. Do not import a production form without comparing blank, boundary and repeat results against its reference implementation.

## Executable field plugins

In the XLSX workbook, add an optional `plugins` sheet with columns `id`, `version`, `code`. Example:

| id | version | code |
| --- | --- | --- |
| plugin:capitalise | 1.0.0 | s => s.trim().toUpperCase() |

On a text question set appearance to `plugin:capitalise`. The exact source/version is embedded in the survey's normal MongoDB questionnaire/version data and exported with the workbook; no CDN or remote code fetching. Maximum 10 plugins, 8,000 characters of source per plugin. Import review prompt appears when executable plugins are present. The respondent can enter the answer normally or explicitly opt in to run the plugin on a separate text input, check the result and choose Use this answer. Plugins must be standalone JavaScript functions (sync or async) taking a string and returning a string of at most 2,000 characters.

Execution is in an opaque-origin sandbox iframe and disposable Web Worker with restrictive CSP, no host DOM, no app/session credentials, no automatic previous-answer access, no network grants, result type/length validation, cancellation and a three-second deadline. Never use unreviewed third-party code or pass sensitive information into plugins. Browser support, resource isolation and CSP must be validated on your deployment; this is not a general arbitrary HTML plugin UI, a SurveyCTO-compatible plugin SDK, or a guarantee against all browser vulnerabilities. Plugins are optional transformations, not server-side validators; ordinary field constraints still apply. They are not permitted on sensitive capture, choice, numeric or group fields.

## Browser VoIP

Existing click-to-call bridge and tel/SIP links remain available. In Telephone interviewing, open an assigned interview and use **Browser telephone call** above the survey. Confirm permission to contact, grant browser microphone access, dial, then obtain survey participation consent separately. Stay in the interview tab; mute/hang up from that panel. No call audio is recorded or stored. The application captures only operational call metadata. Twilio handles WebRTC/PSTN media, not MongoDB storage. Calling may incur charges; internet and an eligible Twilio Voice account are required.

Set the following server-only variables in Vercel:
- Existing `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM_NUMBER` (E.164 verified Twilio number), existing `MEDIA_ENCRYPTION_KEY`.
- `TWILIO_API_KEY_SID` (SK...), `TWILIO_API_KEY_SECRET`: create a Standard API key for Voice.
- `TWILIO_TWIML_APP_SID` (AP...): create a TwiML app with Voice request method POST.
- `TWILIO_WEBRTC_WEBHOOK_URL`: exact public HTTPS Voice URL configured on that TwiML app, e.g. `https://pollwise-three.vercel.app/api/telephone/webrtc/twiml`. No query string. The deployment must be publicly reachable by Twilio.
- `TWILIO_AGENT_NUMBERS` remains optional for the original two-leg bridge, not required for the browser.

The browser receives an outgoing-only, five-minute SDK token and a one-use 90-second grant. The webhook validates Twilio's request signature and account, identity, grant, assigned agent and active survey/task again, then consumes the grant atomically and returns the dial instruction for the encrypted contact already on the task. No arbitrary browser-supplied phone destination. Requests are limited to one per task per two minutes; existing pending calls must be refreshed in Telephone interviewing before initiating another. Provider webhook retries after grant consumption fail closed. Browser calls require E.164 contact numbers. Voice duration is capped at 30 minutes; no inbound or predictive calling, call recording, recording analysis, automatic retry or provider completion webhook. Existing refresh reports the browser/bridge call leg, not proof the respondent answered.

References: [Voice JavaScript SDK](https://www.twilio.com/docs/voice/sdks/javascript), [Access Tokens](https://www.twilio.com/docs/iam/access-tokens), [Webhook security](https://www.twilio.com/docs/usage/webhooks/webhooks-security).

## Verification and limitations

Run `pnpm install --frozen-lockfile`, `npm test`, `npm run build`. Regression tests cover paths and predicates, nested repeats, external instances, fail-closed XPath constructs, plugin schema/output, token signing and webhook signatures. Perform a staging browser test with the sample plugin, timeout/cancellation, network denial and manual fallback on Chrome/Firefox/Safari; use non-production data. Perform an authorised Twilio test call from an assigned agent, verify microphone permission refusal, grant expiry/replay, mute, hang-up, status refresh, contact authorisation and survey consent. No live provider call was made and browser hardware/isolation was not end-to-end verified in the execution environment. The previous phases' remaining GIS, analytics, offline scale and integrations are not all closed by this focused update.
