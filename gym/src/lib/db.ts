import Dexie, { type EntityTable } from 'dexie';
import type { Backup, Device, Entry, GymClass, MaxTest, Session } from './types';
import { buildSeed, SEED_PROFILE, TARGETS_SET_AT } from './seed';
import { EXAMPLE_CLASSES } from './classes';
import { uid } from './format';

export class GymDB extends Dexie {
  devices!: EntityTable<Device, 'id'>;
  sessions!: EntityTable<Session, 'id'>;
  entries!: EntityTable<Entry, 'id'>;
  maxTests!: EntityTable<MaxTest, 'id'>;
  meta!: EntityTable<{ key: string; value: Record<string, unknown> }, 'key'>;
  /** Kursplan (ab v4). */
  classes!: EntityTable<GymClass, 'id'>;

  constructor(name: string = (import.meta.env?.VITE_DB_NAME as string | undefined) ?? 'gym') {
    super(name);
    this.version(1).stores({
      devices: 'id, plan, order',
      sessions: 'id, plan, date',
      entries: 'id, sessionId, deviceId, &[sessionId+deviceId]',
      maxTests: 'id, deviceId, date',
    });
    // v2: Ziele bekommen ein Datum (für automatische Vorschläge).
    this.version(2).stores({}).upgrade((tx) =>
      tx.table('devices').toCollection().modify((d: Device) => {
        if (d.target != null && !d.targetSetAt) d.targetSetAt = TARGETS_SET_AT;
      }),
    );
    // v3: Einstellungen, Pause-Wochen, ausgelassene Max-Erinnerungen.
    this.version(3).stores({ meta: 'key' });
    // v4: Kursplan. Nur eine neue Tabelle – vorhandene Daten bleiben, wie sie sind.
    // Ben bekommt Beispielkurse zum Bearbeiten, alle anderen eine leere Liste.
    this.version(4).stores({ classes: 'id, weekday' }).upgrade(async (tx) => {
      if (SEED_PROFILE === 'ben' && (await tx.table('classes').count()) === 0) {
        await tx.table('classes').bulkAdd(EXAMPLE_CLASSES.map((c) => ({ ...c, id: uid() })));
      }
    });
    // Erststart: Startdaten aus der Notes-Tabelle einspielen.
    this.on('populate', (tx) => {
      const s = buildSeed();
      tx.table('devices').bulkAdd(s.devices);
      tx.table('sessions').bulkAdd(s.sessions);
      tx.table('entries').bulkAdd(s.entries);
      tx.table('maxTests').bulkAdd(s.maxTests);
      if (SEED_PROFILE === 'ben') tx.table('classes').bulkAdd(EXAMPLE_CLASSES.map((c) => ({ ...c, id: uid() })));
    });
  }
}

export const db = new GymDB();

export async function exportBackup(d: GymDB = db): Promise<Backup> {
  const [devices, sessions, entries, maxTests, meta, classes] = await Promise.all([
    d.devices.toArray(), d.sessions.toArray(), d.entries.toArray(), d.maxTests.toArray(), d.meta.get('main'), d.classes.toArray(),
  ]);
  return { app: 'gym', version: 1, exportedAt: new Date().toISOString(), devices, sessions, entries, maxTests, meta: meta?.value ?? {}, classes };
}

/** Streng prüfen – lieber abbrechen als halb importieren. */
export function parseBackup(text: string): Backup {
  let o: unknown;
  try { o = JSON.parse(text); } catch { throw new Error('Datei ist kein gültiges JSON.'); }
  const b = o as Partial<Backup>;
  if (!b || b.app !== 'gym' || b.version !== 1) throw new Error('Das ist kein Gym-Backup.');
  for (const k of ['devices', 'sessions', 'entries', 'maxTests'] as const) {
    if (!Array.isArray(b[k])) throw new Error(`Backup unvollständig („${k}" fehlt).`);
  }
  const ids = new Set<string>();
  for (const dv of b.devices!) {
    if (typeof dv.id !== 'string' || typeof dv.name !== 'string' || (dv.plan !== 'A' && dv.plan !== 'B'))
      throw new Error('Backup enthält ein ungültiges Gerät.');
    if (!Array.isArray(dv.steps)) dv.steps = [];
    ids.add(dv.id);
  }
  const sids = new Set<string>();
  for (const s of b.sessions!) {
    if (typeof s.id !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s.date)) throw new Error('Backup enthält ein ungültiges Training.');
    sids.add(s.id);
  }
  for (const e of b.entries!) {
    if (!sids.has(e.sessionId) || !ids.has(e.deviceId)) throw new Error('Backup enthält Einträge ohne Gerät/Training.');
    if (e.weight !== null && typeof e.weight !== 'number') throw new Error('Backup enthält ein ungültiges Gewicht.');
    e.note = e.note ?? '';
  }
  for (const m of b.maxTests!) {
    if (!ids.has(m.deviceId) || typeof m.max !== 'number') throw new Error('Backup enthält einen ungültigen Maximalkraft-Eintrag.');
    m.note = m.note ?? '';
  }
  if (b.classes != null) {
    if (!Array.isArray(b.classes)) throw new Error('Backup enthält einen ungültigen Kursplan.');
    for (const c of b.classes) {
      if (typeof c.id !== 'string' || typeof c.name !== 'string' || !(c.weekday >= 1 && c.weekday <= 7) || !/^\d{1,2}:\d{2}$/.test(c.start) || typeof c.minutes !== 'number')
        throw new Error('Backup enthält einen ungültigen Kurs.');
      c.note = c.note ?? '';
    }
  }
  if (b.meta != null && (typeof b.meta !== 'object' || Array.isArray(b.meta))) throw new Error('Backup enthält ungültige Einstellungen.');
  return b as Backup;
}

/** Ersetzt alles. Ein Backup ohne Kursplan (ältere Version) lässt die Kurse stehen. */
export async function importBackup(b: Backup, d: GymDB = db): Promise<void> {
  await d.transaction('rw', [d.devices, d.sessions, d.entries, d.maxTests, d.meta, d.classes], async () => {
    if (Array.isArray(b.classes)) {
      await d.classes.clear();
      await d.classes.bulkAdd(b.classes);
    }
    await Promise.all([d.devices.clear(), d.sessions.clear(), d.entries.clear(), d.maxTests.clear(), d.meta.clear()]);
    if (b.meta && typeof b.meta === 'object') await d.meta.put({ key: 'main', value: b.meta });
    await d.devices.bulkAdd(b.devices);
    await d.sessions.bulkAdd(b.sessions);
    await d.entries.bulkAdd(b.entries);
    await d.maxTests.bulkAdd(b.maxTests);
  });
}
