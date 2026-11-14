import { AppShell } from '../../components/app-shell';
import { FilmMap } from '../../components/film-map';
import { getLocations } from '../../lib/api';

export const dynamic = 'force-dynamic';

export default async function Page() {
  const locations = await getLocations();
  return (
    <AppShell>
      <div className="map-page">
        <div className="map-head">
          <div>
            <div className="head-meta">
              <span className="eyebrow">Production intelligence</span>
              <span className="status-pill subtle">{locations.length} lieux compatibles</span>
            </div>
            <h1>Repérage</h1>
            <p>Workspace GIS pour explorer, mesurer, filtrer et comparer les lieux de tournage.</p>
          </div>
          <div className="scene-query">
            <span>Scène 12</span>
            <b>Village aride · architecture traditionnelle</b>
          </div>
        </div>
        <FilmMap locations={locations} />
      </div>
    </AppShell>
  );
}
