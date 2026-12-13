import { useEffect, useRef, useState } from 'react';
import { exportBackup, importBackup, parseBackup } from '../lib/db';
import { todayISO } from '../lib/format';
import { TopBar, toast } from '../components/ui';
import { getTheme, setTheme, type Theme } from '../lib/theme';
import type { Data } from '../lib/logic';
import { metaOf } from '../lib/stats';
import { updateMeta } from '../lib/actions';

export function Settings(props: { data: Data; onBack: () => void }) {
  const meta = metaOf(props.data);
  const [persisted, setPersisted] = useState<boolean | null>(null);
  const [theme, setT] = useState<Theme>(getTheme());
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    navigator.storage?.persisted?.().then(setPersisted).catch(() => setPersisted(null));
  }, []);

  const doExport = async () => {
    const b = await exportBackup();
    const json = JSON.stringify(b, null, 2);
    const name = `gym-backup-${todayISO()}.json`;
    const file = new File([json], name, { type: 'application/json' });
    // iPhone: Teilen-Sheet → „In Dateien sichern"
    if (navigator.canShare?.({ files: [file] })) {
      try { await navigator.share({ files: [file], title: name }); return; } catch (e) {
        if ((e as Error).name === 'AbortError') return;
      }
    }
    const url = URL.createObjectURL(file);
    const a = document.createElement('a');
    a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  };

  const doImport = async (f: File) => {
    try {
      const b = parseBackup(await f.text());
      if (!confirm(`Backup vom ${new Date(b.exportedAt).toLocaleDateString('de-DE')} importieren? Das ersetzt alle aktuellen Daten.`)) return;
      await importBackup(b);
      toast(`Importiert: ${b.sessions.length} Trainings, ${b.devices.length} Geräte`);
    } catch (e) {
      alert((e as Error).message);
    }
  };

  const persist = async () => {
    const ok = await navigator.storage?.persist?.();
    setPersisted(!!ok);
    toast(ok ? 'Speicher ist dauerhaft' : 'Browser hat abgelehnt – Backup bleibt wichtig');
  };

  return (
    <div className="screen">
      <TopBar onBack={props.onBack} title="Einstellungen" />
      <div className="scroll">
        <div className="section-title">Backup</div>
        <div className="card">
          <p style={{ margin: '0 0 12px', fontSize: 15 }} className="muted">
            Die Daten liegen nur auf diesem iPhone. Wird die Homescreen-App gelöscht, sind sie weg –
            exportiere deshalb regelmäßig ein Backup (z. B. in „Dateien" oder iCloud Drive).
          </p>
          <div className="btn-row">
            <button className="btn" onClick={doExport}>Exportieren</button>
            <button className="btn secondary" onClick={() => fileRef.current?.click()}>Importieren</button>
          </div>
          <input ref={fileRef} type="file" accept="application/json,.json" hidden
            onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) doImport(f); }} />
        </div>

        <div className="section-title">Speicher</div>
        <div className="card">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span style={{ flex: 1 }}>
              {persisted ? 'Dauerhafter Speicher aktiv' : persisted === false ? 'Speicher nicht als dauerhaft markiert' : 'Status unbekannt'}
            </span>
            {!persisted && <button className="pill" onClick={persist}>Anfragen</button>}
          </div>
        </div>

        <div className="section-title">Streak · Trainings pro Woche</div>
        <div className="seg">
          {[2, 3, 4].map((n) => (
            <button key={n} className={meta.weeklyGoal === n ? 'on' : ''} onClick={() => updateMeta({ weeklyGoal: n })}>{n}×</button>
          ))}
        </div>
        <p className="hint" style={{ margin: '-6px 4px 0' }}>Eine Woche zählt für den Streak, wenn du so oft trainiert hast.</p>

        <div className="section-title">Maximalkraft-Test alle</div>
        <div className="seg">
          {[4, 5, 6, 7, 8].map((n) => (
            <button key={n} className={meta.maxIntervalWeeks === n ? 'on' : ''} onClick={() => updateMeta({ maxIntervalWeeks: n })}>{n} Wo.</button>
          ))}
        </div>
        <p className="hint" style={{ margin: '-6px 4px 0' }}>Erinnert nur bei Geräten, die du schon gemessen hast, ab dem Tag vor der Fälligkeit.</p>

        <div className="section-title">Darstellung</div>
        <div className="seg">
          {([['system', 'Automatisch'], ['light', 'Hell'], ['dark', 'Dunkel']] as const).map(([k, l]) => (
            <button key={k} className={theme === k ? 'on' : ''} onClick={() => { setTheme(k); setT(k); }}>{l}</button>
          ))}
        </div>

        <div className="section-title">So entstehen die Vorschläge</div>
        <div className="card muted" style={{ fontSize: 15 }}>
          <ol style={{ margin: 0, paddingLeft: 20, display: 'grid', gap: 6 }}>
            <li><b style={{ color: 'var(--text)' }}>Ziel gesetzt</b> (Gerät bearbeiten) → das Ziel, bis du es einmal trainiert hast.</li>
            <li><b style={{ color: 'var(--text)' }}>Notiz leer</b> (= beide Sätze 12) → eine Stufe hoch: die Zusatzstufe, die am nächsten an 2,5 % des Gewichts liegt.</li>
            <li><b style={{ color: 'var(--text)' }}>Irgendeine Notiz</b> (z. B. „2. Satz 9") → gleiches Gewicht, bis es einmal ohne Notiz klappt.</li>
          </ol>
          <p style={{ margin: '10px 0 0' }}>Nie automatisch weniger. Tippen auf die graue Zahl in der Heute-Spalte übernimmt den Vorschlag.</p>
        </div>

        <div className="section-title">Version</div>
        <div className="card" style={{ fontSize: 15, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
          <span className="muted num">
            Stand {new Date(__BUILD_TIME__).toLocaleString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
          </span>
          <button className="pill" onClick={forceUpdate}>App aktualisieren</button>
        </div>

        <div className="section-title">Hinweis</div>
        <div className="card muted" style={{ fontSize: 15 }}>
          Eine Zelle ohne Notiz bedeutet: 2×12 geschafft. Lange auf ein Gerät drücken für
          Maximalkraft, Verlauf und Einstellungen des Geräts.
        </div>
      </div>
    </div>
  );
}

// Holt die neueste Version: Service Worker und App-Cache leeren, neu laden.
// Die Trainingsdaten (IndexedDB) bleiben dabei unangetastet.
async function forceUpdate() {
  try {
    const regs = (await navigator.serviceWorker?.getRegistrations?.()) ?? [];
    await Promise.all(regs.map((r) => r.unregister()));
    const keys = (await caches?.keys?.()) ?? [];
    await Promise.all(keys.map((k) => caches.delete(k)));
  } catch { /* trotzdem neu laden */ }
  location.reload();
}
