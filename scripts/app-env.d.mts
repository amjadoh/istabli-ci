export const APP_ENVS: Record<"live" | "qa", { project: string; appId: string }>;
export function appEnv(name?: string): { name: string; project: string; appId: string };
export function updateManifestUrl(name: string, value?: string): string;
export const RELEASE_CERT_SHA256: string;
export function assetLinks(name: string, sha256?: string): { relation: string[]; target: { namespace: string; package_name: string; sha256_cert_fingerprints: string[] } }[];
