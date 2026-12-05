const BEST = "zing.best";
const MUTE = "zing.muted";

export function parseBest(raw: string | null): number {
  if (raw === null) return 0;
  const value = Number(raw);
  if (!Number.isFinite(value) || value <= 0) return 0;
  return Math.min(9999, Math.floor(value));
}

export function loadBest(): number {
  try {
    return parseBest(localStorage.getItem(BEST));
  } catch {
    return 0;
  }
}

export function saveBest(score: number): void {
  try {
    localStorage.setItem(BEST, String(Math.min(9999, Math.floor(score))));
  } catch {
    /* Private browsing can block storage. The run still plays. */
  }
}

export function loadMuted(): boolean {
  try {
    return localStorage.getItem(MUTE) === "1";
  } catch {
    return false;
  }
}

export function saveMuted(muted: boolean): void {
  try {
    localStorage.setItem(MUTE, muted ? "1" : "0");
  } catch {
    /* Ignore. */
  }
}
