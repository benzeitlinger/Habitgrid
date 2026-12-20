import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { buildSeed } from './seed';
import type { Data } from './logic';
import type { GymClass, Plan } from './types';
import { maxSchedule, weeklyCounts, type Meta } from './stats';
import { calendarMarks, moveTo, nextPlanned } from './plan';
import { liveClass } from './classes';
import { activeTheme, nextUnlock, themeDefs, themeStates } from './unlocks';
import Dexie from 'dexie';
import { exportBackup, GymDB, importBackup, parseBackup } from './db';

function data(meta: Partial<Meta> = {}): Data {
  const s = buildSeed('ben');
  return { devices: s.devices, sessions: s.sessions, entries: s.entries, maxTests: s.maxTests, meta };
}
function train(d: Data, date: string, plan: Plan, weights: Record<string, number> = {}) {
  const id = `t-${date}`;
  d.sessions.push({ id, plan, date });
  const devs = d.devices.filter((x) => x.plan === plan);
  d.entries.push({ id: `${id}-0`, sessionId: id, deviceId: devs[0].id, weight: 10, note: '' });
  for (const [name, w] of Object.entries(weights)) {
    const dev = d.devices.find((x) => x.name === name)!;
    d.entries.push({ id: `${id}-${name}`, sessionId: id, deviceId: dev.id, weight: w, note: '' });
  }
}

describe('Statistik', () => {
  it('weeklyCounts zählt Trainingstage pro Woche', () => {
    expect(weeklyCounts(data(), '2026-11-13', 3)).toEqual([
      { week: '2026-10-26', count: 3 }, { week: '2026-11-02', count: 3 }, { week: '2026-11-09', count: 1 },
    ]);
  });
  it('maxSchedule liefert den nächsten Test auch vor der Sichtbarkeit', () => {
    const m = maxSchedule(data());
    expect(m[0].due).toBe('2026-12-17');
    expect(m.find((x) => x.name === 'Ruderzug')!.due).toBe('2026-12-18');
  });
});

describe('Kurse live', () => {
  const C = (weekday: number, start: string, minutes: number, name = 'K'): GymClass => ({ id: name + weekday + start, name, weekday, start, minutes, note: '' });
  it('läuft gerade + nächster', () => {
    const cs = [C(7, '11:00', 45, 'Stretching'), C(1, '18:00', 45, 'BBP')];
    const l = liveClass(cs, new Date(2026, 11, 20, 11, 20)); // So
    expect(l.running?.c.name).toBe('Stretching');
    expect(l.running?.left).toBe(25);
    expect(l.next?.c.name).toBe('BBP');
    expect(l.next?.date).toBe('2026-12-21');
  });
  it('über Mitternacht und Wochenwechsel', () => {
    const cs = [C(7, '23:30', 60, 'Nacht')];
    const l = liveClass(cs, new Date(2026, 11, 21, 0, 15)); // Mo 00:15
    expect(l.running?.c.name).toBe('Nacht');
    expect(l.running?.left).toBe(15);
    expect(l.next?.date).toBe('2026-12-27');
  });
});

describe('Designs', () => {
  it('Schulterpresse 26 (Bestwert) gesperrt, 30 frei', () => {
    const d = data();
    const sch = () => themeStates(d, '2026-11-13', 'ben').find((t) => t.def.id === 'schulter')!;
    expect(sch().unlocked).toBe(false);
    expect(sch().label).toBe('Schulterpresse 26 / 30 kg');
    train(d, '2026-11-16', 'A', { Schulterpresse: 30 });
    expect(sch().unlocked).toBe(true);
  });
  it('Herbst ab 10 Trainingstagen, gesperrtes Design fällt auf Sand zurück', () => {
    const d = data();
    expect(activeTheme(d, '2026-11-13', 'herbst', 'ben').id).toBe('sand');
    train(d, '2026-11-16', 'B'); train(d, '2026-11-18', 'A');
    expect(activeTheme(d, '2026-11-18', 'herbst', 'ben').id).toBe('herbst');
  });
  it('Freundin: +5 kg über dem ersten Gewicht', () => {
    const s = buildSeed('partner');
    const d: Data = { devices: s.devices, sessions: s.sessions, entries: s.entries, maxTests: s.maxTests };
    const bein = () => themeStates(d, '2026-11-27', 'partner').find((t) => t.def.id === 'bein')!;
    expect(bein().unlocked).toBe(false);
    train(d, '2026-11-30', 'A', { Beinpresse: 106 });
    expect(bein().unlocked).toBe(true);
  });
});

describe('Themes (Beta)', () => {
  const st = (d: Data, id: string, today = '2026-11-13', profile = 'ben') =>
    themeStates(d, today, profile, true).find((t) => t.def.id === id)!;
  it('sieben Themes, Sand frei, ohne Beta die alten Designs', () => {
    expect(themeDefs('ben', true).map((t) => t.id)).toEqual(['sand', 'papier', 'gummi', 'garten', 'terminal', 'neon', 'eisen']);
    expect(themeDefs('ben', false).map((t) => t.id)).toContain('herbst');
    expect(st(data(), 'sand').unlocked).toBe(true);
  });
  it('Papier ab 10 Trainingstagen', () => {
    const d = data();
    train(d, '2026-11-16', 'B');
    expect(st(d, 'papier', '2026-11-16')).toMatchObject({ unlocked: false, label: '9 / 10 Trainingstage' });
    train(d, '2026-11-18', 'A');
    expect(st(d, 'papier', '2026-11-18').unlocked).toBe(true);
    expect(activeTheme(d, '2026-11-18', 'papier', 'ben', true).id).toBe('papier');
  });
  it('Garten ab 3 Bäumen (15 Trainings)', () => {
    const d = data();
    expect(st(d, 'garten').label).toBe('1 / 3 Bäume im Garten');
    for (let i = 0; i < 7; i++) train(d, `2026-11-${16 + i}`, i % 2 ? 'A' : 'B');
    expect(st(d, 'garten', '2026-11-22').unlocked).toBe(true);
  });
  it('Terminal mit Schulterpresse 30, Neon/Eisen noch zu', () => {
    const d = data();
    expect(st(d, 'terminal').label).toBe('Schulterpresse 26 / 30 kg');
    train(d, '2026-11-16', 'A', { Schulterpresse: 30 });
    expect(st(d, 'terminal', '2026-11-16').unlocked).toBe(true);
    expect(st(d, 'neon', '2026-11-16').unlocked).toBe(false);
    expect(st(d, 'eisen', '2026-11-16').def.dark).toBe(true);
  });
  it('Freundin: dunkle Themes mit +5 kg', () => {
    const s = buildSeed('partner');
    const d: Data = { devices: s.devices, sessions: s.sessions, entries: s.entries, maxTests: s.maxTests };
    const term = () => st(d, 'terminal', '2026-11-27', 'partner');
    expect(term().def.cond).toEqual({ kind: 'gain', device: 'Beinpresse', kg: 5 });
    expect(term().unlocked).toBe(false);
    train(d, '2026-11-30', 'A', { Beinpresse: 106 });
    expect(st(d, 'terminal', '2026-11-30', 'partner').unlocked).toBe(true);
  });
  it('altes Design „herbst" und gesperrte Themes fallen auf Sand zurück', () => {
    const d = data();
    expect(activeTheme(d, '2026-11-13', 'herbst', 'ben', true).id).toBe('sand');
    expect(activeTheme(d, '2026-11-13', 'neon', 'ben', true).id).toBe('sand');
  });
  it('nächstes Theme = gesperrt mit meistem Fortschritt', () => {
    const nx = nextUnlock(themeStates(data(), '2026-11-13', 'ben', true))!;
    expect(nx.def.id).toBe('terminal'); // 26/30 kg (87 %) vor 8/10 Tagen (80 %)
  });
});

describe('Wochenplan', () => {
  it('A/B abwechselnd ab dem nächsten Plan, verpasst nur blass', () => {
    const d = data();
    const m = calendarMarks(d, '2026-11-16', '2026-11-22', '2026-11-20');
    expect(m.get('2026-11-16')).toEqual({ plan: 'B', status: 'missed', moved: false });
    expect(m.get('2026-11-18')?.status).toBe('missed');
    expect(m.get('2026-11-20')).toEqual({ plan: 'B', status: 'planned', moved: false });
    expect(nextPlanned(d, '2026-11-20')).toEqual({ date: '2026-11-20', plan: 'B' });
  });
  it('Extra-Training in der Woche deckt einen verpassten Termin ab', () => {
    const d = data();
    train(d, '2026-11-17', 'B');
    const m = calendarMarks(d, '2026-11-16', '2026-11-22', '2026-11-20');
    expect(m.has('2026-11-16')).toBe(false);
    expect(m.get('2026-11-17')?.status).toBe('done');
    expect(m.get('2026-11-18')?.status).toBe('missed');
  });
  it('Mo offen, Doppeltipp auf Di → Termin auf Di; nochmal → zurück', () => {
    const d = data();
    const r = moveTo(d, '2026-12-22');
    expect(r.kind).toBe('moved');
    if (r.kind === 'none') return;
    expect(r.from).toBe('2026-12-21');
    d.meta = { planMoves: r.planMoves };
    const m = calendarMarks(d, '2026-12-21', '2026-12-27', '2026-12-22');
    expect(m.has('2026-12-21')).toBe(false);
    expect(m.get('2026-12-22')).toMatchObject({ status: 'planned', moved: true });
    expect([...m.keys()].sort()).toEqual(['2026-12-22', '2026-12-23', '2026-12-25']);
    const u = moveTo(d, '2026-12-22');
    expect(u.kind).toBe('undone');
    if (u.kind === 'none') return;
    expect(u.planMoves).toEqual({});
  });
  it('trainierte Tage werden nicht verschoben', () => {
    const d = data();
    train(d, '2026-12-21', 'B');
    const r = moveTo(d, '2026-12-22');
    expect(r.kind === 'moved' && r.from).toBe('2026-12-23');
    expect(moveTo(d, '2026-12-21').kind).toBe('none');
  });
});

describe('Backup mit Kursen', () => {
  it('Startkurse, Export, Import ohne Kurse lässt sie stehen', async () => {
    const db = new GymDB('beta-test');
    const b = await exportBackup(db);
    expect(b.classes?.length).toBe(6);
    const fromMain = parseBackup(JSON.stringify({ ...b, classes: undefined }));
    await importBackup(fromMain, db);
    expect(await db.classes.count()).toBe(6);
    const one = parseBackup(JSON.stringify({ ...b, classes: [b.classes![0]] }));
    await importBackup(one, db);
    expect(await db.classes.count()).toBe(1);
    expect(() => parseBackup(JSON.stringify({ ...b, classes: [{ id: 'x', name: 'Y', weekday: 9, start: '10:00', minutes: 30 }] }))).toThrow();
    db.close();
  });
  it('Update v3 → v4 behält alle Daten und legt Kurse an', async () => {
    // So sieht die echte App vor dem Update aus (Schema v1–v3).
    const old = new Dexie('upgrade-test');
    old.version(1).stores({
      devices: 'id, plan, order',
      sessions: 'id, plan, date',
      entries: 'id, sessionId, deviceId, &[sessionId+deviceId]',
      maxTests: 'id, deviceId, date',
    });
    old.version(2).stores({});
    old.version(3).stores({ meta: 'key' });
    const seed = buildSeed('ben');
    await old.open();
    await old.table('devices').bulkAdd(seed.devices);
    await old.table('sessions').bulkAdd([...seed.sessions, { id: 'mine', plan: 'B', date: '2026-12-18' }]);
    await old.table('entries').bulkAdd([...seed.entries, { id: 'mine-e', sessionId: 'mine', deviceId: seed.devices.find((d) => d.plan === 'B')!.id, weight: 61.1, note: '2. Satz 10' }]);
    await old.table('maxTests').bulkAdd(seed.maxTests);
    await old.table('meta').put({ key: 'main', value: { weeklyGoal: 2, pauseWeeks: ['2026-12-07'] } });
    old.close();

    const db = new GymDB('upgrade-test');
    await db.open();
    expect(db.verno).toBe(4);
    expect(await db.devices.count()).toBe(seed.devices.length);
    expect(await db.sessions.count()).toBe(seed.sessions.length + 1);
    expect(await db.entries.count()).toBe(seed.entries.length + 1);
    expect((await db.entries.get('mine-e'))).toMatchObject({ weight: 61.1, note: '2. Satz 10' });
    expect(await db.maxTests.count()).toBe(seed.maxTests.length);
    expect((await db.meta.get('main'))?.value).toEqual({ weeklyGoal: 2, pauseWeeks: ['2026-12-07'] });
    expect(await db.classes.count()).toBe(6);
    db.close();
  });
});
