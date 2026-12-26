export const RECONNECT_LIMIT: number;
export function consoleGuard(): { bad(text: string): boolean; reconnects(): number };
