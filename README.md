# Dwell Eye — Who It Helps image crop correction

This update is based on the **original Dwell Eye design** and the
previous minimal navigation/typing-animation update. No marketing layout,
typography, keyboard, tracking or calibration components have been redesigned.

## Fixed
The original "Who It Helps" image has all of its text INSIDE the PNG:
the heading, the two people, and the **FOR FAMILIES** and
**FOR THERAPISTS & CARE TEAMS** panels. Previously its image container
had a fixed height and used `object-fit: cover`, hiding the bottom content.

The image is now displayed at the original 1092:1203 aspect ratio, and
the attached full-resolution `Changes Everything.png` is included as:
`public/assets/dw-who-it-helps-full.png`.

This change adds only a CSS override and a one-image source assignment
to the existing enhancement script. Existing site content and styles
remain as before.

## Install into your EXISTING React/Vite Dwell Eye project

1. Keep your current project, all React/TypeScript files, backend,
   camera tracking, calibration, and dependencies.
2. Copy the included `public/assets/dw-who-it-helps-full.png` into
   YOUR project's `public/assets/` folder.
3. Copy `styles/marketing-enhancements.css` and
   `src/marketing-enhancements.js` into the corresponding folders.
4. If you had already applied the previous navigation/typing patch,
   your `index.html` is unchanged and can be left alone.
   Otherwise, use this ZIP's `index.html`, which adds the references
   to the two enhancement files to your previously supplied HTML.
5. The included `styles/business.css` and `styles/dwell-eye.css` are
   copies of your original styles: unchanged.
6. Run `npm run build` and redeploy your existing Vercel project, or
   push the changed files to GitHub if Vercel auto-deploys from Git.

## Important
This ZIP is a **merge patch**, not a standalone application.
The original React/TypeScript source files were not available in the
latest uploaded files, so the project must be merged into your existing
working repository. Do NOT replace the repository with this ZIP alone.

Only the original "Who It Helps" artwork is replaced, using the exact
full image you uploaded; no content in that PNG has been altered.
