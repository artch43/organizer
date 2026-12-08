import { weekOf } from "./events";
import { marksOn, streakOf } from "./model";
import type { Habit, Workspace } from "./types";
import { addDays, today } from "./util";

export { marksOn } from "./model";

export const MAX_WEEKLY_TARGET = 6;
export const MAX_DAILY_TARGET = 10;

export type HabitLog = Workspace["habitLog"];

/** The weekly goal of a habit (an integer 1–6), or null when it is a daily habit. */
export function weeklyTargetOf(habit: Pick<Habit, "weeklyTarget">): number | null {
  const v = habit.weeklyTarget;
  return typeof v === "number" && Number.isInteger(v) && v >= 1 && v <= MAX_WEEKLY_TARGET ? v : null;
}

/** The daily goal of a habit (an integer 2–10); 1 when absent or invalid. */
export function dailyTargetOf(habit: Pick<Habit, "dailyTarget">): number {
  const v = habit.dailyTarget;
  return typeof v === "number" && Number.isInteger(v) && v >= 2 && v <= MAX_DAILY_TARGET ? v : 1;
}

/** A day is done once it has `dailyTarget` marks. */
export function doneOn(log: HabitLog, hid: string, day: string, dailyTarget = 1): boolean {
  return marksOn(log, hid, day) >= dailyTarget;
}

/** One tap on the day's marks: adds one below the goal, otherwise clears them all. */
export function cycleMarks(ids: readonly string[], hid: string, dailyTarget: number): string[] {
  const n = ids.filter((id) => id === hid).length;
  return n < dailyTarget ? [...ids, hid] : ids.filter((id) => id !== hid);
}

export function frequencyLabel(target: number | null): string {
  if (target === null) return "Todos os dias";
  return target === 1 ? "1 dia por semana" : `${target} dias por semana`;
}

export function dailyFrequencyLabel(n: number): string {
  return n === 1 ? "1 vez por dia" : `${n} vezes por dia`;
}

export function habitFrequencyLabel(habit: Habit): string {
  const weekly = weeklyTargetOf(habit);
  const daily = dailyTargetOf(habit);
  if (daily === 1) return frequencyLabel(weekly);
  return weekly === null ? dailyFrequencyLabel(daily) : `${dailyFrequencyLabel(daily)}, ${frequencyLabel(weekly)}`;
}

/** The Monday of the week that contains `day`. */
export function weekStartOf(day: string): string {
  return weekOf(day)[0];
}

/** Complete days in the Monday–Sunday week of `day`; only those up to `until` when given. */
export function weekMarks(log: HabitLog, hid: string, day: string, until?: string, dailyTarget = 1): number {
  return weekOf(day).filter((d) => (until === undefined || d <= until) && doneOn(log, hid, d, dailyTarget)).length;
}

/** Consecutive weeks that reached `target`. The week of `onDay` (days up to it) counts when met, and is skipped, not broken, when not. */
export function weeklyStreakOf(log: HabitLog, hid: string, target: number, onDay = today(), dailyTarget = 1): number {
  let monday = weekStartOf(onDay);
  let n = weekMarks(log, hid, onDay, onDay, dailyTarget) >= target ? 1 : 0;
  for (monday = addDays(monday, -7); weekMarks(log, hid, monday, undefined, dailyTarget) >= target; monday = addDays(monday, -7)) n++;
  return n;
}

export function habitStreak(habit: Habit, log: HabitLog, onDay = today()): number {
  const target = weeklyTargetOf(habit);
  const daily = dailyTargetOf(habit);
  return target === null ? streakOf(log, habit.id, onDay, daily) : weeklyStreakOf(log, habit.id, target, onDay, daily);
}

export function streakPhrase(n: number, weekly: boolean): string {
  if (weekly) return n === 1 ? "semana seguida" : "semanas seguidas";
  return n === 1 ? "dia seguido" : "dias seguidos";
}

export function streakNoun(n: number, weekly: boolean): string {
  if (weekly) return n === 1 ? "semana" : "semanas";
  return n === 1 ? "dia" : "dias";
}

export type HabitDayState = "done" | "weekDone" | "pending";

/** "done" when marked on `day`; "weekDone" when a weekly goal was already met by earlier days of that week. */
export function dayStateOf(habit: Habit, log: HabitLog, day: string): HabitDayState {
  const daily = dailyTargetOf(habit);
  if (doneOn(log, habit.id, day, daily)) return "done";
  const target = weeklyTargetOf(habit);
  if (target !== null && weekMarks(log, habit.id, day, addDays(day, -1), daily) >= target) return "weekDone";
  return "pending";
}

export function dayProgress(habits: readonly Habit[], log: HabitLog, day: string): { done: number; total: number } {
  return { done: habits.filter((h) => dayStateOf(h, log, day) !== "pending").length, total: habits.length };
}

export type WeekStatus = "met" | "missed" | "open";

/** Verdict on the week starting `monday`; null for future weeks and weeks before tracking really began. */
export function weekStatus(
  log: HabitLog,
  hid: string,
  target: number,
  monday: string,
  onDay: string,
  first: string | null,
  dailyTarget = 1,
): WeekStatus | null {
  if (monday > onDay) return null;
  if (weekMarks(log, hid, monday, onDay, dailyTarget) >= target) return "met";
  if (weekStartOf(onDay) === monday) return "open";
  return first !== null && monday > weekStartOf(first) ? "missed" : null;
}

/** Toast content for marking `habit` on `day`; `log` must already include the mark. */
export function habitCelebration(
  habit: Habit,
  log: HabitLog,
  day: string,
): { title: string; text: string; pose: "comemora" | "checklist" } {
  const daily = dailyTargetOf(habit);
  const marks = marksOn(log, habit.id, day);
  if (daily > 1 && marks < daily) {
    const missing = daily - marks;
    return {
      title: `${habit.name}: ${marks} de ${daily} hoje`,
      text: missing === 1 ? "Falta 1 vez." : `Faltam ${missing} vezes.`,
      pose: "checklist",
    };
  }
  const target = weeklyTargetOf(habit);
  if (target === null) {
    const n = streakOf(log, habit.id, day, daily);
    return {
      title: `${habit.name}: feito hoje!`,
      text: n > 1 ? `${n} dias seguidos. Continue assim!` : "Primeiro dia da sequência.",
      pose: n > 1 ? "comemora" : "checklist",
    };
  }
  const n = weekMarks(log, habit.id, day, day, daily);
  if (n < target) return { title: `${habit.name}: feito hoje!`, text: `${n} de ${target} nesta semana.`, pose: "checklist" };
  if (n > target) {
    return { title: `${habit.name}: feito hoje!`, text: "A meta da semana já estava cumprida.", pose: "comemora" };
  }
  const streak = weeklyStreakOf(log, habit.id, target, day, daily);
  return {
    title: `${habit.name}: meta da semana cumprida!`,
    text: streak > 1 ? `${streak} semanas seguidas. Continue assim!` : "Primeira semana da sequência.",
    pose: streak > 1 ? "comemora" : "checklist",
  };
}
