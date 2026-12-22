# RDC Mix Design - phone app
IS 10262:2019 mix design sheet with IS 456:2000 checks. Installable web app, works offline.

## Publish with GitHub Pages
1. Create a repository on github.com (for example `mix-design`).
2. Add file > Upload files: upload everything in this folder, keeping the `icons` and `vendor` folders. Commit.
3. Settings > Pages > Source: Deploy from a branch > `main`, `/ (root)` > Save.
4. After a minute or two the address appears there: `https://<username>.github.io/mix-design/`

## Install on a phone
- Android (Chrome): open the address > menu > Install app / Add to Home screen.
- iPhone (Safari): open the address > Share > Add to Home Screen.

## Notes
- Company logo: add it as `logo.png` next to `index.html`.
- Saved designs and material data stay on each phone (not shared between users).
- After changing any file, raise `VERSION` in `sw.js`; reopen the app twice to see the update.
- A GitHub Pages site is public, including the default material data and sources in `rdc-mix-design.js`.
