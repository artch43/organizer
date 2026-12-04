import { weekOf } from "./events";
import type { Habit, Workspace } from "./types";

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
