export const APP_ENVS: Record<"live" | "qa", { project: string; appId: string }>;
export function appEnv(name?: string): { name: string; project: string; appId: string };
export function updateManifestUrl(name: string, value?: string): string;
