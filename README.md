# Realmwright

A browser-based, offline-first worldbuilding workshop. This is an early draft, adapted from the Android project. It is a static site: no account, server, analytics, or API key is required.

## Use

Open the GitHub Pages URL. Create a world, then use the Realms, Regions and Settlements tabs to create and edit entries. Names are required; other fields are optional. Regions can have a parent region and an optional realm. Settlements can refer to a realm and a region. Deletion is blocked while other records refer to the entry. World and realm archive controls are available. Search is scoped to the current list.

Data is stored in the browser's local storage for this site's origin, not in your GitHub repository. It is specific to the browser and device, may be limited by browser storage quotas, and can be lost if site data is cleared. **Export backups regularly**, especially before clearing browser data or switching devices. Exports include private creator notes in plain JSON. Import previews the contents, validates references and hierarchy, and imports conflicting IDs as a separate copy without overwriting existing data. The application shell is cached for offline use after a successful online visit on a supported browser; it does not sync between devices.

## Development and checks

Serve this directory over HTTP rather than opening `index.html` directly. For example, run `python3 -m http.server 8000`, then visit `http://localhost:8000/`. Run `node --check app.js` and `node --test tests/core.test.cjs` with a recent Node.js release. GitHub Pages serves the repository root from `main`; all asset and service worker paths are relative to support project Pages paths.

## Current limitations

This is not the full original Android milestone. Search filters the current list in memory, not a global index; large libraries have not been performance tested. Relationship names are shown in overviews but are not yet navigable links. There is no migration from the Android draft, cloud sync, map editor, simulation, automated UI test, or release-grade accessibility audit. Browser storage is not a substitute for an exported backup. No claim is made that imported JSON is safe to share publicly; exports include all creator notes.
