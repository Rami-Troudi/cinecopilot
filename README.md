# CineCopilot

Local-first intelligence workspace for audiovisual creators. One film project drives funding, festival, location and professional-network recommendations.

## Apps
- `apps/web`: project-centric Next.js application.
- `apps/api`: NestJS audiovisual API.
- `services/intelligence`: local research, extraction and explanation service.
- `packages/map-engine`: MapLibre 2D/3D primitives and filming-location data.
- `packages/contracts`: shared audiovisual contracts.

## Run
```bash
npm install
npm run dev:web
npm run dev:api
npm run dev:intelligence
```

The repository contains only CineCopilot audiovisual-domain code and data.
