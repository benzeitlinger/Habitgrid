import { useEffect, useMemo, useRef, useState } from 'react';
import type { GymClass, Plan } from '../lib/types';
import type { Data } from '../lib/logic';
import { devicesOf, entryMap } from '../lib/logic';
import { fmtKg, parseISO, shortDate, toISO, weekStart } from '../lib/format';
import { addDays, maxSchedule, metaOf, streak, trainingDays, weeklyCounts } from '../lib/stats';
import { calendarMarks, moveTo, nextPlanned, type DayMark } from '../lib/plan';
import { classesOn, endTime, liveClass, sortClasses } from '../lib/classes';
import { deleteClass, saveClass, updateMeta } from '../lib/actions';
import { Icon, Sheet, toast } from '../components/ui';
import { DesignSheet } from '../components/DesignSheet';
import { tick } from '../lib/haptics';

const WD_SHORT = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
const MONTHS = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
const tint = (p: Plan) => (p === 'A' ? 'var(--a, var(--sage))' : 'var(--b, var(--lav))');

/** Jede Minute neu rendern (Live-Kurs, Datum). */
function useNow(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = window.setInterval(() => setNow(new Date()), 30_000);
    const vis = () => document.visibilityState === 'visible' && setNow(new Date());
    document.addEventListener('visibilitychange', vis);
    return () => { window.clearInterval(t); document.removeEventListener('visibilitychange', vis); };
  }, []);
  return now;
}

function relDay(iso: string, today: string): string {
  if (iso === today) return 'heute';
  if (iso === addDays(today, 1)) return 'morgen';
  const n = Math.round((parseISO(iso).getTime() - parseISO(today).getTime()) / 864e5);
  return n > 0 ? `in ${n} Tagen` : `seit ${-n} Tagen`;
}

export function Overview({ data, onPlan }: { data: Data; onPlan: (p: Plan) => void }) {
  const now = useNow();
  const today = toISO(now);
  const meta = metaOf(data);
  const classes = data.classes ?? [];
  const showCls = meta.showClasses;

  const [month, setMonth] = useState(() => today.slice(0, 7));
  const [day, setDay] = useState<string | null>(null);
  const [design, setDesign] = useState(false);
  const [editCls, setEditCls] = useState(false);

  const st = streak(data, today);
  const days = trainingDays(data);
  const weeks = weeklyCounts(data, today, 8);
  const np = nextPlanned(data, today);
  const nextMax = maxSchedule(data)[0];
  const live = showCls ? liveClass(classes, now) : null;

  // Kalenderraster: Montag vor dem 1. bis Sonntag nach dem Monatsende
  const first = `${month}-01`;
  const gridStart = weekStart(first);
  const lastDay = toISO(new Date(parseISO(first).getFullYear(), parseISO(first).getMonth() + 1, 0));
  const gridEnd = addDays(weekStart(lastDay), 6);
  const marks = useMemo(() => calendarMarks(data, gridStart, gridEnd, today), [data, gridStart, gridEnd, today]);
  const dueDates = new Set(maxSchedule(data).map((m) => m.due));
  const cells: string[] = [];
  for (let d = gridStart; d <= gridEnd; d = addDays(d, 1)) cells.push(d);

  const shiftMonth = (n: number) => {
    const d = parseISO(first);
    d.setMonth(d.getMonth() + n);
    setMonth(toISO(d).slice(0, 7));
  };

  // Einfach-Tipp öffnet den Tag, Doppeltipp verschiebt den Termin der Woche
  const tap = useRef<{ d: string; t: number; timer?: number } | null>(null);
  const onDay = (d: string) => {
    const t = Date.now();
    const last = tap.current;
    if (last && last.d === d && t - last.t < 320) {
      window.clearTimeout(last.timer);
      tap.current = null;
      const r = moveTo(data, d);
      if (r.kind === 'none') { toast(r.reason); return; }
      updateMeta({ planMoves: r.planMoves });
      tick();
      toast(r.kind === 'moved' ? `${shortDate(r.from)} → ${shortDate(r.to)} verschoben` : `Zurück auf ${shortDate(r.to)}`);
      return;
    }
    if (last) window.clearTimeout(last.timer);
    tap.current = { d, t, timer: window.setTimeout(() => { tap.current = null; setDay(d); }, 300) };
  };

  const maxBar = Math.max(st.goal + 1, ...weeks.map((w) => w.count));

  return (
    <div className="screen overview">
      <div className="topbar">
        <h1>Übersicht</h1>
        <button className="pill sm" onClick={() => setDesign(true)}><Icon name="brush" size={16} /> Gestalten</button>
      </div>
      <div className="scroll" style={{ paddingBottom: 'calc(var(--sab) + 60px)' }}>
        <div className="section-title" style={{ marginTop: 4 }}>Als Nächstes</div>
        <div className="nx-row">
          {np && (
            <button className="nx card" onClick={() => onPlan(np.plan)}>
              <small>Training</small>
              <span className="nx-main"><Badge plan={np.plan} /> <b className="num">{shortDate(np.date)}</b></span>
              <span className="muted">{relDay(np.date, today)}</span>
            </button>
          )}
          {nextMax && (
            <div className="nx card">
              <small>Maximalkraft</small>
              <span className="nx-main">
                {nextMax.due <= addDays(today, 1) ? <><Icon name="check" size={15} stroke={2.6} /> <b>fällig</b></> : <b className="num">{shortDate(nextMax.due)}</b>}
              </span>
              <span className="muted">
                {maxSchedule(data).filter((m) => m.due === nextMax.due).map((m) => m.name).join(', ')}
                {nextMax.due > addDays(today, 1) && ` · ${relDay(nextMax.due, today)}`}
              </span>
            </div>
          )}
          {live && (live.running || live.next) && (
            <div className="nx card">
              <small>Kurs</small>
              <b>{(live.running ?? live.next)!.c.name}</b>
              <span className="muted">
                {live.running ? `läuft · noch ${live.running.left} Min.` : `${relDay(live.next!.date, today)} · ${live.next!.c.start}`}
              </span>
            </div>
          )}
        </div>

        <div className="section-title">Streak</div>
        <div className="card">
          <div className="streak-row">
            <div>
              <div className="big num">{days}</div>
              <div className="muted lbl">Trainingstage</div>
            </div>
            <div className="bars" aria-label="Trainings pro Woche, letzte 8 Wochen">
              <div className="goal" style={{ bottom: `${(st.goal / maxBar) * 100}%` }} />
              {weeks.map((w, i) => (
                <div key={w.week} className={i === weeks.length - 1 ? 'cur' : ''} style={{ height: `${(Math.max(w.count, 0.15) / maxBar) * 100}%` }} title={`${shortDate(w.week)}: ${w.count}`} />
              ))}
            </div>
          </div>
          <div className="streak-foot muted num">
            <span>{st.current} {st.current === 1 ? 'Woche' : 'Wochen'} in Folge · Bester {st.best}</span>
            <span>{st.thisWeekPaused ? 'Pause' : `Diese Woche ${Math.min(st.thisWeek, st.goal)}/${st.goal}`}</span>
          </div>
        </div>

        <div className="section-title">Kalender</div>
        <div className={`card cal ${showCls ? 'show-cls' : ''}`}>
          <div className="cal-head">
            <button className="iconbtn" onClick={() => shiftMonth(-1)} aria-label="Vorheriger Monat"><Icon name="chevron-left" size={20} /></button>
            <b>{MONTHS[parseISO(first).getMonth()]} {parseISO(first).getFullYear()}</b>
            <button className="iconbtn flip" onClick={() => shiftMonth(1)} aria-label="Nächster Monat"><Icon name="chevron-left" size={20} /></button>
          </div>
          <div className="cal-grid wd">{WD_SHORT.map((w) => <div key={w}>{w}</div>)}</div>
          <div className="cal-grid">
            {cells.map((d) => {
              const m = marks.get(d);
              const other = d.slice(0, 7) !== month;
              const hasCls = showCls && classesOn(classes, d).length > 0;
              return (
                <button key={d} className={`cal-day ${other ? 'other' : ''} ${d === today ? 'today' : ''}`} onClick={() => onDay(d)} aria-label={`${shortDate(d)}${m ? `, Tag ${m.plan} ${m.status === 'done' ? 'trainiert' : m.status === 'planned' ? 'geplant' : 'ausgefallen'}` : ''}`}>
                  <span className="n num">{parseISO(d).getDate()}</span>
                  {m && <Marker m={m} />}
                  {dueDates.has(d) && <span className="cal-chk"><Icon name="check" size={9} stroke={3.2} /></span>}
                  {hasCls && <span className="cal-cls" />}
                </button>
              );
            })}
          </div>
          <div className="cal-hint muted">Doppeltippen verschiebt den Termin der Woche auf diesen Tag.</div>
        </div>

        <div className="section-title">Kurse</div>
        <div className="card">
          <label className="toggle-row">
            <span>Kurse anzeigen</span>
            <input type="checkbox" className="switch" checked={showCls} onChange={(e) => updateMeta({ showClasses: e.target.checked })} />
          </label>
          {showCls && (
            <>
              {live?.running ? (
                <div className="livecard"><span className="pulse" /><div><b>Läuft gerade: {live.running.c.name}</b><span className="muted num">{live.running.c.start}–{endTime(live.running.c)} · noch {live.running.left} Min.</span></div></div>
              ) : live?.next ? (
                <div className="livecard idle"><span className="pulse" /><div><b>Als Nächstes: {live.next.c.name}</b><span className="muted num">{relDay(live.next.date, today)} · {live.next.c.start}</span></div></div>
              ) : (
                <div className="muted" style={{ margin: '12px 0 4px', fontSize: 15 }}>Noch keine Kurse eingetragen.</div>
              )}
              <div className="cls-list">
                {sortClasses(classes).map((c) => (
                  <div key={c.id} className={`cls-row ${live?.running?.c.id === c.id ? 'now' : ''}`}>
                    <b>{WD_SHORT[c.weekday - 1]} · {c.name}</b>
                    <span className="muted num">{c.start} · {c.minutes} Min.</span>
                  </div>
                ))}
              </div>
              <button className="linkbtn" onClick={() => setEditCls(true)}>Kurse bearbeiten</button>
            </>
          )}
        </div>
      </div>

      <DaySheet data={data} date={day} marks={marks} onClose={() => setDay(null)} onPlan={(p) => { setDay(null); onPlan(p); }} />
      <ClassesSheet open={editCls} classes={classes} onClose={() => setEditCls(false)} />
      <DesignSheet data={data} open={design} today={today} onClose={() => setDesign(false)} />
    </div>
  );
}

function Badge({ plan }: { plan: Plan }) {
  return <span className="mk done" style={{ background: tint(plan) }}>{plan}</span>;
}

function Marker({ m }: { m: DayMark }) {
  const style = m.status === 'done' ? { background: tint(m.plan) } : { boxShadow: `inset 0 0 0 1.8px ${tint(m.plan)}` };
  return <span className={`mk ${m.status} ${m.moved ? 'moved' : ''}`} style={style}>{m.plan}</span>;
}

function DaySheet(props: { data: Data; date: string | null; marks: Map<string, DayMark>; onClose: () => void; onPlan: (p: Plan) => void }) {
  const { data, date } = props;
  const em = useMemo(() => entryMap(data.entries), [data.entries]);
  const [shown, setShown] = useState<string | null>(null);
  useEffect(() => { if (date) setShown(date); }, [date]);
  const d = shown;
  const m = d ? props.marks.get(d) : undefined;
  const sessions = d ? data.sessions.filter((s) => s.date === d) : [];
  const meta = metaOf(data);
  const cls = d && meta.showClasses ? classesOn(data.classes ?? [], d) : [];
  const moves = d ? meta.planMoves[weekStart(d)] ?? {} : {};
  const movedFrom = Object.entries(moves).find(([, to]) => to === d)?.[0];
  const rows = sessions.flatMap((s) =>
    devicesOf(data, s.plan).map((dv) => ({ dv, e: em.get(`${s.id}|${dv.id}`) })).filter((r) => r.e && (r.e.weight != null || r.e.note)),
  );
  return (
    <Sheet open={!!date} onClose={props.onClose}>
      {d && (
        <>
          <div className="day-head">
            {m && <Marker m={m} />}
            <div>
              <h2 className="num">{shortDate(d)}{parseISO(d).getFullYear()}</h2>
              <div className="subtitle">
                {m?.status === 'done' ? `Tag ${m.plan} · ${rows.length} Geräte`
                  : m?.status === 'planned' ? `Geplant: Tag ${m.plan}${movedFrom ? ` · verschoben von ${shortDate(movedFrom)}` : ''}`
                  : m?.status === 'missed' ? `Geplant war Tag ${m.plan} – kein Problem`
                  : 'Kein Training'}
              </div>
            </div>
          </div>
          {rows.length > 0 && (
            <div className="day-list">
              {rows.map(({ dv, e }) => (
                <div className="list-row" key={dv.id}>
                  <span className="nm">{dv.name}</span>
                  <span className="val num">{e!.weight != null ? `${fmtKg(e!.weight)} kg` : ''}</span>
                  {e!.note && <span className="note">{e!.note}</span>}
                </div>
              ))}
            </div>
          )}
          {cls.length > 0 && (
            <div className="day-list">
              {cls.map((c) => (
                <div className="list-row" key={c.id}>
                  <span className="nm">{c.name}</span>
                  <span className="note num">{c.start}–{endTime(c)}</span>
                </div>
              ))}
            </div>
          )}
          {m && m.status !== 'missed' && (
            <button className="btn full" style={{ marginTop: 14 }} onClick={() => props.onPlan(m.plan)}>Tabelle Tag {m.plan} öffnen</button>
          )}
        </>
      )}
    </Sheet>
  );
}

const EMPTY: Omit<GymClass, 'id'> = { name: '', weekday: 1, start: '18:00', minutes: 45, note: '' };

function ClassesSheet(props: { open: boolean; classes: GymClass[]; onClose: () => void }) {
  const [form, setForm] = useState<(Omit<GymClass, 'id'> & { id?: string }) | null>(null);
  const close = () => { setForm(null); props.onClose(); };
  const save = async () => {
    if (!form || !form.name.trim()) return;
    await saveClass({ ...form, name: form.name.trim(), minutes: Math.max(5, Math.round(form.minutes) || 45) });
    tick();
    setForm(null);
  };
  return (
    <Sheet open={props.open} onClose={close}>
      {!form ? (
        <>
          <div className="sheet-head">
            <h2>Kurse</h2>
            <button className="pill sm" onClick={close}>Fertig</button>
          </div>
          <div className="subtitle">Dein Wochenplan im Studio. Tippen zum Ändern.</div>
          <div className="day-list">
            {sortClasses(props.classes).map((c) => (
              <button className="list-row" key={c.id} onClick={() => setForm({ ...c })}>
                <span className="nm">{WD_SHORT[c.weekday - 1]} · {c.name}</span>
                <span className="note num">{c.start} · {c.minutes} Min.{c.note ? ` · ${c.note}` : ''}</span>
              </button>
            ))}
          </div>
          <button className="btn full" style={{ marginTop: 14 }} onClick={() => setForm({ ...EMPTY })}><Icon name="plus" size={18} /> Kurs hinzufügen</button>
        </>
      ) : (
        <>
          <h2>{form.id ? 'Kurs ändern' : 'Neuer Kurs'}</h2>
          <div className="field" style={{ marginTop: 10 }}>
            <label>Name</label>
            <input className="input" value={form.name} placeholder="z. B. Yoga" onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </div>
          <div className="field">
            <label>Wochentag</label>
            <div className="seg tight">
              {WD_SHORT.map((w, i) => (
                <button key={w} className={form.weekday === i + 1 ? 'on' : ''} onClick={() => setForm({ ...form, weekday: i + 1 })}>{w}</button>
              ))}
            </div>
          </div>
          <div className="btn-row">
            <div className="field">
              <label>Beginn</label>
              <input className="input num" type="time" value={form.start} onChange={(e) => setForm({ ...form, start: e.target.value || '18:00' })} />
            </div>
            <div className="field">
              <label>Dauer (Min.)</label>
              <input className="input num" inputMode="numeric" value={String(form.minutes)} onChange={(e) => setForm({ ...form, minutes: Number(e.target.value.replace(/\D/g, '')) || 0 })} />
            </div>
          </div>
          <div className="field">
            <label>Notiz</label>
            <input className="input" value={form.note} placeholder="optional" onChange={(e) => setForm({ ...form, note: e.target.value })} />
          </div>
          <div className="btn-row">
            {form.id && <button className="btn danger" onClick={async () => { await deleteClass(form.id!); setForm(null); }}>Löschen</button>}
            <button className="btn secondary" onClick={() => setForm(null)}>Abbrechen</button>
            <button className="btn" onClick={save}>Sichern</button>
          </div>
        </>
      )}
    </Sheet>
  );
}

