import { describe, expect, it } from 'vitest';
import { buildSeed } from './seed';
import type { Data } from './logic';
import { maxDue, streak, trainingDays } from './stats';
import { challengesFor } from './rewards';

const seed = (meta: Data['meta'] = {}): Data => ({ ...buildSeed('ben'), meta });
const id = (d: Data, name: string) => d.devices.find((x) => x.name === name)!.id;

describe('Trainingstage & Streak', () => {
  it('zählt Trainingstage', () => {
    expect(trainingDays(seed())).toBe(8);
  });

  it('Wochen-Streak mit 3×/Woche', () => {
    // Wochen ab 26.10. und 2.11. je 3 Trainings, 19.10. und 9.11. nur 1
    expect(streak(seed(), '2026-11-08')).toMatchObject({ current: 2, best: 2, thisWeek: 3 });
    // laufende Woche (1/3) bricht nicht
    expect(streak(seed(), '2026-11-13')).toMatchObject({ current: 2, thisWeek: 1 });
    // eine Woche ganz ohne Training danach → Streak vorbei, Bester bleibt
    expect(streak(seed(), '2026-11-29')).toMatchObject({ current: 0, best: 2 });
  });

  it('Pause-Wochen brechen den Streak nicht', () => {
    const d = seed({ pauseWeeks: ['2026-11-09', '2026-11-16'] });
    expect(streak(d, '2026-11-29')).toMatchObject({ current: 2, best: 2 });
  });

  it('Wochenziel 2 und Wochen-Challenge folgen der Einstellung', () => {
    const d = seed({ weeklyGoal: 2 });
    expect(streak(d, '2026-11-08').goal).toBe(2);
    const w = challengesFor(d, '2026-11-08', 'week')[0];
    expect(w).toMatchObject({ title: '2 Trainings diese Woche', goal: 2, done: true });
  });
});

describe('Maximalkraft-Erinnerung', () => {
  it('erst ab dem Tag vor der Fälligkeit (6 Wochen)', () => {
    const d = seed();
    expect(maxDue(d, '2026-12-15')).toEqual([]);
    expect(maxDue(d, '2026-12-16').map((m) => m.name).sort()).toEqual(['Beinpresse', 'Latzug']);
    expect(maxDue(d, '2026-12-17').map((m) => m.name).sort()).toEqual(['Beinpresse', 'Latzug', 'Ruderzug']);
    expect(maxDue(d, '2026-12-17').find((m) => m.name === 'Beinpresse')).toMatchObject({ due: '2026-12-17', plan: 'A' });
  });

  it('nur für schon gemessene Geräte', () => {
    expect(maxDue(seed(), '2027-06-01').map((m) => m.name).sort()).toEqual(['Beinpresse', 'Latzug', 'Ruderzug']);
  });

  it('verschwindet nach neuem Wert oder Auslassen', () => {
    const d = seed({ maxSkips: {} });
    d.maxTests.push({ id: 'x', deviceId: id(d, 'Latzug'), date: '2026-12-17', max: 120, suggested: null, note: '' });
    d.meta = { maxSkips: { [id(d, 'Beinpresse')]: '2026-12-17' } };
    expect(maxDue(d, '2026-12-17').map((m) => m.name)).toEqual(['Ruderzug']);
    // Auslassen startet die Uhr neu: wieder ab 27.1.
    expect(maxDue(d, '2027-01-27').map((m) => m.name)).toContain('Beinpresse');
  });
});
