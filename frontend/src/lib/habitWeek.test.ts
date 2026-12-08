import { describe, expect, it } from "vitest";
import {
  dayProgress,
  cycleMarks,
  dailyFrequencyLabel,
  dailyTargetOf,
  dayStateOf,
  doneOn,
  frequencyLabel,
  habitFrequencyLabel,
  marksOn,
  habitCelebration,
  streakNoun,
  streakPhrase,
  weekMarks,
  weekStartOf,
  weekStatus,
  weeklyStreakOf,
  weeklyTargetOf,
} from "./habitWeek";
import type { Habit } from "./types";
import { addDays } from "./util";

describe("frequência e semana", () => {
  it("aceita só metas inteiras de 1 a 6; o resto é diário", () => {
    expect(weeklyTargetOf({})).toBeNull();
    expect(weeklyTargetOf({ weeklyTarget: 3 })).toBe(3);
    expect(weeklyTargetOf({ weeklyTarget: 1 })).toBe(1);
    expect(weeklyTargetOf({ weeklyTarget: 6 })).toBe(6);
    for (const bad of [0, 7, 2.5, -1, NaN, "3", null]) expect(weeklyTargetOf({ weeklyTarget: bad as never })).toBeNull();
  });

  it("escreve a frequência por extenso", () => {
    expect(frequencyLabel(null)).toBe("Todos os dias");
    expect(frequencyLabel(1)).toBe("1 dia por semana");
    expect(frequencyLabel(3)).toBe("3 dias por semana");
  });

  it("a semana começa na segunda e termina no domingo", () => {
    expect(weekStartOf("2026-12-03")).toBe("2026-11-30"); // quinta
    expect(weekStartOf("2026-11-30")).toBe("2026-11-30"); // segunda
    expect(weekStartOf("2026-12-06")).toBe("2026-11-30"); // domingo
    expect(weekStartOf("2026-12-07")).toBe("2026-12-07");
  });

  it("conta as marcas da semana, sem misturar com a semana vizinha", () => {
    const log = { "2026-11-29": ["c"], "2026-11-30": ["c"], "2026-12-02": ["c", "x"], "2026-12-04": ["c"], "2026-12-07": ["c"] };
    expect(weekMarks(log, "c", "2026-12-01")).toBe(3);
    expect(weekMarks(log, "c", "2026-12-01", "2026-12-02")).toBe(2);
    expect(weekMarks(log, "x", "2026-12-06")).toBe(1);
    expect(weekMarks(log, "c", "2026-11-29")).toBe(1);
  });
});

describe("sequência semanal e situação do dia", () => {
  const met = (monday: string) => ({ [monday]: ["c"], [addDays(monday, 2)]: ["c"], [addDays(monday, 4)]: ["c"] });
  const weekly = (weeklyTarget: number): Habit => ({ id: "c", name: "Correr", icon: "", weeklyTarget });
  const daily: Habit = { id: "l", name: "Ler", icon: "" };

  it("conta semanas seguidas; a semana atual incompleta não quebra a sequência", () => {
    const log = { ...met("2026-11-16"), ...met("2026-11-23"), "2026-12-01": ["c"] };
    expect(weeklyStreakOf(log, "c", 3, "2026-12-02")).toBe(2);
    expect(weeklyStreakOf({ ...log, "2026-11-30": ["c"], "2026-12-02": ["c"] }, "c", 3, "2026-12-02")).toBe(3);
    // marca depois de onDay não conta
    expect(weeklyStreakOf({ ...log, "2026-11-30": ["c"], "2026-12-03": ["c"] }, "c", 3, "2026-12-02")).toBe(2);
  });

  it("zera quando a semana passada não bateu a meta", () => {
    const log = { "2026-11-23": ["c"], "2026-11-25": ["c"], "2026-12-01": ["c"] };
    expect(weeklyStreakOf(log, "c", 3, "2026-12-02")).toBe(0);
    expect(weeklyStreakOf({ ...log, "2026-11-30": ["c"], "2026-12-02": ["c"] }, "c", 3, "2026-12-02")).toBe(1);
  });

  it("situação do dia: feito, meta da semana feita ou pendente", () => {
    const log = { "2026-11-29": ["c"], "2026-11-30": ["c"], "2026-12-01": ["c"] };
    expect(dayStateOf(weekly(2), log, "2026-12-01")).toBe("done");
    expect(dayStateOf(weekly(2), log, "2026-12-02")).toBe("weekDone");
    expect(dayStateOf(weekly(3), log, "2026-12-02")).toBe("pending");
    expect(dayStateOf(weekly(1), { "2026-11-29": ["c"] }, "2026-11-30")).toBe("pending"); // domingo não vale para a semana seguinte
    expect(dayStateOf(daily, log, "2026-12-02")).toBe("pending");
    expect(dayProgress([daily, weekly(2)], log, "2026-12-02")).toEqual({ done: 1, total: 2 });
  });

  it("situação da semana no histórico", () => {
    const log = { "2026-11-10": ["c"], ...met("2026-11-16"), "2026-11-24": ["c"], "2026-12-01": ["c"] };
    const status = (monday: string) => weekStatus(log, "c", 3, monday, "2026-12-02", "2026-11-10");
    expect(status("2026-11-02")).toBeNull(); // antes da primeira marca
    expect(status("2026-11-09")).toBeNull(); // semana da primeira marca, sem meta: sem julgamento
    expect(status("2026-11-16")).toBe("met");
    expect(status("2026-11-23")).toBe("missed");
    expect(status("2026-11-30")).toBe("open");
    expect(status("2026-12-07")).toBeNull();
  });

  it("comemora o diário como antes e o semanal pela meta da semana", () => {
    expect(habitCelebration(daily, { "2026-12-01": ["l"], "2026-12-02": ["l"] }, "2026-12-02")).toEqual({
      title: "Ler: feito hoje!", text: "2 dias seguidos. Continue assim!", pose: "comemora",
    });
    expect(habitCelebration(weekly(3), { "2026-11-30": ["c"], "2026-12-01": ["c"] }, "2026-12-01")).toEqual({
      title: "Correr: feito hoje!", text: "2 de 3 nesta semana.", pose: "checklist",
    });
    const week = { "2026-11-30": ["c"], "2026-12-01": ["c"], "2026-12-02": ["c"] };
    expect(habitCelebration(weekly(3), week, "2026-12-02")).toEqual({
      title: "Correr: meta da semana cumprida!", text: "Primeira semana da sequência.", pose: "checklist",
    });
    expect(habitCelebration(weekly(3), { ...met("2026-11-23"), ...week }, "2026-12-02")).toEqual({
      title: "Correr: meta da semana cumprida!", text: "2 semanas seguidas. Continue assim!", pose: "comemora",
    });
    expect(habitCelebration(weekly(2), week, "2026-12-02")).toEqual({
      title: "Correr: feito hoje!", text: "A meta da semana já estava cumprida.", pose: "comemora",
    });
  });

  it("frases da sequência no singular e no plural", () => {
    expect([streakPhrase(1, false), streakPhrase(2, false), streakPhrase(1, true), streakPhrase(4, true)]).toEqual([
      "dia seguido", "dias seguidos", "semana seguida", "semanas seguidas",
    ]);
    expect([streakNoun(1, true), streakNoun(3, true), streakNoun(3, false)]).toEqual(["semana", "semanas", "dias"]);
  });
});

describe("várias vezes por dia", () => {
  const log = (o: Record<string, string[]>) => o;
  it("aceita só metas diárias inteiras de 2 a 10; o resto é 1", () => {
    expect(dailyTargetOf({})).toBe(1);
    expect(dailyTargetOf({ dailyTarget: 3 })).toBe(3);
    expect(dailyTargetOf({ dailyTarget: 10 })).toBe(10);
    for (const bad of [0, 1, 11, 2.5, NaN, "3", null]) expect(dailyTargetOf({ dailyTarget: bad as never })).toBe(1);
  });
  it("conta as marcas repetidas do dia", () => {
    const l = log({ "2026-12-08": ["e", "e", "l"] });
    expect(marksOn(l, "e", "2026-12-08")).toBe(2);
    expect(marksOn(l, "x", "2026-12-08")).toBe(0);
    expect(doneOn(l, "e", "2026-12-08", 3)).toBe(false);
    expect(doneOn(l, "e", "2026-12-08", 2)).toBe(true);
  });
  it("cada toque soma 1 e, depois da meta, zera", () => {
    expect(cycleMarks([], "e", 3)).toEqual(["e"]);
    expect(cycleMarks(["l", "e", "e"], "e", 3)).toEqual(["l", "e", "e", "e"]);
    expect(cycleMarks(["e", "l", "e", "e"], "e", 3)).toEqual(["l"]);
    expect(cycleMarks(["e", "e", "e"], "e", 2)).toEqual([]); // meta baixada: zera, não soma
    expect(cycleMarks(["e"], "e", 1)).toEqual([]);
  });
  it("a semana só conta dias completos", () => {
    const l = log({ "2026-11-30": ["e", "e"], "2026-12-02": ["e"], "2026-12-04": ["e", "e"] });
    expect(weekMarks(l, "e", "2026-12-02", undefined, 2)).toBe(2);
    expect(weekMarks(l, "e", "2026-12-02")).toBe(3); // meta 1: como hoje
  });
  it("rótulos de frequência", () => {
    expect(frequencyLabel(1)).toBe("1 dia por semana");
    expect(frequencyLabel(3)).toBe("3 dias por semana");
    expect(dailyFrequencyLabel(1)).toBe("1 vez por dia");
    expect(dailyFrequencyLabel(3)).toBe("3 vezes por dia");
    expect(habitFrequencyLabel({ id: "e", name: "E", icon: "x", dailyTarget: 2, weeklyTarget: 3 })).toBe("2 vezes por dia, 3 dias por semana");
    expect(habitFrequencyLabel({ id: "e", name: "E", icon: "x", dailyTarget: 3 })).toBe("3 vezes por dia");
    expect(habitFrequencyLabel({ id: "e", name: "E", icon: "x", weeklyTarget: 3 })).toBe("3 dias por semana");
    expect(habitFrequencyLabel({ id: "e", name: "E", icon: "x" })).toBe("Todos os dias");
  });
  it("comemora a marca parcial sem dizer feito e a completa como hoje", () => {
    const h = { id: "e", name: "Escovar os dentes", icon: "x", dailyTarget: 3 };
    expect(habitCelebration(h, log({ "2026-12-08": ["e", "e"] }), "2026-12-08")).toMatchObject({ title: "Escovar os dentes: 2 de 3 hoje", text: "Falta 1 vez.", pose: "checklist" });
    expect(habitCelebration(h, log({ "2026-12-08": ["e"] }), "2026-12-08").text).toBe("Faltam 2 vezes.");
    expect(habitCelebration(h, log({ "2026-12-08": ["e", "e", "e"] }), "2026-12-08").title).toBe("Escovar os dentes: feito hoje!");
  });
  it("dia parcial não é done no Início", () => {
    const h = { id: "e", name: "E", icon: "x", dailyTarget: 3 };
    expect(dayStateOf(h, log({ "2026-12-08": ["e", "e"] }), "2026-12-08")).toBe("pending");
    expect(dayStateOf(h, log({ "2026-12-08": ["e", "e", "e"] }), "2026-12-08")).toBe("done");
  });
});
