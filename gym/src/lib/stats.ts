import type { Plan } from './types';
import type { Data } from './logic';
import { trainedSessions, devicesOf } from './logic';
import { parseISO, toISO, weekStart } from './format';
import { planForDate } from './rewards';

/*
 * Trainingstage, Wochen-Streak und Maximalkraft-Erinnerung.
 * Alles wird aus den Daten berechnet; gespeichert werden nur die Einstellungen
 * (Wochenziel, Test-Intervall), Pause-Wochen und ausgelassene Erinnerungen (Meta).
 */

export interface Meta {
  /** Trainings pro Woche, damit die Woche für den Streak zählt. */
  weeklyGoal: number;
  /** Abstand zwischen zwei Maximalkraft-Tests in Wochen. */
  maxIntervalWeeks: number;
  /** Montage (YYYY-MM-DD) von Wochen, die als Pause markiert sind. */
  pauseWeeks: string[];
  /** Gerät → Datum, an dem die Max-Erinnerung ausgelassen wurde (Uhr beginnt neu). */
  maxSkips: Record<string, string>;
}

export const DEFAULT_META: Meta = { weeklyGoal: 3, maxIntervalWeeks: 6, pauseWeeks: [], maxSkips: {} };

export function metaOf(data: Data): Meta {
  return { ...DEFAULT_META, ...(data.meta ?? {}) };
}

export function addDays(iso: string, n: number): string {
  const d = parseISO(iso);
  d.setDate(d.getDate() + n);
  return toISO(d);
}

/** Anzahl verschiedener Tage mit mindestens einem eingetragenen Gewicht. */
export function trainingDays(data: Data, upTo?: string): number {
  return new Set(trainedSessions(data).map((s) => s.date).filter((d) => !upTo || d <= upTo)).size;
}

function daysPerWeek(data: Data): Map<string, number> {
  const days = new Set(trainedSessions(data).map((s) => s.date));
  const m = new Map<string, number>();
  for (const d of days) m.set(weekStart(d), (m.get(weekStart(d)) ?? 0) + 1);
  return m;
}

export interface StreakInfo {
  /** Wochen in Folge mit erreichtem Ziel. */
  current: number;
  best: number;
  /** Trainingstage in der laufenden Woche. */
  thisWeek: number;
  goal: number;
  thisWeekPaused: boolean;
}

/**
 * Wochen-Streak: Wochen (Mo–So) in Folge mit ≥ Ziel Trainingstagen.
 * Die laufende Woche zählt mit, sobald das Ziel erreicht ist, bricht den Streak aber nie.
 * Pause-Wochen werden übersprungen (zählen nicht, brechen nicht).
 */
export function streak(data: Data, today: string): StreakInfo {
  const meta = metaOf(data);
  const goal = Math.max(1, meta.weeklyGoal);
  const per = daysPerWeek(data);
  const paused = new Set(meta.pauseWeeks);
  const cur = weekStart(today);
  const hit = (w: string) => (per.get(w) ?? 0) >= goal;

  // aktuell: rückwärts ab dieser Woche
  let current = 0;
  let w = cur;
  if (hit(w)) current++;
  w = addDays(w, -7);
  const first = [...per.keys()].sort()[0];
  while (first && w >= first) {
    if (paused.has(w)) { w = addDays(w, -7); continue; }
    if (!hit(w)) break;
    current++;
    w = addDays(w, -7);
  }

  // bester: vorwärts über alle Wochen bis jetzt
  let best = 0, run = 0;
  if (first) {
    for (let x = first; x <= cur; x = addDays(x, 7)) {
      if (paused.has(x)) continue;
      if (hit(x)) { run++; best = Math.max(best, run); }
      else if (x !== cur) run = 0;
    }
  }
  return { current, best: Math.max(best, current), thisWeek: per.get(cur) ?? 0, goal, thisWeekPaused: paused.has(cur) };
}

export interface MaxDue {
  deviceId: string;
  name: string;
  plan: Plan;
  /** Letzter Test (oder letztes Auslassen). */
  since: string;
  lastTest: string;
  due: string;
}

/**
 * Fällige Maximalkraft-Tests: nur Geräte mit mindestens einem Test.
 * Sichtbar ab dem Tag vor der Fälligkeit, bis ein neuer Wert eingetragen
 * oder die Erinnerung ausgelassen wird.
 */
export function maxDue(data: Data, today: string): MaxDue[] {
  const meta = metaOf(data);
  const out: MaxDue[] = [];
  for (const plan of ['A', 'B'] as const) {
    for (const d of devicesOf(data, plan)) {
      const tests = data.maxTests.filter((m) => m.deviceId === d.id).map((m) => m.date).sort();
      if (tests.length === 0) continue;
      const lastTest = tests[tests.length - 1];
      const skip = meta.maxSkips[d.id];
      const since = skip && skip > lastTest ? skip : lastTest;
      const due = addDays(since, meta.maxIntervalWeeks * 7);
      if (today >= addDays(due, -1)) out.push({ deviceId: d.id, name: d.name, plan, since, lastTest, due });
    }
  }
  return out;
}

/** Plan des nächsten (bzw. heutigen) Trainings. */
export function nextPlan(data: Data, today: string): Plan {
  return planForDate(data, today);
}
