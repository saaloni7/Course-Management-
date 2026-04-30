export interface JwtPayload {
  sub: string;
  type?: string;
  role?: string;
  iat?: number;
  exp?: number;
  jti?: string;
}

export function decodeJwt(token: string): JwtPayload | null {
  try {
    const part = token.split(".")[1];
    if (!part) return null;
    const padded = part.replace(/-/g, "+").replace(/_/g, "/");
    const json = atob(padded.padEnd(padded.length + ((4 - (padded.length % 4)) % 4), "="));
    return JSON.parse(json) as JwtPayload;
  } catch {
    return null;
  }
}

export function isExpired(payload: JwtPayload | null, skewSec = 5): boolean {
  if (!payload?.exp) return true;
  return Date.now() / 1000 >= payload.exp - skewSec;
}
