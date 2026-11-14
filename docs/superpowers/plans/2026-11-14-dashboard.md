# IA Éthique 360 Implementation Plan

Goal: reproduce the supplied 1536 × 1024 reference as an interactive standalone Next.js demonstration.
Architecture: retain apps/web and existing backend packages. Central typed demonstration data and a browser provider own project, favorites and chat state. Reusable dashboard components and MapLibre support all seven routes.
Spec: user mission attachment and Tableau de bord IA audiovisuel éthique.png, supplied 2026-11-14.
Execution: direct implementation requested by user; no additional design approval or scaffold.

## Constraints
Palette #EAE2D2, #A9272F, #23466D, #A6B8B7, #55483D. Original logo geometry. Inter + editorial serif. No backend dependency for demo. Honest simulated AI and sources. Accessible dialogs and mobile navigation.
## Geometry
Reference: sidebar x0–230; header y0–80; hero y80–234; main x248–1075; right x1087–1532. Main opportunities y247–742; action/map y750–1002; copilot y247–658; festivals y669–1002. At smaller widths stack without horizontal overflow.
## Tasks
- [x] Implement typed demo state, editable project, funding favorites and honest source details.
- [x] Implement reusable shell, hero, KPIs, funding cards, application checklist, interactive MapLibre preview, chat and festival timeline.
- [x] Implement project, funding, festivals, map, network, copilot pages using shared components.
- [x] Run browser journeys, desktop visual comparison and correction, mobile/tablet checks, typecheck, lint and build.
## Review focus
Corrupt/blocked browser storage must fall back safely. Editing project changes shared context. Missing eligibility data never becomes eligible. Simulated replies never claim real inference. Map failures leave usable location list.
## Ledger
Repository inspected clean. Existing frontend calls localhost:3001; new demo UI will not. Node unavailable on PATH; installing portable runtime outside project. No backend changes intended.

Final: 10 Playwright tests pass; 48 responsive route checks pass; production build and monorepo check pass. One existing lint warning remains in the retained legacy FilmMap. Two visual comparison passes completed. See docs/QA.md for evidence and remaining visual differences.
