'use client';

import { FormEvent, useState } from 'react';
import { useRouter } from 'next/navigation';
import type { FilmProject, ProjectFormat, ProjectStage } from '@cine/contracts';
import { updateProject } from '../lib/api';

const formats: Array<[ProjectFormat, string]> = [
  ['DOCUMENTARY', 'Documentaire'],
  ['FEATURE', 'Long métrage'],
  ['SHORT', 'Court métrage'],
  ['ANIMATION', 'Animation'],
  ['SERIES', 'Série'],
];

const stages: Array<[ProjectStage, string]> = [
  ['IDEA', 'Idée'],
  ['DEVELOPMENT', 'Développement'],
  ['PRODUCTION', 'Production'],
  ['POST_PRODUCTION', 'Post-production'],
  ['DISTRIBUTION', 'Distribution'],
];

export function ProjectEditor({ project }: { project: FilmProject }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({
    title: project.title,
    format: project.format,
    stage: project.stage,
    country: project.country,
    runtimeMinutes: String(project.runtimeMinutes ?? ''),
    budgetEur: String(project.budgetEur ?? ''),
    financedEur: String(project.financedEur ?? ''),
    languages: project.languages.join(', '),
    themes: project.themes.join(', '),
    synopsis: project.synopsis,
    premiereStatus: project.premiereStatus,
  });

  async function submit(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await updateProject({
        title: form.title.trim(),
        format: form.format,
        stage: form.stage,
        country: form.country.trim(),
        runtimeMinutes: form.runtimeMinutes ? Number(form.runtimeMinutes) : undefined,
        budgetEur: form.budgetEur ? Number(form.budgetEur) : undefined,
        financedEur: form.financedEur ? Number(form.financedEur) : undefined,
        languages: form.languages.split(',').map((value) => value.trim()).filter(Boolean),
        themes: form.themes.split(',').map((value) => value.trim()).filter(Boolean),
        synopsis: form.synopsis.trim(),
        premiereStatus: form.premiereStatus,
      }, project.id);
      setOpen(false);
      router.refresh();
    } catch {
      setError('Impossible d’enregistrer le projet. Vérifiez les montants et les champs obligatoires.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <button className="secondary" onClick={() => setOpen(true)}>Modifier le projet</button>
      {open && (
        <div className="modal-backdrop" role="presentation" onMouseDown={() => !saving && setOpen(false)}>
          <form
            className="project-editor"
            onSubmit={submit}
            onMouseDown={(event) => event.stopPropagation()}
            aria-label="Modifier le projet"
          >
            <div className="modal-head">
              <div><span className="eyebrow">Projet actif</span><h2>Modifier le projet</h2></div>
              <button type="button" className="modal-close" onClick={() => setOpen(false)} aria-label="Fermer">×</button>
            </div>
            <div className="editor-grid">
              <label className="wide"><span>Titre</span><input required maxLength={160} value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} /></label>
              <label><span>Format</span><select value={form.format} onChange={(event) => setForm({ ...form, format: event.target.value as ProjectFormat })}>{formats.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
              <label><span>Stade</span><select value={form.stage} onChange={(event) => setForm({ ...form, stage: event.target.value as ProjectStage })}>{stages.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
              <label><span>Pays</span><input required maxLength={120} value={form.country} onChange={(event) => setForm({ ...form, country: event.target.value })} /></label>
              <label><span>Durée (min)</span><input type="number" min="1" max="1440" value={form.runtimeMinutes} onChange={(event) => setForm({ ...form, runtimeMinutes: event.target.value })} /></label>
              <label><span>Budget (€)</span><input type="number" min="0" max="2147483647" value={form.budgetEur} onChange={(event) => setForm({ ...form, budgetEur: event.target.value })} /></label>
              <label><span>Financement acquis (€)</span><input type="number" min="0" max="2147483647" value={form.financedEur} onChange={(event) => setForm({ ...form, financedEur: event.target.value })} /></label>
              <label className="wide"><span>Langues · séparées par des virgules</span><input maxLength={800} value={form.languages} onChange={(event) => setForm({ ...form, languages: event.target.value })} /></label>
              <label className="wide"><span>Thèmes · séparés par des virgules</span><input maxLength={800} value={form.themes} onChange={(event) => setForm({ ...form, themes: event.target.value })} /></label>
              <label className="wide"><span>Synopsis</span><textarea required rows={5} maxLength={12000} value={form.synopsis} onChange={(event) => setForm({ ...form, synopsis: event.target.value })} /></label>
            </div>
            {error && <div className="form-error" role="alert">{error}</div>}
            <div className="modal-actions">
              <button type="button" className="secondary" onClick={() => setOpen(false)} disabled={saving}>Annuler</button>
              <button type="submit" className="primary" disabled={saving}>{saving ? 'Enregistrement…' : 'Enregistrer'}</button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}
