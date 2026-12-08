import { dailyTargetOf, habitStreak, marksOn, weeklyTargetOf, weekStartOf, type HabitLog } from "./habitWeek";
import type { Habit, Workspace } from "./types";
import { addDays, diffDays } from "./util";

export type HabitPeriod = 7 | 30 | 90;
export type HabitDateRange = { start: string; end: string };

interface HabitCounts {
  completed: number;
  eligible: number;
}

interface HabitMetrics extends HabitCounts {
  rate: number | null;
}

export interface HabitDayStatistics extends HabitMetrics {
  date: string;
}

export interface HabitRowStatistics extends HabitMetrics {
  habit: Habit;
  previousRate: number | null;
  streak: number;
}

export interface HabitStatistics extends HabitMetrics {
  start: string;
  end: string;
  previousRate: number | null;
  days: HabitDayStatistics[];
  habits: HabitRowStatistics[];
}

function rate({ completed, eligible }: HabitCounts) {
  return eligible > 0 ? completed / eligible : null;
}

function isDateKey(date: string | undefined): date is string {
  return !!date && /^\d{4}-\d{2}-\d{2}$/.test(date) && addDays(date, 0) === date;
}

/** Times done over times expected, per Monday–Sunday week, for the weeks that belong to `range`. The best `target` days count, each up to `dailyTarget` times. */
function weeklyCounts(log: HabitLog, hid: string, target: number, dailyTarget: number, habitStart: string, range: HabitDateRange, today: string): HabitCounts {
  const counts = { completed: 0, eligible: 0 };
  for (let m = weekStartOf(addDays(range.start, -3)); m <= range.end && m <= today; m = addDays(m, 7)) {
    const s = addDays(m, 6);
    // A week belongs to the period holding its Thursday (ISO 8601), so it never counts in two periods; today stands in while Thursday is ahead.
    const key = addDays(m, 3) < today ? addDays(m, 3) : today;
    if (key < range.start || key > range.end || s < habitStart) continue;
    const weekTarget = Math.min(target, diffDays(s, m > habitStart ? m : habitStart) + 1);
    const values: number[] = [];
    for (let d = m; d <= s && d <= today; d = addDays(d, 1)) values.push(Math.min(marksOn(log, hid, d), dailyTarget));
    const done = values.sort((a, b) => b - a).slice(0, weekTarget).reduce((sum, v) => sum + v, 0);
    counts.completed += done;
    // A week still in progress only expects what can no longer be made up; what was done always counts.
    counts.eligible += (s > today ? Math.max(done / dailyTarget, weekTarget - diffDays(s, today)) : weekTarget) * dailyTarget;
  }
  return counts;
}

export function getHabitStatistics(
  habits: readonly Habit[],
  log: Workspace["habitLog"],
  today: string,
  period: HabitPeriod | HabitDateRange,
): HabitStatistics {
  const starts = new Map(habits.map((habit) => [habit.id, isDateKey(habit.created) ? habit.created : null]));

  // Earlier manual marks extend known history, including for legacy habits without a creation date.
  for (const [date, ids] of Object.entries(log)) {
    if (date > today || !isDateKey(date)) continue;
    for (const id of ids) {
      const start = starts.get(id);
      if (start === null || (start && date < start)) starts.set(id, date);
    }
  }

  const { start, end } = typeof period === "number" ? { start: addDays(today, 1 - period), end: today } : period;
  const length = diffDays(end, start) + 1;
  const previousRange = { start: addDays(start, -length), end: addDays(start, -1) };
  const days: HabitDayStatistics[] = [];
  const rows = habits.map((habit) => ({
    habit,
    target: weeklyTargetOf(habit),
    daily: dailyTargetOf(habit),
    current: { completed: 0, eligible: 0 },
    previous: { completed: 0, eligible: 0 },
  }));
  const dailyRows = rows.filter(({ target }) => target === null);

  for (let offset = -length; offset < length; offset++) {
    const date = addDays(start, offset);
    const inPeriod = offset >= 0;
    const day = { date, completed: 0, eligible: 0 };

    for (const row of dailyRows) {
      const started = starts.get(row.habit.id);
      if (!started || date < started) continue;
      const completed = Math.min(marksOn(log, row.habit.id, date), row.daily);
      day.eligible++;
      day.completed += completed / row.daily;
      const counts = inPeriod ? row.current : row.previous;
      counts.eligible += row.daily;
      counts.completed += completed;
    }

    if (inPeriod) days.push({ ...day, rate: rate(day) });
  }

  for (const row of rows) {
    const started = starts.get(row.habit.id);
    if (row.target === null || !started) continue;
    row.current = weeklyCounts(log, row.habit.id, row.target, row.daily, started, { start, end }, today);
    row.previous = weeklyCounts(log, row.habit.id, row.target, row.daily, started, previousRange, today);
  }

  const current = { completed: 0, eligible: 0 };
  const previous = { completed: 0, eligible: 0 };
  // The overall summary weighs every day as 1: times divided by the daily goal.
  for (const row of rows) {
    current.completed += row.current.completed / row.daily;
    current.eligible += row.current.eligible / row.daily;
    previous.completed += row.previous.completed / row.daily;
    previous.eligible += row.previous.eligible / row.daily;
  }

  return {
    start,
    end,
    ...current,
    rate: rate(current),
    previousRate: current.eligible > 0 ? rate(previous) : null,
    days,
    habits: rows.map(({ habit, current, previous }) => ({
      habit,
      ...current,
      rate: rate(current),
      previousRate: current.eligible > 0 ? rate(previous) : null,
      streak: habitStreak(habit, log, today),
    })),
  };
}

export type HabitStatus = "focus" | "attention" | "onTrack" | "noData";
export type HabitTrend = "up" | "down" | "same";

const HABIT_STATUS_ORDER: readonly HabitStatus[] = ["focus", "attention", "onTrack", "noData"];

// Compare the percentages as shown on screen, not the raw fractions.
function percent(rate: number) {
  return Math.round(rate * 100);
}

export function habitStatus(rate: number | null): HabitStatus {
  if (rate === null) return "noData";
  const value = percent(rate);
  return value < 50 ? "focus" : value < 80 ? "attention" : "onTrack";
}

export function habitTrend(rate: number | null, previousRate: number | null): HabitTrend | null {
  if (rate === null || previousRate === null) return null;
  const difference = percent(rate) - percent(previousRate);
  return difference > 0 ? "up" : difference < 0 ? "down" : "same";
}

export function groupHabitRows(rows: readonly HabitRowStatistics[]): { status: HabitStatus; rows: HabitRowStatistics[] }[] {
  return HABIT_STATUS_ORDER.map((status) => ({
    status,
    rows: rows.filter(({ rate }) => habitStatus(rate) === status).sort((a, b) => (a.rate ?? 0) - (b.rate ?? 0)),
  })).filter(({ rows }) => rows.length > 0);
}

// A daily habit whose only eligible day is today and is still unmarked has no real result yet.
// A weekly habit with one eligible week and no marks may be a fully missed past week, so it keeps its 0%.
export function withoutTodayOnlyRows(rows: HabitRowStatistics[], end: string, today: string): HabitRowStatistics[] {
  if (end !== today) return rows;
  return rows.map((row) => (weeklyTargetOf(row.habit) === null && row.eligible === dailyTargetOf(row.habit) && row.completed === 0 ? { ...row, rate: null, previousRate: null } : row));
}
