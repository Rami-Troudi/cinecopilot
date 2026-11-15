# Agora — Espace de création audiovisuelle

Agora is a French-language, single-browser workspace for preparing an independent film project. The frontend needs Node.js 22 or newer. It runs without an API, database, or AI service.

## Run locally

```powershell
npm ci
npm run dev:web
```

Open http://localhost:3000. For a production run, use `npm run build:web` and then `npm run start -w @cine/web`.

## Workflows

- Create and switch film projects. Record the synopsis, team, budget, stage, and premiere status.
- Enter funding and festival calls with a link, a manual verification date, and a rule excerpt. Edit the entries and track applications. The workspace checks entered conditions for deadline, format, stage, country, runtime, and world-premiere requirements where applicable.
- Make a festival shortlist, review potential world-premiere conflicts, and export the application checklist and a draft assembled from the project profile.
- Add location coordinates and scouting notes, maintain a project shortlist, and use the bundled Tunisia boundary map. The optional OpenStreetMap street layer needs internet access.
- Add professional contacts and search across the catalog. The action plan and deadline panel use the active project's saved information.

The sample funding calls, festival dates, and professional profiles are labeled as examples. Add entries from the rules you have reviewed. Compatibility only evaluates the criteria entered in Agora.

Data is saved in the browser for the current site address. In **À propos & crédits**, export a JSON backup and import it on the same or another browser. Import replaces the current workspace after confirmation. Treat backups as private files.

## Verification

Generate the Prisma client and build the shared packages before checking the full monorepo on a fresh checkout.

```powershell
npm run prisma:generate -w @cine/api
npm run build:web
npm run check
npm run lint
npx playwright install chromium --only-shell
# Start the web server in another terminal before running the browser suite.
npm test
```

`apps/api` and `services/intelligence` are retained alongside the web MVP. The deployed web routes use browser storage. Photo credits are in [ASSETS.md](apps/web/public/assets/ASSETS.md).
