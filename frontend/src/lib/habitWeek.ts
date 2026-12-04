import { weekOf } from "./events";
import { streakOf } from "./model";
import type { Habit, Workspace } from "./types";
import { addDays, today } from "./util";

export const MAX_WEEKLY_TARGET = 6;

export type HabitLog = Workspace["habitLog"];

/** The weekly goal of a habit (an integer 1–6), or null when it is a daily habit. */
export function weeklyTargetOf(habit: Pick<Habit, "weeklyTarget">): number | null {
  const v = habit.weeklyTarget;
  return typeof v === "number" && Number.isInteger(v) && v >= 1 && v <= MAX_WEEKLY_TARGET ? v : null;
}

export function frequencyLabel(target: number | null): string {
  if (target === null) return "Todos os dias";
  return target === 1 ? "1 vez por semana" : `${target} vezes por semana`;
}

/** The Monday of the week that contains `day`. */
export function weekStartOf(day: string): string {
  return weekOf(day)[0];
}

/** Days marked in the Monday–Sunday week of `day`; only those up to `until` when given. */
export function weekMarks(log: HabitLog, hid: string, day: string, until?: string): number {
  return weekOf(day).filter((d) => (until === undefined || d <= until) && log[d]?.includes(hid)).length;
}

/** Consecutive weeks that reached `target`. The week of `onDay` (days up to it) counts when met, and is skipped, not broken, when not. */
export function weeklyStreakOf(log: HabitLog, hid: string, target: number, onDay = today()): number {
  let monday = weekStartOf(onDay);
  let n = weekMarks(log, hid, onDay, onDay) >= target ? 1 : 0;
  for (monday = addDays(monday, -7); weekMarks(log, hid, monday) >= target; monday = addDays(monday, -7)) n++;
  return n;
}

export function habitStreak(habit: Habit, log: HabitLog, onDay = today()): number {
  const target = weeklyTargetOf(habit);
  return target === null ? streakOf(log, habit.id, onDay) : weeklyStreakOf(log, habit.id, target, onDay);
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
  if (log[day]?.includes(habit.id)) return "done";
  const target = weeklyTargetOf(habit);
  if (target !== null && weekMarks(log, habit.id, day, addDays(day, -1)) >= target) return "weekDone";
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
): WeekStatus | null {
  if (monday > onDay) return null;
  if (weekMarks(log, hid, monday, onDay) >= target) return "met";
  if (weekStartOf(onDay) === monday) return "open";
  return first !== null && monday > weekStartOf(first) ? "missed" : null;
}

/** Toast content for marking `habit` on `day`; `log` must already include the mark. */
export function habitCelebration(
  habit: Habit,
  log: HabitLog,
  day: string,
): { title: string; text: string; pose: "comemora" | "checklist" } {
  const target = weeklyTargetOf(habit);
  if (target === null) {
    const n = streakOf(log, habit.id, day);
    return {
      title: `${habit.name}: feito hoje!`,
      text: n > 1 ? `${n} dias seguidos. Continue assim!` : "Primeiro dia da sequência.",
      pose: n > 1 ? "comemora" : "checklist",
    };
  }
  const n = weekMarks(log, habit.id, day, day);
  if (n < target) return { title: `${habit.name}: feito hoje!`, text: `${n} de ${target} nesta semana.`, pose: "checklist" };
  if (n > target) {
    return { title: `${habit.name}: feito hoje!`, text: "A meta da semana já estava cumprida.", pose: "comemora" };
  }
  const streak = weeklyStreakOf(log, habit.id, target, day);
  return {
    title: `${habit.name}: meta da semana cumprida!`,
    text: streak > 1 ? `${streak} semanas seguidas. Continue assim!` : "Primeira semana da sequência.",
    pose: streak > 1 ? "comemora" : "checklist",
  };
}
