import type { Data } from '../lib/logic';
import { metaOf } from '../lib/stats';
import { updateMeta } from '../lib/actions';
import { activeTheme, themeStates } from '../lib/unlocks';
import { startTryOn, useTryOn } from '../lib/skin';
import { Icon } from './ui';
import { tick } from '../lib/haptics';

/** Mini-Startscreen im eigenen Skin – dasselbe CSS wie die echte App. */
export function SkinPreview({ id }: { id: string }) {
  return (
    <div className="skin-scope skin-mini" data-skin={id} aria-hidden="true">
      <div className="skin-mini-inner">
        {(['A', 'B'] as const).map((p) => (
          <div key={p} className="plan-btn" data-plan={p}>
            <span className="blob" style={{ background: p === 'A' ? 'var(--a, var(--sage))' : 'var(--b, var(--lav))' }} />
            <span className="letter">{p}</span>
            <span className="sub">6 Geräte</span>
          </div>
        ))}
      </div>
    </div>
  );
}

/** Theme-Sammlung (Beta): anziehen, wenn frei – sonst 10 s anprobieren. */
export function ThemeGrid({ data, today }: { data: Data; today: string }) {
  const states = themeStates(data, today);
  const active = activeTheme(data, today, metaOf(data).homeTheme).id;
  const tryOn = useTryOn();
  return (
    <div className="skin-grid">
      {states.map((t) => {
        const on = t.def.id === active;
        return (
          <div key={t.def.id} className={`skin-tile ${on ? 'sel' : ''} ${t.unlocked ? '' : 'locked'}`}>
            <SkinPreview id={t.def.id} />
            <div className="skin-meta">
              <b>{t.def.name}{!t.unlocked && <span className="lockico" aria-label="gesperrt"> 🔒</span>}</b>
              <span className="cond num">{t.unlocked ? (t.def.cond.kind === 'free' ? 'frei' : `${t.label} ✓`) : t.label}</span>
              {!t.unlocked && <span className="prog"><i style={{ width: `${(t.value / t.goal) * 100}%` }} /></span>}
            </div>
            {on ? (
              <span className="skin-btn on"><Icon name="check" size={14} stroke={2.6} /> Aktiv</span>
            ) : t.unlocked ? (
              <button className="skin-btn" onClick={() => { updateMeta({ homeTheme: t.def.id }); tick(); }}>Anziehen</button>
            ) : (
              <button className="skin-btn ghost" disabled={tryOn?.def.id === t.def.id} onClick={() => { startTryOn(t.def); tick(); }}>
                {tryOn?.def.id === t.def.id ? 'Läuft …' : 'Anprobieren'}
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
}
