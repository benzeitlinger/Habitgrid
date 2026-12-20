import type { Data } from '../lib/logic';
import { metaOf } from '../lib/stats';
import { updateMeta } from '../lib/actions';
import { themeStates } from '../lib/unlocks';
import { Icon, Sheet, toast } from './ui';
import { tick } from '../lib/haptics';
import { BETA } from '../lib/beta';
import { ThemeGrid } from './ThemeGrid';

const WD = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];

/** Gestalten (Beta): Tabelle anpassen, Trainingstage, Home-Designs. */
export function DesignSheet(props: { data: Data; open: boolean; today: string; onClose: () => void }) {
  const meta = metaOf(props.data);
  const themes = themeStates(props.data, props.today);
  const toggleDay = (d: number) => {
    const set = new Set(meta.planDays);
    if (set.has(d)) set.delete(d); else set.add(d);
    if (set.size === 0) { toast('Mindestens ein Trainingstag'); return; }
    updateMeta({ planDays: [...set].sort() });
  };
  return (
    <Sheet open={props.open} onClose={props.onClose}>
      <div className="sheet-head">
        <h2>Gestalten</h2>
        <button className="pill sm" onClick={props.onClose}>Fertig</button>
      </div>

      <div className="section-title" style={{ marginTop: 12 }}>Tabelle</div>
      <div className="card opts">
        <div className="opt">
          <span>Dichte</span>
          <div className="seg mini">
            {(['normal', 'kompakt'] as const).map((d) => (
              <button key={d} className={meta.tableDensity === d ? 'on' : ''} onClick={() => updateMeta({ tableDensity: d })}>{d === 'normal' ? 'Normal' : 'Kompakt'}</button>
            ))}
          </div>
        </div>
        <label className="opt">
          <span>Veränderung anzeigen</span>
          <input type="checkbox" className="switch" checked={meta.showDiff} onChange={(e) => updateMeta({ showDiff: e.target.checked })} />
        </label>
        <div className="opt">
          <span>Alte Spalten</span>
          <div className="seg mini">
            {[3, 5, 0].map((n) => (
              <button key={n} className={meta.columns === n ? 'on' : ''} onClick={() => updateMeta({ columns: n })}>{n === 0 ? 'Alle' : n}</button>
            ))}
          </div>
        </div>
      </div>

      <div className="section-title">Trainingstage</div>
      <div className="seg tight" style={{ marginTop: 0 }}>
        {WD.map((w, i) => (
          <button key={w} className={meta.planDays.includes(i + 1) ? 'on' : ''} onClick={() => toggleDay(i + 1)}>{w}</button>
        ))}
      </div>

      <div className="section-title">{BETA ? 'Themes' : 'Home-Designs'}</div>
      {BETA ? <ThemeGrid data={props.data} today={props.today} /> : (
      <div className="themes">
        {themes.map((t) => {
          const sel = meta.homeTheme === t.def.id || (!themes.some((x) => x.def.id === meta.homeTheme && x.unlocked) && t.def.id === 'sand');
          return (
            <button
              key={t.def.id}
              className={`th ${t.unlocked ? '' : 'locked'} ${sel ? 'sel' : ''}`}
              onClick={() => {
                if (!t.unlocked) { toast(`Noch gesperrt: ${t.label}`); return; }
                updateMeta({ homeTheme: t.def.id });
                tick();
              }}
            >
              {!t.unlocked && <span className="lock" aria-hidden="true">🔒</span>}
              {sel && <span className="lock"><Icon name="check" size={14} stroke={2.6} /></span>}
              <span className="pv" style={{ background: t.def.bg || 'var(--bg)' }}>
                <i style={{ background: t.def.a }} /><i style={{ background: t.def.b }} />
              </span>
              <b>{t.def.name}</b>
              <span className="cond">{t.unlocked && t.def.cond.kind !== 'free' ? `${t.label} ✓` : t.label}</span>
              {t.def.cond.kind !== 'free' && !t.unlocked && <span className="prog"><i style={{ width: `${(t.value / t.goal) * 100}%` }} /></span>}
            </button>
          );
        })}
      </div>
      )}
      <p className="muted" style={{ fontSize: 13, margin: '12px 4px 0' }}>Designs schaltest du durch Trainingstage, deinen Streak und neue Bestgewichte frei.</p>
    </Sheet>
  );
}
