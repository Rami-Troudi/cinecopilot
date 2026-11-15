# DME and Smart CapEx port status

Agora adapts DME and Smart CapEx to audiovisual research and production. The core runs locally with optional AI.

| Source capability | Agora capability | Status |
| --- | --- | --- |
| DME_AI query planner, SearXNG discovery and candidate deduplication | Search funding and festival sources with public keywords, review candidates, normalize URLs | Implemented. A local SearXNG instance is required for live search. |
| DME_AI Website Collector and evidence | Collect public HTML/PDF, review same-host rules, retain source URL, excerpt, collection time and hash | Implemented. Validated with live HTML and PDF. |
| DME_AI extraction, eligibility and scoring | Funding and festival rules, optional official funding evaluation, replay against stored evidence | Partial. Official analysis uses the Carthage project. Generalized extraction across project types, festivals, locations and contacts remains open. |
| DME_AI company validation, risk and assistance | Deterministic dossier actions, field report review and public research | Partial. Registry connectors, automated risk classification and report cleanup remain open. |
| DME_AI orchestration and monitoring | Persistent funding jobs and an audited watchlist with fresh collection, change detection, retries and alerts | Partial. Watchlist cadence runs while Veille is open and visible. Server scheduling and n8n/Flowise connectors remain open. |
| DME accounts, invitations, roles and sessions | Local sign-in, one-time invitations, shared dossiers, manager/editor/reader permissions and access removal | Partial. MFA, password recovery, centralized administration and remote deployment remain open. |
| DME organization records and import/export | Partner records, browser search, duplicate-aware CSV import and CSV export | Partial. XLSX and shared partner records remain open. |
| DME assignments, visits, tickets, reports and exports | Crew assignments, scouting agenda, tickets, field report submission and review, print/PDF | Implemented as project-scoped browser records. Shared team editing, OCR, direct PDF files and inclusion in the main workspace backup remain open. |
| DME notifications, emails, push and mobile | Upcoming deadlines and source-change alerts | Partial. Server delivery, per-channel preferences, push and mobile API integration remain open. |
| Smart CapEx map tools and views | Offline default map, optional street/satellite/relief, inspection, drawing, measures, annotations, saved views and PNG/GeoJSON exports | Implemented for Agora location data. Cross-product view migration and sharing remain open. |
| Smart CapEx territory data and logistics | Verified local Tunisia administrative layer, provenance for imported WGS84 GeoJSON, inspection and distances from saved shoots to imported service points | Partial. Imported layers persist for the session. Public road/building/raster layers, population and indicators, route graphs, travel times and regulatory layers require separate data publications. |
| Smart CapEx GIS services, publication and forecasts | Audiovisual layer delivery, versioned tiles, layer governance and production risk forecasts | Open. The source archive documents missing local Compose files and data products, and the audiovisual workflow needs separately approved datasets and forecasting inputs. |

Server-managed shared dossiers use the SQLite database. Browser-managed production records, source watchlist and map views have separate storage. The launcher writes the database and process logs beneath the chosen data directory.
