import type { Data } from './logic';
import { historyOf } from './logic';
import { streak, trainingDays } from './stats';
import { SEED_PROFILE } from './seed';
import { BETA } from './beta';
import { plantState } from './rewards';

/*
 * Home-Designs zum Freischalten (Beta). Alles wird aus den Daten berechnet:
 * Trainingstage, bester Streak, Bestgewicht an einem Gerät.
 */

export interface ThemeDef {
  id: string;
  name: string;
  /** Akzent für A, Akzent für B, Hintergrund des Startscreens (hell). */
  a: string;
  b: string;
  bg: string;
  /** Startscreen in dunklen Farben (Skins: immer dunkel). */
  dark?: boolean;
  /** Skins: Farbe der Statusleiste, wenn immer dunkel. */
  status?: string;
  cond:
    | { kind: 'free' }
    | { kind: 'days'; n: number }
    | { kind: 'streak'; n: number }
    | { kind: 'weight'; device: string; kg: number }
    | { kind: 'gain'; device: string; kg: number }
    | { kind: 'garden'; n: number };
}

const BASE: ThemeDef[] = [
  { id: 'sand', name: 'Sand', a: 'var(--sage)', b: 'var(--lav)', bg: '', cond: { kind: 'free' } },
  { id: 'herbst', name: 'Herbst', a: '#D9A88A', b: '#B9B98C', bg: '#F3ECE4', cond: { kind: 'days', n: 10 } },
  { id: 'salbei', name: 'Salbei', a: '#8FB386', b: '#C7D9BF', bg: '#EEF2EA', cond: { kind: 'days', n: 20 } },
  { id: 'lavendel', name: 'Lavendel', a: '#A79FD4', b: '#D6D1EC', bg: '#F0EEF6', cond: { kind: 'streak', n: 4 } },
];
const NIGHT: ThemeDef = { id: 'nacht', name: 'Nacht', a: '#6E6E78', b: '#9A9AA3', bg: '#1E1E20', dark: true, cond: { kind: 'days', n: 50 } };

const BEN: ThemeDef[] = [
  { id: 'schulter', name: 'Schulter', a: '#E0B97A', b: '#9DB4C8', bg: '#F2EEE6', cond: { kind: 'weight', device: 'Schulterpresse', kg: 30 } },
  { id: 'brust', name: 'Brust', a: '#C98F8F', b: '#E6D3B3', bg: '#F4EEEC', cond: { kind: 'weight', device: 'Brustpresse', kg: 55 } },
  { id: 'bein', name: 'Bein', a: '#7FA59A', b: '#E6D3B3', bg: '#ECF1EF', cond: { kind: 'weight', device: 'Beinpresse', kg: 180 } },
  { id: 'ruecken', name: 'Rücken', a: '#8C9DB5', b: '#C9C3A8', bg: '#EDEFF2', cond: { kind: 'weight', device: 'Latzug', kg: 75 } },
  { id: 'kern', name: 'Kern', a: '#B59A7A', b: '#A8C3A0', bg: '#F1EEE8', cond: { kind: 'weight', device: 'Rückenstrecker', kg: 65 } },
];

const PARTNER: ThemeDef[] = [
  { id: 'bein', name: 'Bein', a: '#7FA59A', b: '#E6D3B3', bg: '#ECF1EF', cond: { kind: 'gain', device: 'Beinpresse', kg: 5 } },
  { id: 'ruecken', name: 'Rücken', a: '#8C9DB5', b: '#C9C3A8', bg: '#EDEFF2', cond: { kind: 'gain', device: 'Latzug', kg: 5 } },
  { id: 'brust', name: 'Brust', a: '#C98F8F', b: '#E6D3B3', bg: '#F4EEEC', cond: { kind: 'gain', device: 'Brustpresse', kg: 5 } },
];

/*
 * Skins (Beta): Themes, die die ganze App verändern – Farben, Schrift, Ecken, Knöpfe, Pflanze.
 * Aussehen in styles.css unter [data-skin='…']. a/b/bg sind nur die Farben der Vorschau-Kacheln.
 */
const SKINS_BASE: ThemeDef[] = [
  { id: 'sand', name: 'Sand', a: '#A8C3A0', b: '#B9B3D9', bg: '#F2F1EE', cond: { kind: 'free' } },
  { id: 'papier', name: 'Papier', a: '#9DBA92', b: '#A9A3D0', bg: '#F5F1E6', cond: { kind: 'days', n: 10 } },
  { id: 'gummi', name: 'Gummi', a: '#9ED3A4', b: '#B8A8F0', bg: '#F4F0EA', cond: { kind: 'streak', n: 4 } },
  { id: 'garten', name: 'Garten', a: '#7FB077', b: '#E7A9B8', bg: '#EEF3EA', cond: { kind: 'garden', n: 3 } },
];
const SKINS_BEN: ThemeDef[] = [
  { id: 'terminal', name: 'Terminal', a: '#6CE07A', b: '#E0C86C', bg: '#0C110D', dark: true, status: '#0C110D', cond: { kind: 'weight', device: 'Schulterpresse', kg: 30 } },
  { id: 'neon', name: 'Neon', a: '#3DFFC2', b: '#B57BFF', bg: '#07070C', dark: true, status: '#07070C', cond: { kind: 'weight', device: 'Latzug', kg: 75 } },
  { id: 'eisen', name: 'Eisen', a: '#9FB1B8', b: '#C9A46A', bg: '#1A1B1E', dark: true, status: '#1A1B1E', cond: { kind: 'weight', device: 'Beinpresse', kg: 180 } },
];
const SKINS_PARTNER: ThemeDef[] = [
  { ...SKINS_BEN[0], cond: { kind: 'gain', device: 'Beinpresse', kg: 5 } },
  { ...SKINS_BEN[1], cond: { kind: 'gain', device: 'Latzug', kg: 5 } },
  { ...SKINS_BEN[2], cond: { kind: 'gain', device: 'Brustpresse', kg: 5 } },
];

export function themeDefs(profile: string = SEED_PROFILE, beta: boolean = BETA): ThemeDef[] {
  if (beta) return [...SKINS_BASE, ...(profile === 'partner' ? SKINS_PARTNER : SKINS_BEN)];
  return [...BASE, ...(profile === 'partner' ? PARTNER : BEN), NIGHT];
}

export interface ThemeState {
  def: ThemeDef;
  unlocked: boolean;
  value: number;
  goal: number;
  /** z. B. „Schulterpresse 29,3 / 30 kg" */
  label: string;
}

const kg = (n: number) => String(Math.round(n * 10) / 10).replace('.', ',');

function weightsOf(data: Data, name: string): number[] {
  const d = data.devices.find((x) => x.name === name);
  return d ? historyOf(data, d.id).map((h) => h.weight) : [];
}

export function themeStates(data: Data, today: string, profile?: string, beta: boolean = BETA): ThemeState[] {
  const days = trainingDays(data);
  const best = streak(data, today).best;
  const trees = plantState(data).garden;
  return themeDefs(profile, beta).map((def) => {
    const c = def.cond;
    if (c.kind === 'free') return { def, unlocked: true, value: 1, goal: 1, label: 'frei' };
    if (c.kind === 'days') return { def, unlocked: days >= c.n, value: Math.min(days, c.n), goal: c.n, label: `${days} / ${c.n} Trainingstage` };
    if (c.kind === 'garden') return { def, unlocked: trees >= c.n, value: Math.min(trees, c.n), goal: c.n, label: `${trees} / ${c.n} Bäume im Garten` };
    if (c.kind === 'streak') return { def, unlocked: best >= c.n, value: Math.min(best, c.n), goal: c.n, label: `Streak ${best} / ${c.n} Wochen` };
    const ws = weightsOf(data, c.device);
    const top = ws.length ? Math.max(...ws) : 0;
    if (c.kind === 'weight') {
      return { def, unlocked: top >= c.kg, value: Math.min(top, c.kg), goal: c.kg, label: `${c.device} ${kg(top)} / ${kg(c.kg)} kg` };
    }
    // gain: +kg über dem ersten Gewicht
    const first = ws[0] ?? 0;
    const goal = first + c.kg;
    return {
      def, unlocked: ws.length > 0 && top >= goal, value: ws.length ? Math.min(top - first, c.kg) : 0, goal: c.kg,
      label: ws.length ? `${c.device} +${kg(top - first)} / +${kg(c.kg)} kg` : `${c.device} +${kg(c.kg)} kg`,
    };
  });
}

/** Aktives Design – fällt auf Sand zurück, falls das gewählte (noch) gesperrt ist. */
export function activeTheme(data: Data, today: string, chosen: string, profile?: string, beta: boolean = BETA): ThemeDef {
  const st = themeStates(data, today, profile, beta).find((t) => t.def.id === chosen);
  return st && st.unlocked ? st.def : themeDefs(profile, beta)[0];
}

/** Nächstes gesperrtes Theme mit dem meisten Fortschritt. */
export function nextUnlock(states: ThemeState[]): ThemeState | null {
  const locked = states.filter((t) => !t.unlocked);
  return locked.sort((a, b) => b.value / b.goal - a.value / a.goal)[0] ?? null;
}
