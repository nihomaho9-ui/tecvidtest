// Daily / weekly recitation counts already live in localStorage (`tartil.day`, `tartil.week`).
// This module adds a streak, a daily ayah goal and a compact heatmap over the last 17 weeks.
// All of it stays on the device. The week map used to keep only 7 days; we now keep 120 so the
// heatmap has history, while the "this week" pills still sum the last 7 days.
export const WEEK_KEY = "tartil.week";
export const GOAL_KEY = "tartil.goal";
export const DEFAULT_GOAL = 5;
export const KEEP_DAYS = 120;
export const HEAT_WEEKS = 17;
export const GOALS = [3, 5, 10, 20] as const;

export type DayRow = { ayahs?: string[]; errors?: number };
export type WeekMap = Record<string, DayRow>;

export function todayStamp(n = new Date()): string {
  return `${n.getFullYear()}-${n.getMonth() + 1}-${n.getDate()}`;
}

/** Same date format as main.ts weekKey(): offset 0 is today, 1 is yesterday. */
export function dayKey(offset = 0, from = new Date()): string {
  const n = new Date(from);
  n.setDate(n.getDate() - offset);
  return todayStamp(n);
}

export function readWeek(raw?: string | null): WeekMap {
  try {
    const data = JSON.parse(raw ?? (typeof localStorage !== "undefined" ? localStorage.getItem(WEEK_KEY) : null) ?? "{}") as WeekMap;
    return data && typeof data === "object" ? data : {};
  } catch {
    return {};
  }
}

/** Keep the last KEEP_DAYS days, including today. */
export function trimWeek(week: WeekMap, from = new Date()): WeekMap {
  const keep: WeekMap = {};
  for (let i = 0; i < KEEP_DAYS; i += 1) {
    const k = dayKey(i, from);
    if (week[k]) keep[k] = week[k];
  }
  return keep;
}

export function writeWeek(week: WeekMap, from = new Date()): WeekMap {
  const keep = trimWeek(week, from);
  try { localStorage.setItem(WEEK_KEY, JSON.stringify(keep)); } catch { /* quota */ }
  return keep;
}

/** Consecutive days with at least one recited ayah. If today is still empty, count from yesterday. */
export function streak(week: WeekMap, from = new Date()): number {
  const start = (week[dayKey(0, from)]?.ayahs?.length ?? 0) > 0 ? 0 : 1;
  let n = 0;
  for (let i = start; i < KEEP_DAYS; i += 1) {
    if ((week[dayKey(i, from)]?.ayahs?.length ?? 0) > 0) n += 1;
    else break;
  }
  return n;
}

export function goalOf(raw?: string | null): number {
  try {
    const v = Number(raw ?? (typeof localStorage !== "undefined" ? localStorage.getItem(GOAL_KEY) : null));
    return GOALS.includes(v as (typeof GOALS)[number]) ? v : DEFAULT_GOAL;
  } catch {
    return DEFAULT_GOAL;
  }
}

export function setGoal(n: number): number {
  const v = GOALS.includes(n as (typeof GOALS)[number]) ? n : DEFAULT_GOAL;
  try { localStorage.setItem(GOAL_KEY, String(v)); } catch { /* quota */ }
  return v;
}

export type HeatCell = { d: string; n: number; level: 0 | 1 | 2 | 3 | 4 };

/** 17 weeks ending today, Monday-first columns (ISO-style), for a GitHub-style heatmap. */
export function heatCells(week: WeekMap, from = new Date(), weeks = HEAT_WEEKS): HeatCell[] {
  const today = new Date(from);
  today.setHours(0, 0, 0, 0);
  const dow = (today.getDay() + 6) % 7; // 0 = Monday
  const total = weeks * 7;
  const start = new Date(today);
  start.setDate(start.getDate() - (total - 1 - (6 - dow)));
  const out: HeatCell[] = [];
  for (let i = 0; i < total; i += 1) {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    const key = todayStamp(d);
    const n = week[key]?.ayahs?.length ?? 0;
    const level: HeatCell["level"] = n <= 0 ? 0 : n < 3 ? 1 : n < 5 ? 2 : n < 10 ? 3 : 4;
    out.push({ d: key, n, level });
  }
  return out;
}

export function weekTotals(week: WeekMap, from = new Date()): { ayahs: number; errors: number } {
  let ayahs = 0, errors = 0;
  for (let i = 0; i < 7; i += 1) {
    const row = week[dayKey(i, from)];
    ayahs += row?.ayahs?.length ?? 0;
    errors += row?.errors ?? 0;
  }
  return { ayahs, errors };
}
