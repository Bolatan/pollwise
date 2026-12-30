# FieldSense
Local: `npm install`, copy `.env.example` to `.env.local`, fill it in, `npm run dev`.
Deploy: push to GitHub, import into Vercel, add every variable in .env.example (APP_URL is your live address), deploy.
In MongoDB Atlas, allow Vercel to connect under Network Access.

See [FieldSense capability expansion and migration](docs/fieldsense-capabilities.md) for new features, compatibility and known gaps.

See [Public self-service surveys](docs/public-surveys.md) for shareable links, consent, QA and deployment checks.

### Operational enhancements
See [web collector, QA, XLSForm, integrations and configuration](docs/operational-enhancements.md).

See [advanced fieldwork, offline prefill, spatial analysis and provider setup](docs/advanced-fieldwork.md).

See [XPath 3.1 profile, executable field plugins and browser VoIP configuration](docs/xpath-plugins-webrtc.md).

See [incoming WebRTC, geographic analytics and offline collection](docs/incoming-gis-analytics-offline.md).
