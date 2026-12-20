import { useLiveQuery } from 'dexie-react-hooks';
import { db } from './db';
import type { Data } from './logic';

export function useData(): Data | undefined {
  return useLiveQuery(async () => {
    const [devices, sessions, entries, maxTests, meta] = await Promise.all([
      db.devices.toArray(), db.sessions.toArray(), db.entries.toArray(), db.maxTests.toArray(), db.meta.get('main'),
    ]);
    const classes = db.beta ? await db.classes.toArray() : [];
    return { devices, sessions, entries, maxTests, meta: meta?.value ?? {}, classes };
  }, []);
}
