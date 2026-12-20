import { useSyncExternalStore } from 'react';
import type { ThemeDef } from './unlocks';
import { applyTheme } from './theme';

/*
 * Skins (Beta): Theme für die ganze App über data-skin auf <html>.
 * Anprobieren = kurzer Override ohne Speichern (10 s, oder bis „Beenden").
 */

export function applySkin(def: ThemeDef): void {
  const root = document.documentElement;
  if (def.id === 'sand') root.removeAttribute('data-skin');
  else root.setAttribute('data-skin', def.id);
  if (def.status) root.setAttribute('data-skin-status', def.status);
  else root.removeAttribute('data-skin-status');
  applyTheme(); // setzt die Statusleiste passend (siehe theme.ts)
}

export interface TryOn { def: ThemeDef; until: number }
let current: TryOn | null = null;
let timer: number | undefined;
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());

export const TRY_MS = 10_000;

export function startTryOn(def: ThemeDef, ms = TRY_MS): void {
  window.clearTimeout(timer);
  current = { def, until: Date.now() + ms };
  timer = window.setTimeout(stopTryOn, ms);
  emit();
}

export function stopTryOn(): void {
  window.clearTimeout(timer);
  if (!current) return;
  current = null;
  emit();
}

export function useTryOn(): TryOn | null {
  return useSyncExternalStore(
    (f) => { subs.add(f); return () => subs.delete(f); },
    () => current,
  );
}
