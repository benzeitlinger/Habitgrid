import type { GymClass } from './types';
import { toISO } from './format';
import { isoWeekday } from './plan';

/** Minuten seit Mitternacht für 'HH:MM'. */
export function toMin(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

export function endTime(c: GymClass): string {
  const t = (toMin(c.start) + c.minutes) % (24 * 60);
  return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
}

export function sortClasses(cs: GymClass[]): GymClass[] {
  return [...cs].sort((a, b) => a.weekday - b.weekday || toMin(a.start) - toMin(b.start));
}

export function classesOn(cs: GymClass[], iso: string): GymClass[] {
  const wd = isoWeekday(iso);
  return sortClasses(cs.filter((c) => c.weekday === wd));
}

export interface LiveInfo {
  running: { c: GymClass; left: number } | null;
  next: { c: GymClass; inMin: number; date: string } | null;
}

/**
 * Was läuft gerade, was kommt als Nächstes – rein aus dem Wochenplan.
 * Kurse über Mitternacht und der Sprung So → Mo werden berücksichtigt.
 */
export function liveClass(cs: GymClass[], now: Date): LiveInfo {
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const today = isoWeekday(toISO(now));
  let running: LiveInfo['running'] = null;
  let next: LiveInfo['next'] = null;
  // dayOffset −1 (gestern, falls über Mitternacht) bis +7
  for (let off = -1; off <= 7; off++) {
    const wd = ((today - 1 + off + 7 * 2) % 7) + 1;
    for (const c of cs) {
      if (c.weekday !== wd) continue;
      const start = off * 1440 + toMin(c.start);
      const end = start + c.minutes;
      if (start <= nowMin && nowMin < end) {
        if (!running || end - nowMin < running.left) running = { c, left: end - nowMin };
      } else if (start > nowMin) {
        if (!next || start - nowMin < next.inMin) {
          const d = new Date(now);
          d.setDate(d.getDate() + off);
          next = { c, inMin: start - nowMin, date: toISO(d) };
        }
      }
    }
  }
  return { running, next };
}

/** Startliste (Beispiele, bis der echte Kursplan eingetragen ist). */
export const EXAMPLE_CLASSES: Omit<GymClass, 'id'>[] = [
  { name: 'Bauch-Beine-Po', weekday: 1, start: '18:00', minutes: 45, note: 'Beispiel' },
  { name: 'Yoga', weekday: 2, start: '19:00', minutes: 60, note: 'Beispiel' },
  { name: 'Rücken-Fit', weekday: 3, start: '12:15', minutes: 30, note: 'Beispiel' },
  { name: 'Cycling', weekday: 4, start: '18:30', minutes: 45, note: 'Beispiel' },
  { name: 'Pilates', weekday: 6, start: '10:00', minutes: 50, note: 'Beispiel' },
  { name: 'Stretching', weekday: 7, start: '11:00', minutes: 45, note: 'Beispiel' },
];
