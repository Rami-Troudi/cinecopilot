import { AppShell } from '../../components/app-shell';
import { CopilotClient } from '../../components/copilot-client';
import { getProject } from '../../lib/api';

export const dynamic = 'force-dynamic';

export default async function Page() {
  const project = await getProject();
  return (
    <AppShell>
      <div className="copilot-page">
        <div className="copilot-intro">
          <div className="head-meta">
            <span className="eyebrow">Copilote local-first</span>
            <span className="status-pill subtle">Fallback déterministe disponible</span>
          </div>
          <h1>Copilote projet</h1>
          <p>Interrogez le projet et ses opportunités. Le système n’invente pas les informations manquantes.</p>
        </div>
        <CopilotClient project={project} />
      </div>
    </AppShell>
  );
}
