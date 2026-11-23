# Dwell Eye — minimal update to the ORIGINAL business website

This is a **surgical patch**, not a redesign. It preserves the supplied `index(3).html`, `business.css`, and `dwell-eye.css` except for TWO added references in the HTML. The original React implementation (`src/main.tsx`, tracking, calibration, keyboard, assets, etc.) is NOT in the submitted source files, so this ZIP is intended to be merged into your complete existing Dwell Eye project.

## What changed

1. Top menu buttons now show ONLY the corresponding existing business section (Features, How It Works, Who It Helps, Stories, Pricing, or Contact); brand/Home returns to the original hero. The original top bar, section content, images, colors and typography remain exactly as they are. No new redesigned marketing pages are created.
2. A small animated typing message has been added over the existing home hero laptop/image, without replacing the photo.
3. Browser Back/Forward works using `#features`, `#pricing`, etc. All navigation happens on the same React page; no Vercel rewrite or extra paid hosting is necessary.

## Install (IMPORTANT)

**Merge these files into your EXISTING project, not into an empty directory.**

- Replace the existing website `index.html` with the included `index.html` (the one in this archive is the exact supplied HTML plus 2 file references).
- Leave your existing `src/main.tsx`, components, camera/tracking/backend files, assets, package.json and package-lock.json unchanged.
- Copy `styles/marketing-enhancements.css` and `src/marketing-enhancements.js` into the corresponding folders.
- The included `styles/business.css` and `styles/dwell-eye.css` are copies of the supplied originals: no modifications were made. You can retain the ones you already have if they are identical.
- Deploy using the same process as before, e.g. `npm install`, `npm run build` and Vercel.

## What is not included

The complete original React/TypeScript app and its assets were not part of the latest three-file upload, and are not regenerated or substituted. Without those files, this ZIP alone is not a standalone working app. To obtain a **full deployable merged ZIP** with everything preserved, include the original project ZIP/source tree.

## Notes

- Original tracking, calibration, keyboard UI, full/manual layout, language controls and settings are not modified by this patch.
- The typing overlay is only shown with the original homepage hero section.
- If your actual original marketing components do not use the supplied `.dw-...` CSS class names, the navigation needs a small selector adjustment in `src/marketing-enhancements.js`.
