import type { Plan } from '../lib/types';
import type { Data } from '../lib/logic';
import { devicesOf, trainedSessions } from '../lib/logic';
import { longDate, shortDate, todayISO } from '../lib/format';
import { Icon } from '../components/ui';
import { maxDue, metaOf, nextPlan, streak, trainingDays } from '../lib/stats';
import { activeTheme } from '../lib/unlocks';
import { BETA } from '../lib/beta';
import { useTryOn } from '../lib/skin';
import { Plant } from '../components/Plant';
import { plantState } from '../lib/rewards';

export function Start(props: { data: Data; onPlan: (p: Plan) => void; onMore: () => void; onSettings: () => void; onStats: () => void }) {
  const today = todayISO();
  const days = trainingDays(props.data);
  const st = streak(props.data, today);
  const np = nextPlan(props.data, today);
  const due = maxDue(props.data, today).filter((m) => m.plan === np);
  const trained = trainedSessions(props.data);
  const sub = (p: Plan) => {
    const n = devicesOf(props.data, p).length;
    const last = trained.filter((s) => s.plan === p).sort((a, b) => (a.date < b.date ? 1 : -1))[0];
    return `${n} Geräte${last ? ` · zuletzt ${shortDate(last.date)}` : ''}`;
  };
  // Ohne Beta: Farb-Design nur für den Startscreen. Mit Beta: Skin gilt für die ganze App (App.tsx).
  const tryOn = useTryOn();
  const chosen = activeTheme(props.data, today, metaOf(props.data).homeTheme);
  const skinId = BETA ? (tryOn?.def.id ?? chosen.id) : null;
  const th = BETA ? null : chosen;
  const thStyle = th && th.id !== 'sand'
    ? ({ '--a': th.a, '--b': th.b, '--start-bg': th.bg } as React.CSSProperties)
    : undefined;
  return (
    <div className={`screen start ${th && th.id !== 'sand' ? 'themed' : ''} ${th?.dark ? 'th-dark' : ''}`} style={thStyle}>
      <div className="start-head">
        <span className="date">{longDate(today)}</span>
        <button className="statpill num" onClick={props.onStats} aria-label={`${days} Trainingstage, Streak ${st.current} Wochen`}>
          {days} Tage<span className="sep">·</span>{st.current} Wo.
        </button>
        <button className="iconbtn" onClick={props.onSettings} aria-label="Einstellungen"><Icon name="gear" size={22} /></button>
      </div>
      {(['A', 'B'] as const).map((p) => (
        <button key={p} className="plan-btn" data-plan={p} onClick={() => props.onPlan(p)}>
          <span className="blob" style={{ background: p === 'A' ? 'var(--a, var(--sage))' : 'var(--b, var(--lav))' }} />
          <span className="letter">{p}</span>
          <span className="sub">{sub(p)}</span>
        </button>
      ))}
      {due.length > 0 && (
        <button className="due-card" onClick={() => props.onPlan(np)}>
          <span className="due-dot" />
          <span>
            <b>Maximalkraft fällig</b> · nächstes Training Tag {np}
            <span className="muted" style={{ display: 'block', fontSize: 14 }}>{due.map((m) => m.name).join(', ')}</span>
          </span>
        </button>
      )}
      {skinId === 'garten' && <div className="start-plant"><Plant stage={plantState(props.data).stage} size={92} /></div>}
      <button className="more-link" onClick={props.onMore}>More</button>
    </div>
  );
}
