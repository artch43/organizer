import { describe, expect, it } from "vitest";
import { frequencyLabel, weekMarks, weekStartOf, weeklyTargetOf } from "./habitWeek";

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
    expect(frequencyLabel(1)).toBe("1 vez por semana");
    expect(frequencyLabel(3)).toBe("3 vezes por semana");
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
