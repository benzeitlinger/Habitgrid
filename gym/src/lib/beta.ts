/** Testversion (/gym-beta/): neue Funktionen nur hier, damit /gym/ und /gym2/ unverändert bleiben. */
export const BETA: boolean = (import.meta.env?.VITE_BETA as string | undefined) === '1';
