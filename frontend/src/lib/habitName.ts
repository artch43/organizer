import type { Habit } from "./types";

/** Names are the same when they match ignoring case, extra spaces and accents. */
export function habitNameKey(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

/** The other habit with the same name (never `exceptId`); undefined for an empty name. */
export function habitNamedLike(habits: readonly Habit[], name: string, exceptId?: string): Habit | undefined {
  const key = habitNameKey(name);
  if (!key) return undefined;
  return habits.find((h) => h.id !== exceptId && habitNameKey(h.name) === key);
}
