export const ACTIONS: string[];
export function wrongOwnerLines(rows: { horses: any[]; ownerPeriods: any[]; activities: any[] }, before: string): any[];
export function run(name: string, before: string, apply?: boolean, connect?: (...args: any[]) => Promise<any>, env?: Record<string, string | undefined>): Promise<number>;
