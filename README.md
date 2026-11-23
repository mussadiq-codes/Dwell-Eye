# Dwell Eye — Business Website + Assistive Communication Prototype

**Dwell Eye** is the business-facing version of the separate EyeTalk FYP prototype. Its name and imagery follow the supplied Dwell Eye materials and the slogan **“Look, It’s Possible.”** It is currently a **prototype/pilot-evaluation application**, not a clinically validated, commercially deployed medical or emergency product.

## What is included

- Full-height **business landing website** featuring sections for Features, How It Works, Who It Helps, Pilot & Plans, and Contact, styled in midnight navy with cyan/emerald accents and the user's Dwell Eye logo and imagery.
- Desktop **typing workspace** with English, Urdu and Sindhi. It starts with large **grouped gaze keys**, and an optional **Full keyboard** toggle provides the more traditional keyboard arrangement suggested by the business posters. The promotional posters remain conceptual designs.
- Editable multilingual quick phrases, basic text editing, speech on demand when an appropriate browser/system voice is installed, dwell timing, personalization of text size, message box and optional action buttons.
- **Simulation Mode**: mouse clicks or hover-dwell without a webcam.
- **Real Eye-Gaze Mode**: React and MediaPipe in-browser landmark tracking, local FastAPI numerical backend, face positioning, 9-point calibration, 3-point independent validation and gaze-driven dwell selection.
- A single illustrated **dwell practice** page and **Help** page. The previous Head Navigation feature, route and demonstration are not part of this business version.
- Pilot and pricing information adapted from the uploaded mini business plan. Every price is labeled *proposed*, not an active purchase price.
- A form that **prepares an inquiry** using the visitor's email application and can **save a text copy locally**. No server-side contact inbox, CRM or payment processor has been installed.

## Startup — Windows

1. Extract the entire ZIP to an ordinary folder, keeping `assets/`, `styles/`, `src/` and `backend/` together.
2. Run `run_backend.bat`. Allow Python installation of the backend requirements if prompted. The default local backend runs at `http://127.0.0.1:8000`.
3. Run `run_frontend.bat`. The first run installs npm dependencies (requires internet). Open **http://127.0.0.1:5173/**.
4. The app starts on **Dwell Eye Home**, not the calibration screen.
5. Click **Try the prototype** → choose **Simulation** (mouse/no camera) or **Real Eye-Gaze** (camera and validation).
6. When real gaze validation passes with stable face alignment, the React layer switches to the typing keyboard; if it fails, repeat calibration.

For a *static manual-typing-only* look at the site, open `offline-typing-preview.html`. The offline file does not run React, real MediaPipe or FastAPI tracking. A backend-free preview does not prove the real webcam path works.

## Primary files

```
Dwell_Eye_Business_WebApp/
├── index.html                    HTML shell and live app mounts
├── offline-typing-preview.html   HTML-only preview (simulation/manual, no React)
├── styles/
│   ├── dwell-eye.css             Preserved accessible keyboard UI
│   └── business.css              Dwell Eye marketing/layout design
├── assets/                       Offline HTML-preview copies of promotional assets
├── public/assets/                Same assets, automatically copied by Vite for production builds
├── src/
│   ├── dwell-interface.js        Marketing pages + multilingual keyboard/composer logic
│   ├── site-config.js            Optional authorized business contact email
│   ├── main.tsx                  React tracking mount
│   └── tracking/                 MediaPipe camera, gaze, calibration and dwell logic
├── backend/                      Local FastAPI calibration service and 7 Python tests
├── docs/
│   ├── Dwell_Eye_Mini_Business_Plan_Reference.pdf
│   └── BUSINESS_RELEASE_NOTES.md
├── run_backend.bat
├── run_frontend.bat
└── package.json
```

## Configuring a business contact address

By default, `src/site-config.js` leaves `window.DWELL_EYE_CONTACT_EMAIL = ''`. That is deliberate: **the source materials did not specify an authorized inbox**. When a verified business email is ready, add it in that file:

```javascript
window.DWELL_EYE_CONTACT_EMAIL = 'contact@YOUR-VERIFIED-DOMAIN.example';
```

This is an illustrative placeholder, **not a real Dwell Eye address**. The “Prepare email draft” action will then prefill it in a visitor's email client; visitors still have to review and send. Without an address configured, the user must add a recipient manually. The “Save request as text” action works without any email configuration. **No form data is transmitted to your server by the website.**

## Privacy and safety

- Video frames are processed locally in the browser by MediaPipe; the prototype sends numerical eye features and face reference points to a **local** FastAPI service during real tracking. Confirm the data flow before any public hosted deployment.
- Camera access is consent-based and disabled for mouse simulation.
- Browser/localStorage preferences include custom phrases. The site does not maintain accounts or upload their text to a cloud service.
- Webcam gaze performance varies with lighting, cameras, posture, movement and fatigue. Calibration thresholds are **engineering prototype values** and do not establish clinical fitness or reliable communication across users.
- Do not advertise guaranteed compatibility, medical efficacy, emergency call capability or completed institutional pilots.
- Do not treat this ZIP as a commercial SaaS deployment: it lacks production hosting, authentication, billing, backend hardening, accessibility testing with intended users, live support and legal/privacy policies.

## Preparing for real public launch

1. Establish a verified company email/domain and a privacy policy/contact policy approved by the business.
2. Test actual gaze calibration with intended users, webcams and lighting; establish safety fallbacks and accessibility improvements.
3. Package a secure **HTTPS** deployment, confirm cross-origin/network permissions for the FastAPI WebSocket, and review data-handling requirements.
4. Confirm legal/tax obligations, prices and support arrangements before accepting orders. Proposed plan numbers do not constitute active contracts.
5. Review user-generated and promotional imagery for actual distribution and obtain any necessary rights/consents.

## Frontend build details

`src/main.tsx` imports the business UI and site config before mounting the React tracker. This lets Vite bundle the JavaScript for production rather than leaving unresolved script references. `public/assets/` contains the artwork Vite copies to `dist/assets/`; the root `assets/` folder exists for the dependency-free offline preview. `npm run build` should be run and verified after installing dependencies on the intended deployment device.

## Current verification

The backend unit tests pass (7 cases). The standalone JavaScript passes Node syntax checks. A headless-browser navigation attempt was blocked by the execution environment, and the full frontend dependency build and webcam path were **not** verified here; please test on your intended Windows device before demonstrations or launch.
