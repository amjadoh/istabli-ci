export const MAIN_DB: string, TEST_DB: string, REGION: string, RETENTION: string, GROUPS: string[];
export function commands(name: string, action: string, value?: string): string[][];
export function allowed(name: string, action: string, env?: Record<string, string | undefined>): boolean;
export function googleClient(project: string, urlPrefix: string, apiVersion: string): Promise<unknown>;
type Connect = (project: string, urlPrefix: string, apiVersion: string) => Promise<unknown>;
export function counts(name: string, database?: string, connect?: Connect): Promise<[string, number][]>;
export function usage(name: string, connect?: Connect, now?: number): Promise<{ read_count: number[]; write_count: number[] }>;
