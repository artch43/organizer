import { describe, expect, it } from "vitest";
import { getHabitStatistics, groupHabitRows, withoutTodayOnlyRows, habitStatus, habitTrend, type HabitRowStatistics } from "./habitStatistics";
import type { Habit } from "./types";
import { addDays } from "./util";

function habit(id: string, created?: string): Habit {
  return { id, name: id, icon: "lucide:book:purple", created };
}

describe("estatísticas de hábitos", () => {
  it("inclui as duas datas do período personalizado e compara com o período imediatamente anterior", () => {
    const result = getHabitStatistics(
      [habit("ler", "2026-11-01")],
      { "2026-11-05": ["ler"], "2026-11-07": ["ler"], "2026-11-08": ["ler"], "2026-11-20": ["ler"] },
      "2026-11-20",
      { start: "2026-11-05", end: "2026-11-07" },
    );
    expect(result).toMatchObject({
      start: "2026-11-05",
      end: "2026-11-07",
      completed: 2,
      eligible: 3,
      previousRate: 0,
    });
    expect(result.days.map(({ date }) => date)).toEqual(["2026-11-05", "2026-11-06", "2026-11-07"]);
    expect(result.habits[0]).toMatchObject({ streak: 1, previousRate: 0 });
  });

  it("pondera a consistência pelo número de oportunidades de cada hábito", () => {
    const result = getHabitStatistics(
      [habit("ler", "2026-11-13"), habit("água", "2026-11-19")],
      {
        "2026-11-13": ["ler"],
        "2026-11-14": ["ler", "ler", "excluído"],
        "2026-11-19": ["água"],
        "2026-11-20": ["ler"],
        "2026-11-21": ["ler", "água"],
      },
      "2026-11-20",
      7,
    );

    expect(result).toMatchObject({ completed: 3, eligible: 9, rate: 3 / 9, previousRate: 1 });
    expect(result.habits).toMatchObject([
      { habit: { id: "ler" }, completed: 2, eligible: 7, rate: 2 / 7, previousRate: 1 },
      { habit: { id: "água" }, completed: 1, eligible: 2, rate: 1 / 2, previousRate: null },
    ]);
    expect(result.days.at(-1)).toEqual({ date: "2026-11-20", completed: 1, eligible: 2, rate: 1 / 2 });
  });

  it("usa registros retroativos e preserva o início desconhecido de hábitos antigos", () => {
    const result = getHabitStatistics(
      [habit("ler", "2026-11-18"), habit("antigo"), habit("sem-data"), habit("data-inválida", "2026-11-00")],
      {
        "2026-11-09-x": ["ler"],
        "2026-11-15": ["ler"],
        "2026-11-19": ["antigo"],
        "2026-11-20": ["ler"],
        "2026-11-21": ["sem-data"],
      },
      "2026-11-20",
      7,
    );

    expect(result.days[0]).toEqual({ date: "2026-11-14", completed: 0, eligible: 0, rate: null });
    expect(result.days[1]).toEqual({ date: "2026-11-15", completed: 1, eligible: 1, rate: 1 });
    expect(result.habits).toMatchObject([
      { completed: 2, eligible: 6, rate: 2 / 6, previousRate: null },
      { completed: 1, eligible: 2, rate: 1 / 2, previousRate: null },
      { completed: 0, eligible: 0, rate: null, previousRate: null },
      { completed: 0, eligible: 0, rate: null, previousRate: null },
    ]);
    expect(result.previousRate).toBeNull();
  });

  it("distingue zero conclusões de um período sem dias elegíveis", () => {
    const existing = getHabitStatistics([habit("ler", "2026-11-13")], {}, "2026-11-20", 7);
    const newHabit = getHabitStatistics([habit("ler", "2026-11-20")], {}, "2026-11-20", 7);
    const empty = getHabitStatistics([], { "2026-11-20": ["excluído"] }, "2026-11-20", 7);

    expect(existing).toMatchObject({ completed: 0, eligible: 7, rate: 0, previousRate: 0 });
    expect(newHabit).toMatchObject({ completed: 0, eligible: 1, rate: 0, previousRate: null });
    expect(empty).toMatchObject({ completed: 0, eligible: 0, rate: null, previousRate: null, habits: [] });
  });

  it("mantém a sequência de ontem durante o dia em andamento e atravessa o começo do período", () => {
    const result = getHabitStatistics(
      [habit("ler", "2026-11-12"), habit("água", "2026-11-12")],
      {
        "2026-11-12": ["ler"],
        "2026-11-13": ["ler"],
        "2026-11-14": ["ler"],
        "2026-11-15": ["ler"],
        "2026-11-16": ["ler"],
        "2026-11-17": ["ler"],
        "2026-11-18": ["ler", "água"],
        "2026-11-19": ["ler"],
      },
      "2026-11-20",
      7,
    );

    expect(result.habits).toMatchObject([
      { completed: 6, streak: 8, previousRate: 1 },
      { completed: 1, streak: 0, previousRate: 0 },
    ]);
  });

  it.each([
    [7, "2024-02-24"],
    [30, "2024-02-01"],
    [90, "2023-12-03"],
  ] as const)("inclui exatamente %i dias corridos terminando hoje", (period, start) => {
    const result = getHabitStatistics([], {}, "2024-03-01", period);

    expect(result.start).toBe(start);
    expect(result.end).toBe("2024-03-01");
    expect(result.days).toHaveLength(period);
    expect(result.days.at(-2)?.date).toBe("2024-02-29");
  });
});

describe("hábitos semanais", () => {
  const weekly = (id: string, weeklyTarget: number, created?: string) => ({ ...habit(id, created), weeklyTarget });

  it("conta vezes feitas sobre previstas por semana, sem passar da meta", () => {
    const r = getHabitStatistics(
      [weekly("c", 3, "2026-11-01")],
      { "2026-11-17": ["c"], "2026-11-19": ["c"], "2026-11-20": ["c"], "2026-11-21": ["c"], "2026-11-24": ["c"] },
      "2026-11-29",
      { start: "2026-11-16", end: "2026-11-29" },
    );
    expect(r.habits[0]).toMatchObject({ completed: 4, eligible: 6, previousRate: 0 });
    expect(r).toMatchObject({ completed: 4, eligible: 6 });
  });

  it("a semana em andamento só cobra o que já não dá mais para fazer", () => {
    const log = { "2026-12-01": ["c"] };
    const quinta = getHabitStatistics([weekly("c", 3, "2026-11-01")], log, "2026-12-03", 7);
    expect(quinta.habits[0]).toMatchObject({ completed: 1, eligible: 1, rate: 1 });
    const sabado = getHabitStatistics([weekly("c", 3, "2026-11-01")], log, "2026-12-05", 7);
    expect(sabado.habits[0]).toMatchObject({ completed: 1, eligible: 2, rate: 0.5 });
    const vazio = getHabitStatistics([weekly("c", 3, "2026-11-01")], {}, "2026-12-03", 7);
    expect(vazio.habits[0].rate).toBeNull();
  });

  it("cada semana conta no período da sua quinta-feira, nunca em dois", () => {
    const r = getHabitStatistics(
      [weekly("c", 3, "2026-11-01")],
      { "2026-11-10": ["c"], "2026-11-16": ["c"], "2026-11-17": ["c"], "2026-11-18": ["c"] },
      "2026-11-25",
      7, // 19 a 25/11; anterior: 12 a 18/11
    );
    expect(r.habits[0]).toMatchObject({ completed: 3, eligible: 3 });
    expect(r.habits[0].previousRate).toBeCloseTo(1 / 3);
  });

  it("a semana de criação cobra só os dias que restavam nela", () => {
    const r = getHabitStatistics([weekly("c", 3, "2026-11-28")], { "2026-11-28": ["c"], "2026-11-29": ["c"] }, "2026-11-29", 7);
    expect(r.habits[0]).toMatchObject({ completed: 2, eligible: 2, rate: 1, previousRate: null });
  });

  it("soma diários e semanais pelas vezes previstas; os dias só têm diários", () => {
    const log: Record<string, string[]> = { "2026-11-17": ["c"], "2026-11-19": ["c"], "2026-11-20": ["c"], "2026-11-21": ["c"], "2026-11-24": ["c"] };
    for (let i = 0; i < 14; i++) (log[addDays("2026-11-16", i)] ??= []).push("l");
    const r = getHabitStatistics([habit("l", "2026-11-01"), weekly("c", 3, "2026-11-01")], log, "2026-11-29", { start: "2026-11-16", end: "2026-11-29" });
    expect(r).toMatchObject({ completed: 18, eligible: 20, rate: 0.9 });
    expect(r.days[0]).toMatchObject({ date: "2026-11-16", completed: 1, eligible: 1 });
  });

  it("a sequência do semanal é em semanas", () => {
    const log = { "2026-11-16": ["c"], "2026-11-18": ["c"], "2026-11-23": ["c"], "2026-11-25": ["c"] };
    expect(getHabitStatistics([weekly("c", 2, "2026-11-01")], log, "2026-12-01", 7).habits[0].streak).toBe(2);
  });
});

describe("situação e tendência", () => {
  it("classifica pela porcentagem arredondada que aparece na tela", () => {
    expect(habitStatus(null)).toBe("noData");
    expect(habitStatus(0)).toBe("focus");
    expect(habitStatus(0.494)).toBe("focus");
    expect(habitStatus(0.495)).toBe("attention");
    expect(habitStatus(0.794)).toBe("attention");
    expect(habitStatus(0.795)).toBe("onTrack");
    expect(habitStatus(1)).toBe("onTrack");
  });

  it("compara as porcentagens arredondadas com o período anterior", () => {
    expect(habitTrend(0.8, 0.7)).toBe("up");
    expect(habitTrend(0.5, 0.65)).toBe("down");
    expect(habitTrend(0.704, 0.696)).toBe("same");
    expect(habitTrend(0.5, null)).toBeNull();
    expect(habitTrend(null, 0.5)).toBeNull();
  });

  it("agrupa na ordem foco, atenção, em dia e sem dados, omitindo grupos vazios", () => {
    const row = (id: string, rate: number | null) =>
      ({ habit: habit(id), rate, completed: 0, eligible: 0, previousRate: null, streak: 0 }) as HabitRowStatistics;
    const groups = groupHabitRows([row("a", 0.9), row("b", null), row("c", 0.3), row("d", 0.1), row("e", 0.85), row("f", 0.6)]);
    expect(groups.map(({ status, rows }) => [status, rows.map(({ habit }) => habit.id)])).toEqual([
      ["focus", ["d", "c"]],
      ["attention", ["f"]],
      ["onTrack", ["e", "a"]],
      ["noData", ["b"]],
    ]);
  });

  it("trata como sem dados o hábito cujo único dia elegível é hoje e ainda não foi marcado", () => {
    const row = (id: string, completed: number, eligible: number) =>
      ({ habit: habit(id), rate: completed / eligible, completed, eligible, previousRate: 0.5, streak: 0 }) as HabitRowStatistics;
    const rows = [row("novo", 0, 1), row("marcado", 1, 1), row("antigo", 0, 3)];
    expect(withoutTodayOnlyRows(rows, "2026-11-20", "2026-11-20").map(({ rate, previousRate }) => [rate, previousRate])).toEqual([
      [null, null],
      [1, 0.5],
      [0, 0.5],
    ]);
    expect(withoutTodayOnlyRows(rows, "2026-11-19", "2026-11-20")).toBe(rows);
  });

  it("não trata como sem dados o hábito semanal com a semana inteira perdida", () => {
    const weekly = { habit: { ...habit("semanal"), weeklyTarget: 1 }, eligible: 1, completed: 0, rate: 0, previousRate: 0.5, streak: 0 } as HabitRowStatistics;
    const daily = { habit: habit("diario"), eligible: 1, completed: 0, rate: 0, previousRate: 0.5, streak: 0 } as HabitRowStatistics;
    const result = withoutTodayOnlyRows([weekly, daily], "2026-11-20", "2026-11-20");
    expect(result[0]).toBe(weekly);
    expect(result[0].rate).toBe(0);
    expect(result[1].rate).toBeNull();
    const onlyWeekly = [weekly];
    expect(withoutTodayOnlyRows(onlyWeekly, "2026-11-20", "2026-11-20")).toEqual(onlyWeekly);
  });

  describe("várias vezes por dia", () => {
    const times = (id: string, dailyTarget: number, created: string, weeklyTarget?: number): Habit => ({ ...habit(id, created), dailyTarget, ...(weeklyTarget ? { weeklyTarget } : {}) });
    it("dá crédito parcial no dia: 2 de 3 = 67%", () => {
      const r = getHabitStatistics([times("e", 3, "2026-12-08")], { "2026-12-08": ["e", "e"] }, "2026-12-08", 7);
      expect(r.habits[0]).toMatchObject({ completed: 2, eligible: 3 });
      expect(r.days.at(-1)!.rate).toBeCloseTo(2 / 3);
    });
    it("semanal com vezes por dia soma os S melhores dias", () => {
      const l = { "2026-11-23": ["e", "e"], "2026-11-25": ["e"], "2026-11-27": ["e", "e"], "2026-11-28": ["e"] };
      const r = getHabitStatistics([times("e", 2, "2026-11-01", 3)], l, "2026-12-06", { start: "2026-11-23", end: "2026-11-29" });
      expect(r.habits[0]).toMatchObject({ completed: 5, eligible: 6 });
      const once = Object.fromEntries(["23", "24", "25", "26", "27", "28", "29"].map((d) => [`2026-11-${d}`, ["e"]]));
      expect(getHabitStatistics([times("e", 2, "2026-11-01", 3)], once, "2026-12-06", { start: "2026-11-23", end: "2026-11-29" }).habits[0]).toMatchObject({ completed: 3, eligible: 6 });
    });
    it("o resumo geral pesa cada dia como 1", () => {
      const l: Record<string, string[]> = {};
      for (let k = 0; k < 7; k++) l[addDays("2026-11-23", k)] = ["l", ...Array(5).fill("a")];
      const r = getHabitStatistics([habit("l", "2026-11-01"), times("a", 10, "2026-11-01")], l, "2026-11-29", { start: "2026-11-23", end: "2026-11-29" });
      expect(r.rate).toBeCloseTo(0.75);
      expect(r.habits.find((x) => x.habit.id === "a")).toMatchObject({ completed: 35, eligible: 70 });
    });
    it("hoje sem marca num hábito de 3 vezes por dia criado hoje fica sem dados", () => {
      const r = getHabitStatistics([times("e", 3, "2026-12-08")], {}, "2026-12-08", 7);
      expect(withoutTodayOnlyRows(r.habits, r.end, "2026-12-08")[0].rate).toBeNull();
    });
  });
});
