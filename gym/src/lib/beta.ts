/**
 * Testversion (/gym-beta/, eigene Datenbank). Neue Ideen können hinter `BETA` stehen,
 * bis sie in die echte App übernommen werden. Gerade ist nichts dahinter.
 */
export const BETA: boolean = (import.meta.env?.VITE_BETA as string | undefined) === '1';
