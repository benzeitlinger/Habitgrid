import type { Plan } from './types';
import type { Data } from './logic';
import { trainedSessions } from './logic';
import { parseISO, weekStart } from './format';
import { addDays, metaOf } from './stats';
import { planForDate } from './rewards';

/*
 * Wochenplan für den Kalender (Beta).
 * Feste Trainings-Wochentage (Meta.planDays), einzelne Termine pro Woche verschiebbar
 * (Meta.planMoves). A/B wechselt sich ab – ausgehend vom nächsten fälligen Plan.
 * Verpasste Termine sind nur blass, nie eine Strafe.
 */

export type DayStatus = 'done' | 'planned' | 'missed';
export interface DayMark { plan: Plan; status: DayStatus; moved: boolean }

/** 1 = Mo … 7 = So */
export function isoWeekday(iso: string): number {
  return ((parseISO(iso).getDay() + 6) % 7) + 1;
}

const flip = (p: Plan): Plan => (p === 'A' ? 'B' : 'A');

export function trainedByDate(data: Data): Map<string, Plan> {
  const m = new Map<string, Plan>();
  for (const s of trainedSessions(data).sort((a, b) => (a.date < b.date ? -1 : 1))) if (!m.has(s.date)) m.set(s.date, s.plan);
  return m;
}

export interface Slot { base: string; date: string; moved: boolean }

/** Geplante Termine einer Woche (nach Verschiebungen), nach Datum sortiert. */
export function weekSlots(data: Data, week: string): Slot[] {
  const meta = metaOf(data);
  const moves = meta.planMoves[week] ?? {};
  const days = [...new Set(meta.planDays)].filter((d) => d >= 1 && d <= 7).sort();
  return days
    .map((d) => {
      const base = addDays(week, d - 1);
      const to = moves[base];
      return { base, date: to ?? base, moved: !!to };
    })
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}

/** Marker für alle Tage von `from` bis `to` (inklusive). */
export function calendarMarks(data: Data, from: string, to: string, today: string): Map<string, DayMark> {
  const out = new Map<string, DayMark>();
  const trained = trainedByDate(data);
  for (const [d, p] of trained) if (d >= from && d <= to) out.set(d, { plan: p, status: 'done', moved: false });

  // Laufende Woche: verpasste Termine blass zeigen (außer durch Extra-Trainings derselben Woche abgedeckt),
  // damit man sie per Doppeltipp verschieben kann. Ältere Wochen bleiben ruhig.
  {
    const w = weekStart(today);
    const slots = weekSlots(data, w);
    const slotDates = new Set(slots.map((s) => s.date));
    let extra = 0;
    for (let i = 0; i < 7; i++) {
      const d = addDays(w, i);
      if (d < today && trained.has(d) && !slotDates.has(d)) extra++;
    }
    for (const s of slots) {
      if (s.date >= today || trained.has(s.date)) continue;
      if (extra > 0) { extra--; continue; }
      if (s.date >= from && s.date <= to) out.set(s.date, { plan: planForDate(data, s.date), status: 'missed', moved: s.moved });
    }
  }

  // Ab heute: geplante Termine, A/B abwechselnd.
  let p = planForDate(data, today);
  if (trained.has(today)) p = flip(p);
  for (let w = weekStart(today); w <= to; w = addDays(w, 7)) {
    for (const s of weekSlots(data, w)) {
      if (s.date < today || trained.has(s.date)) continue;
      if (s.date >= from && s.date <= to) out.set(s.date, { plan: p, status: 'planned', moved: s.moved });
      p = flip(p);
    }
  }
  return out;
}

/** Nächster geplanter Termin ab heute (inkl. heute). */
export function nextPlanned(data: Data, today: string): { date: string; plan: Plan } | null {
  const to = addDays(today, 21);
  const marks = calendarMarks(data, today, to, today);
  const next = [...marks.entries()].filter(([, m]) => m.status === 'planned').sort((a, b) => (a[0] < b[0] ? -1 : 1))[0];
  return next ? { date: next[0], plan: next[1].plan } : null;
}

export type MoveResult =
  | { kind: 'moved' | 'undone'; from: string; to: string; planMoves: Record<string, Record<string, string>> }
  | { kind: 'none'; reason: string };

/**
 * Doppeltipp auf einen Tag: der zeitlich nächste offene Termin derselben Woche wandert dorthin.
 * Doppeltipp auf einen verschobenen Termin nimmt die Verschiebung zurück.
 */
export function moveTo(data: Data, target: string): MoveResult {
  const meta = metaOf(data);
  const week = weekStart(target);
  const moves = { ...(meta.planMoves[week] ?? {}) };
  const save = (m: Record<string, string>) => {
    const all = { ...meta.planMoves };
    if (Object.keys(m).length) all[week] = m; else delete all[week];
    return all;
  };

  const undo = Object.entries(moves).find(([, to]) => to === target);
  if (undo) {
    delete moves[undo[0]];
    return { kind: 'undone', from: target, to: undo[0], planMoves: save(moves) };
  }
  const trained = trainedByDate(data);
  if (trained.has(target)) return { kind: 'none', reason: 'An dem Tag wurde schon trainiert' };
  const slots = weekSlots(data, week);
  if (slots.some((s) => s.date === target)) return { kind: 'none', reason: 'Hier ist schon ein Training geplant' };

  const dist = (a: string) => Math.abs(parseISO(a).getTime() - parseISO(target).getTime());
  const cand = slots
    .filter((s) => !s.moved && !trained.has(s.date))
    .sort((a, b) => dist(a.date) - dist(b.date) || (a.date < b.date ? -1 : 1))[0];
  if (!cand) return { kind: 'none', reason: 'Diese Woche ist kein offener Termin mehr' };
  moves[cand.base] = target;
  return { kind: 'moved', from: cand.base, to: target, planMoves: save(moves) };
}
