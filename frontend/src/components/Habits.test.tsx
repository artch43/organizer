// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { toast } from "sonner";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { template } from "@/lib/template";
import { weekStartOf } from "@/lib/habitWeek";
import { DEFAULT_HABIT_ICON, addDays, today } from "@/lib/util";
import { setHabitDailyTarget, setHabitFrequency, toggleHabit, useStore } from "@/store";
import { pixelBurst } from "@/lib/pixelBurst";
import { Habits } from "./Habits";

vi.mock("@/lib/pixelBurst", async (orig) => ({ ...(await orig<typeof import("@/lib/pixelBurst")>()), pixelBurst: vi.fn() }));

it("só solta o burst quando o hábito de hoje atinge a meta do dia", () => {
  const T = today();
  vi.mocked(pixelBurst).mockClear();
  useStore.setState({
    ws: {
      ...useStore.getState().ws,
      habitLog: {},
      habits: [
        { id: "um", name: "Ler", icon: "x" },
        { id: "tres", name: "Escovar", icon: "x", dailyTarget: 3 },
      ],
    },
  });
  const calls = () => vi.mocked(pixelBurst).mock.calls.length;
  act(() => toggleHabit("um", T));
  expect(calls()).toBe(1);
  act(() => toggleHabit("um", T)); // unmark
  expect(calls()).toBe(1);
  act(() => toggleHabit("tres", T));
  act(() => toggleHabit("tres", T));
  expect(calls()).toBe(1);
  act(() => toggleHabit("tres", T));
  expect(calls()).toBe(2);
  act(() => toggleHabit("tres", T)); // back to 0
  expect(calls()).toBe(2);
  act(() => toggleHabit("um", addDays(T, -1))); // a past day
  expect(calls()).toBe(2);
});

it("toggleHabit percorre 1, 2, 3 e volta a 0 num hábito de 3 vezes por dia", () => {
  const T = today();
  useStore.setState({ ws: { ...useStore.getState().ws, habits: [{ id: "e", name: "Escovar", icon: "x", dailyTarget: 3 }] } });
  const marks = () => (useStore.getState().ws.habitLog[T] ?? []).filter((x) => x === "e").length;
  for (const n of [1, 2, 3, 0]) {
    act(() => toggleHabit("e", T));
    expect(marks()).toBe(n);
  }
  expect(useStore.getState().ws.habitLog[T]).toBeUndefined();
});

it("setHabitDailyTarget apaga o campo em 1 e grava outros valores", () => {
  useStore.setState({ ws: { ...useStore.getState().ws, habits: [{ id: "e", name: "Escovar", icon: "x", dailyTarget: 3 }] } });
  const habit = () => useStore.getState().ws.habits[0];
  act(() => setHabitDailyTarget("e", 1));
  expect(habit()).not.toHaveProperty("dailyTarget");
  act(() => setHabitDailyTarget("e", 4));
  expect(habit().dailyTarget).toBe(4);
});

let host: HTMLDivElement;
let root: Root;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.spyOn(window, "scrollTo").mockImplementation(() => {});
  // Radix Select needs these, which jsdom lacks.
  Element.prototype.hasPointerCapture ??= () => false;
  Element.prototype.releasePointerCapture ??= () => {};
  Element.prototype.scrollIntoView ??= () => {};
  const ws = template();
  ws.habits = [];
  ws.habitLog = {};
  useStore.setState({ ws });
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function clickButton(label: string) {
  const button = [...host.querySelectorAll("button")].find((candidate) => candidate.textContent?.trim() === label);
  expect(button, `Botão ${label}`).toBeDefined();
  act(() => button!.click());
  return button;
}

it("abre as estatísticas, altera o intervalo consultado e devolve o foco ao voltar aos hábitos", () => {
  const day = today();
  const ws = useStore.getState().ws;
  useStore.setState({
    ws: {
      ...ws,
      habits: [{ id: "reading", name: "Ler", icon: DEFAULT_HABIT_ICON, created: addDays(day, -40) }],
      habitLog: { [addDays(day, -10)]: ["reading"], [addDays(day, -1)]: ["reading"] },
    },
  });

  act(() => root.render(<Habits />));
  clickButton("Estatísticas");
  expect(host.querySelector("h1")?.textContent).toBe("Estatísticas de hábitos");
  expect(document.activeElement).toBe(host.querySelector("h1"));
  const summary = () => host.querySelector('[aria-labelledby="habit-summary"]')?.textContent;
  expect(summary()).toContain("7%");
  expect(summary()).toContain("nos últimos 30 dias");

  expect(clickButton("7 dias")?.getAttribute("aria-pressed")).toBe("true");
  expect(summary()).toContain("14%");
  expect(summary()).toContain("nos últimos 7 dias");
  expect(summary()).not.toContain("nos últimos 30 dias");

  clickButton("Voltar para hábitos");
  expect(host.querySelector("h1")?.textContent).toBe("Hábitos");
  expect(document.activeElement?.textContent).toBe("Estatísticas");
});

it("aplica um intervalo personalizado, incluindo a data final", () => {
  const day = today();
  const start = addDays(day, -8);
  const end = addDays(day, -6);
  const ws = useStore.getState().ws;
  useStore.setState({
    ws: {
      ...ws,
      habits: [{ id: "reading", name: "Ler", icon: DEFAULT_HABIT_ICON, created: start }],
      habitLog: { [end]: ["reading"], [day]: ["reading"] },
    },
  });

  act(() => root.render(<Habits />));
  clickButton("Estatísticas");
  clickButton("Escolher período");
  const picker = document.querySelector('[aria-label="Período personalizado"]');
  const fields = picker!.querySelectorAll<HTMLInputElement>('input[type="date"]');
  const setDate = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
  for (const [index, value] of [start, end].entries()) {
    act(() => {
      setDate.call(fields[index], value);
      fields[index].dispatchEvent(new Event("input", { bubbles: true }));
    });
  }
  act(() => picker!.querySelector("button")!.click());
  expect(host.textContent).toContain("33%");
  clickButton("7 dias");
  expect(host.textContent).toContain("29%");
});

it("resume o período no topo e compara com o período anterior", () => {
  const day = today();
  const ws = useStore.getState().ws;
  const habitLog: Record<string, string[]> = {};
  for (const offset of [0, 1, 2, 3, 4, 7, 8]) habitLog[addDays(day, -offset)] = ["reading"];
  useStore.setState({
    ws: {
      ...ws,
      habits: [{ id: "reading", name: "Ler", icon: DEFAULT_HABIT_ICON, created: addDays(day, -20) }],
      habitLog,
    },
  });

  act(() => root.render(<Habits />));
  clickButton("Estatísticas");
  clickButton("7 dias");
  const summary = host.querySelector('[aria-labelledby="habit-summary"]');
  expect(summary?.textContent).toContain("71%");
  expect(summary?.textContent).toContain("nos últimos 7 dias");
  expect(summary?.textContent).toContain("antes 29%");
  expect(summary?.textContent).toContain("subiu de 29% para 71%");
  const heading = host.querySelector("h2#habit-summary");
  expect(heading?.textContent).toContain("71%");
  expect(heading?.textContent).toContain("nos últimos 7 dias");
  expect(host.textContent).not.toContain("Total no período");
});

it("descreve o período personalizado sem falar em últimos dias", () => {
  const day = today();
  const start = addDays(day, -8);
  const end = addDays(day, -6);
  const ws = useStore.getState().ws;
  useStore.setState({
    ws: {
      ...ws,
      habits: [{ id: "reading", name: "Ler", icon: DEFAULT_HABIT_ICON, created: start }],
      habitLog: { [end]: ["reading"] },
    },
  });

  act(() => root.render(<Habits />));
  clickButton("Estatísticas");
  clickButton("Escolher período");
  const picker = document.querySelector('[aria-label="Período personalizado"]');
  const fields = picker!.querySelectorAll<HTMLInputElement>('input[type="date"]');
  const setDate = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
  for (const [index, value] of [start, end].entries()) {
    act(() => {
      setDate.call(fields[index], value);
      fields[index].dispatchEvent(new Event("input", { bubbles: true }));
    });
  }
  act(() => picker!.querySelector("button")!.click());
  const summary = host.querySelector('[aria-labelledby="habit-summary"]');
  expect(summary?.textContent).toContain("no período escolhido");
  expect(summary?.textContent).not.toContain("últimos");
  expect(summary?.textContent).toContain("sem comparação");
});

it("mostra o progresso de cada hábito e abre somente os detalhes do hábito escolhido", () => {
  const day = today();
  const yesterday = addDays(day, -1);
  const oldMark = addDays(day, -8);
  const ws = useStore.getState().ws;
  useStore.setState({
    ws: {
      ...ws,
      habits: [
        { id: "reading", name: "Ler", icon: DEFAULT_HABIT_ICON, created: addDays(day, -14) },
        { id: "walking", name: "Caminhar", icon: DEFAULT_HABIT_ICON, created: yesterday },
        { id: "sleep", name: "Dormir cedo", icon: DEFAULT_HABIT_ICON },
      ],
      habitLog: { [day]: ["reading"], [yesterday]: ["walking"], [oldMark]: ["reading"] },
    },
  });

  act(() => root.render(<Habits />));
  clickButton("Estatísticas");
  clickButton("7 dias");
  const report = host.querySelector('[aria-labelledby="habit-breakdown"]');
  const habitButton = (name: string) =>
    [...(report?.querySelectorAll<HTMLButtonElement>("button[aria-expanded]") ?? [])].find((button) =>
      button.textContent?.includes(name),
    );
  const reading = habitButton("Ler");
  const walking = habitButton("Caminhar");
  expect([...(report?.querySelectorAll("h3") ?? [])].map((h) => h.textContent)).toEqual([
    "Precisa de foco",
    "Atenção",
    "Sem dados no período",
  ]);
  expect(reading?.textContent).toContain("14%");
  expect(walking?.textContent).toContain("50%");
  expect(walking?.textContent).toContain("sem comparação");
  const bar = reading?.closest("li")?.querySelector('[data-slot="progress"]');
  expect(bar?.getAttribute("aria-valuenow")).toBe("14");
  expect(bar?.getAttribute("aria-hidden")).toBe("true");
  const noData = [...(report?.querySelectorAll("section") ?? [])].find((section) =>
    section.querySelector("h3")?.textContent?.includes("Sem dados no período"),
  );
  expect(noData?.textContent).toContain("Dormir cedo");
  expect(noData?.querySelector("li")?.textContent).not.toContain("Sem dados no período");
  expect(noData?.querySelector('[data-slot="progress"]')).toBeNull();
  expect(reading?.getAttribute("aria-expanded")).toBe("false");

  const details = (button: HTMLButtonElement | undefined) => document.getElementById(button?.getAttribute("aria-controls") ?? "");
  act(() => reading?.click());
  expect(details(reading)?.textContent).toContain("1 de 7 dias");
  expect([...details(reading)!.querySelectorAll("time")].map(({ dateTime }) => dateTime)).toEqual([day]);
  act(() => walking?.click());
  expect(details(reading)?.hidden).toBe(true);
  expect([...details(walking)!.querySelectorAll("time")].map(({ dateTime }) => dateTime)).toEqual([yesterday]);
});

it("não manda para o foco um hábito cujo único dia elegível é hoje e ainda não foi marcado", () => {
  const day = today();
  const ws = useStore.getState().ws;
  useStore.setState({
    ws: { ...ws, habits: [{ id: "new", name: "Meditar", icon: DEFAULT_HABIT_ICON, created: day }], habitLog: {} },
  });

  act(() => root.render(<Habits />));
  clickButton("Estatísticas");
  clickButton("7 dias");
  const report = host.querySelector('[aria-labelledby="habit-breakdown"]');
  expect([...(report?.querySelectorAll("h3") ?? [])].map((h) => h.textContent)).toEqual(["Sem dados no período"]);
  expect(report?.querySelector("li")?.textContent).toContain("Meditar");
});

it("descreve por extenso a tendência de cada hábito para leitores de tela", () => {
  const day = today();
  const ws = useStore.getState().ws;
  const habitLog: Record<string, string[]> = {};
  const mark = (offset: number, id: string) => (habitLog[addDays(day, -offset)] = [...(habitLog[addDays(day, -offset)] ?? []), id]);
  for (const offset of [0, 1]) mark(offset, "down");
  for (const offset of [7, 8, 9, 10, 11, 12]) mark(offset, "down");
  for (const offset of [0, 1, 7, 8]) mark(offset, "same");
  useStore.setState({
    ws: {
      ...ws,
      habits: [
        { id: "down", name: "Correr", icon: DEFAULT_HABIT_ICON, created: addDays(day, -20) },
        { id: "same", name: "Estudar", icon: DEFAULT_HABIT_ICON, created: addDays(day, -20) },
      ],
      habitLog,
    },
  });

  act(() => root.render(<Habits />));
  clickButton("Estatísticas");
  clickButton("7 dias");
  const text = (name: string) =>
    [...host.querySelectorAll<HTMLButtonElement>("button[aria-expanded]")].find((b) => b.textContent?.includes(name))?.textContent;
  expect(text("Correr")).toContain("caiu de 86% para 29%");
  expect(text("Estudar")).toContain("igual ao período anterior, 29%");
});

it("oferece a criação de um hábito quando as estatísticas estão vazias e preserva o rascunho ao consultar o painel", () => {
  act(() => root.render(<Habits />));
  clickButton("Estatísticas");
  expect(host.querySelector("h1")?.textContent).toBe("Estatísticas de hábitos");

  clickButton("Criar hábito");
  expect(host.querySelector("h1")?.textContent).toBe("Hábitos");
  const input = host.querySelector<HTMLInputElement>("form input");
  expect(input).toBe(document.activeElement);

  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, "Estudar");
    input!.dispatchEvent(new Event("input", { bubbles: true }));
  });
  clickButton("Estatísticas");
  clickButton("Voltar para hábitos");
  expect(host.querySelector<HTMLInputElement>("form input")?.value).toBe("Estudar");
});

function typeNewHabit(name: string) {
  clickButton("Novo hábito");
  const input = host.querySelector<HTMLInputElement>("form input")!;
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, name);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

it("cria um hábito semanal escolhendo a frequência", () => {
  act(() => root.render(<Habits />));
  typeNewHabit("Correr");
  expect(host.querySelector('label[for="new-habit-frequency"]')?.textContent).toBe("Frequência");
  const trigger = host.querySelector<HTMLButtonElement>("#new-habit-frequency")!;
  act(() => {
    trigger.focus();
    trigger.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
  });
  const option = [...document.querySelectorAll<HTMLElement>('[role="option"]')].find(
    (o) => o.textContent === "3 dias por semana",
  );
  expect(option, "opção 3 dias por semana").toBeDefined();
  act(() => option!.click());
  expect(trigger.textContent).toContain("3 dias por semana");
  clickButton("Criar hábito");
  expect(useStore.getState().ws.habits[0]).toMatchObject({ name: "Correr", weeklyTarget: 3 });
});

it("cria hábito diário sem o campo de meta", () => {
  act(() => root.render(<Habits />));
  typeNewHabit("Ler");
  expect(host.querySelector("#new-habit-frequency")?.textContent).toContain("Todos os dias");
  clickButton("Criar hábito");
  const [habit] = useStore.getState().ws.habits;
  expect(habit.name).toBe("Ler");
  expect("weeklyTarget" in habit).toBe(false);
});

it("mostra a meta da semana na linha e não marca dias como não feitos", () => {
  const T = today();
  const mon = weekStartOf(T);
  const prev = addDays(mon, -7);
  const ws = useStore.getState().ws;
  useStore.setState({
    ws: {
      ...ws,
      habits: [{ id: "run", name: "Correr", icon: DEFAULT_HABIT_ICON, weeklyTarget: 3, created: addDays(T, -30) }],
      habitLog: { [prev]: ["run"], [addDays(prev, 1)]: ["run"], [addDays(prev, 2)]: ["run"], [T]: ["run"] },
    },
  });

  act(() => root.render(<Habits />));
  const row = () => host.querySelector('[data-del="habit:run"]')!;
  const legend = () => host.querySelector('[aria-label="Legenda"]')!;
  expect(row().textContent).toContain("1 semana seguida");
  expect(row().textContent).toContain("1 de 3 nesta semana");
  const dots = [...row().querySelectorAll('[aria-label="Últimos dias"] button')].map((b) => b.getAttribute("aria-label"));
  expect(dots).toHaveLength(7);
  expect(dots.every((label) => !!label)).toBe(true);
  expect(dots.filter((label) => label!.endsWith(", não feito"))).toHaveLength(0);
  expect(legend().textContent).not.toContain("Não feito");

  act(() => setHabitFrequency("run", null));
  expect(row().textContent).toContain("1 dia seguido");
  expect(row().textContent).not.toContain("nesta semana");
  expect(legend().textContent).toContain("Não feito");
});

it("conta o semanal já cumprido como feito no cabeçalho", () => {
  const T = today();
  const mon = weekStartOf(T);
  const other = T === mon ? addDays(mon, 1) : mon;
  const ws = useStore.getState().ws;
  useStore.setState({
    ws: {
      ...ws,
      habits: [
        { id: "read", name: "Ler", icon: DEFAULT_HABIT_ICON, created: addDays(T, -30) },
        { id: "run", name: "Correr", icon: DEFAULT_HABIT_ICON, weeklyTarget: 1, created: addDays(T, -30) },
      ],
      habitLog: { [other]: ["run"] },
    },
  });

  act(() => root.render(<Habits />));
  expect(host.querySelector("h1 + p")?.textContent).toBe("Hoje: 1 de 2 feitos");
});

it("muda a frequência pelo menu do hábito", () => {
  const T = today();
  const ws = useStore.getState().ws;
  useStore.setState({
    ws: {
      ...ws,
      habits: [{ id: "run", name: "Correr", icon: DEFAULT_HABIT_ICON, weeklyTarget: 3, created: addDays(T, -30) }],
      habitLog: {},
    },
  });

  act(() => root.render(<Habits />));
  const menu = host.querySelector<HTMLButtonElement>('[aria-label="Opções de Correr"]')!;
  act(() => {
    menu.focus();
    menu.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
  });
  const sub = [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')].find((i) => i.textContent === "Frequência");
  expect(sub, "submenu Frequência").toBeDefined();
  act(() => {
    sub!.focus();
    sub!.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
  });
  const radios = [...document.querySelectorAll<HTMLElement>('[role="menuitemradio"]')];
  expect(radios.map((r) => r.textContent)).toEqual([
    "Todos os dias",
    "1 dia por semana",
    "2 dias por semana",
    "3 dias por semana",
    "4 dias por semana",
    "5 dias por semana",
    "6 dias por semana",
  ]);
  expect(radios.find((r) => r.getAttribute("aria-checked") === "true")?.textContent).toBe("3 dias por semana");
  act(() => radios[0].click());
  expect("weeklyTarget" in useStore.getState().ws.habits[0]).toBe(false);
});

function pickOption(triggerId: string, label: string) {
  const trigger = host.querySelector<HTMLButtonElement>(triggerId)!;
  act(() => {
    trigger.focus();
    trigger.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
  });
  const option = [...document.querySelectorAll<HTMLElement>('[role="option"]')].find((o) => o.textContent === label);
  expect(option, `opção ${label}`).toBeDefined();
  act(() => option!.click());
}

it("cria um hábito de 3 vezes por dia escolhendo no formulário", () => {
  act(() => root.render(<Habits />));
  typeNewHabit("Escovar");
  expect(host.querySelector('label[for="new-habit-daily"]')?.textContent).toBe("Vezes por dia");
  expect(host.querySelector("#new-habit-daily")?.textContent).toContain("1 vez por dia");
  pickOption("#new-habit-daily", "3 vezes por dia");
  expect(host.querySelector("#new-habit-daily")?.textContent).toContain("3 vezes por dia");
  clickButton("Criar hábito");
  expect(useStore.getState().ws.habits[0]).toMatchObject({ name: "Escovar", dailyTarget: 3 });

  typeNewHabit("Alongar");
  expect(host.querySelector("#new-habit-daily")?.textContent).toContain("1 vez por dia");
  clickButton("Criar hábito");
  const alongar = useStore.getState().ws.habits.find((h) => h.name === "Alongar")!;
  expect("dailyTarget" in alongar).toBe(false);
});

it("muda as vezes por dia pelo menu do hábito", () => {
  const T = today();
  const ws = useStore.getState().ws;
  useStore.setState({
    ws: { ...ws, habits: [{ id: "esc", name: "Escovar", icon: DEFAULT_HABIT_ICON, created: addDays(T, -30) }], habitLog: {} },
  });
  act(() => root.render(<Habits />));
  const openSub = () => {
    const menu = host.querySelector<HTMLButtonElement>('[aria-label="Opções de Escovar"]')!;
    act(() => {
      menu.focus();
      menu.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    });
    const sub = [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')].find((i) => i.textContent === "Vezes por dia");
    expect(sub, "submenu Vezes por dia").toBeDefined();
    act(() => {
      sub!.focus();
      sub!.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
    });
    return [...document.querySelectorAll<HTMLElement>('[role="menuitemradio"]')];
  };
  let radios = openSub();
  expect(radios.map((r) => r.textContent)).toEqual([
    "1 vez por dia",
    ...Array.from({ length: 9 }, (_, k) => `${k + 2} vezes por dia`),
  ]);
  expect(radios.find((r) => r.getAttribute("aria-checked") === "true")?.textContent).toBe("1 vez por dia");
  act(() => radios[1].click());
  expect(useStore.getState().ws.habits[0].dailyTarget).toBe(2);

  radios = openSub();
  expect(radios.find((r) => r.getAttribute("aria-checked") === "true")?.textContent).toBe("2 vezes por dia");
  act(() => radios[0].click());
  expect("dailyTarget" in useStore.getState().ws.habits[0]).toBe(false);
});

it("mostra a meta de cada semana no histórico do hábito semanal", () => {
  const T = today();
  const mon = weekStartOf(T);
  const prev = addDays(mon, -7);
  localStorage.removeItem("habit-history-run");
  const ws = useStore.getState().ws;
  useStore.setState({
    ws: {
      ...ws,
      habits: [{ id: "run", name: "Correr", icon: DEFAULT_HABIT_ICON, weeklyTarget: 3, created: addDays(T, -30) }],
      habitLog: { [prev]: ["run"], [addDays(prev, 1)]: ["run"], [addDays(prev, 2)]: ["run"], [T]: ["run"] },
    },
  });

  act(() => root.render(<Habits />));
  clickButton("Ver histórico");
  const history = () => host.querySelector(".cal-enter")!;
  expect(history(), "grade do histórico").not.toBeNull();
  expect([...history().children].map((c) => c.textContent)).toContain("meta");

  const current = history().querySelector(`[data-week="${mon}"]`);
  expect(current?.textContent).toContain("1/3");
  expect(current?.textContent).toContain("em andamento");
  expect(current?.querySelector('[aria-hidden="true"]')?.textContent).toBe("1/3");
  expect(current?.querySelector(".sr-only")?.textContent).toBe(
    `Semana de ${mon.slice(8, 10)}/${mon.slice(5, 7)}: 1 de 3, em andamento`,
  );

  const footer = () => history().nextElementSibling!.textContent!;
  expect(footer()).toMatch(/\d+ dias? marcados? neste mês/);
  expect(footer()).not.toMatch(/\d+ de \d+ dias/);

  if (prev.slice(0, 7) !== T.slice(0, 7)) {
    const back = host.querySelector<HTMLButtonElement>('[aria-label="Mês anterior"]');
    expect(back, "Mês anterior").not.toBeNull();
    act(() => back!.click());
  }
  const past = history().querySelector(`[data-week="${prev}"]`);
  expect(past?.textContent).toContain("3/3");
  expect(past?.textContent).toContain("meta cumprida");

  act(() => setHabitFrequency("run", null));
  expect(history(), "grade do histórico diário").not.toBeNull();
  expect(history().querySelectorAll("button").length).toBeGreaterThan(0);
  expect(history().querySelector("[data-week]")).toBeNull();
  expect([...history().children].map((c) => c.textContent)).not.toContain("meta");
});

it("nas estatísticas, o semanal fala em semanas e vezes", () => {
  const T = today();
  const mon = weekStartOf(T);
  const ws = useStore.getState().ws;
  useStore.setState({
    ws: {
      ...ws,
      habits: [{ id: "run", name: "Correr", icon: DEFAULT_HABIT_ICON, weeklyTarget: 2, created: addDays(mon, -28) }],
      habitLog: Object.fromEntries([-14, -12, -7, -5].map((offset) => [addDays(mon, offset), ["run"]])),
    },
  });

  act(() => root.render(<Habits />));
  clickButton("Estatísticas");
  clickButton("30 dias");
  const report = host.querySelector('[aria-labelledby="habit-breakdown"]');
  const rowButton = [...(report?.querySelectorAll<HTMLButtonElement>("button[aria-expanded]") ?? [])].find((button) =>
    button.textContent?.includes("Correr"),
  );
  expect(rowButton, "linha de Correr").toBeDefined();
  expect(rowButton!.textContent).toContain("2 semanas");
  expect(rowButton!.textContent).not.toContain("dias");

  act(() => rowButton!.click());
  const details = rowButton!.closest("li")!.querySelector("dl");
  expect(details, "detalhes da linha").not.toBeNull();
  expect(details!.textContent).toContain("Vezes cumpridas");
  expect(details!.textContent).toContain("vezes (2 dias por semana)");
  expect(details!.textContent).not.toContain("Dias cumpridos");
  expect(host.textContent).toContain("Nos hábitos semanais, contamos semanas inteiras.");
});

it("nas estatísticas, só com hábitos diários não há nota de semanas e os detalhes falam em dias", () => {
  const T = today();
  const ws = useStore.getState().ws;
  useStore.setState({
    ws: {
      ...ws,
      habits: [{ id: "reading", name: "Ler", icon: DEFAULT_HABIT_ICON, created: addDays(T, -10) }],
      habitLog: { [addDays(T, -1)]: ["reading"] },
    },
  });

  act(() => root.render(<Habits />));
  clickButton("Estatísticas");
  clickButton("7 dias");
  const report = host.querySelector('[aria-labelledby="habit-breakdown"]');
  const rowButton = report?.querySelector<HTMLButtonElement>("button[aria-expanded]");
  expect(rowButton, "linha de Ler").not.toBeNull();
  act(() => rowButton!.click());
  expect(rowButton!.closest("li")!.querySelector("dl")!.textContent).toContain("Dias cumpridos");
  expect(host.textContent).toContain("O total de dias inclui hoje.");
  expect(host.textContent).not.toContain("Nos hábitos semanais");
});

// Needs a second day in the week before today, so it cannot run on a Monday.
it.skipIf(today() === weekStartOf(today()))("não mostra mais marcas que a meta na linha do semanal", () => {
  const T = today();
  const ws = useStore.getState().ws;
  useStore.setState({
    ws: {
      ...ws,
      habits: [{ id: "run", name: "Correr", icon: DEFAULT_HABIT_ICON, weeklyTarget: 1, created: addDays(T, -30) }],
      habitLog: { [weekStartOf(T)]: ["run"], [T]: ["run"] },
    },
  });
  act(() => root.render(<Habits />));
  const text = host.querySelector('[data-del="habit:run"]')!.textContent!;
  expect(text).toContain("1 de 1 nesta semana");
  expect(text).not.toContain("2 de 1 nesta semana");
});

it("nas estatísticas, só com hábitos semanais não há nota de que o total inclui hoje", () => {
  const T = today();
  const mon = weekStartOf(T);
  const ws = useStore.getState().ws;
  useStore.setState({
    ws: {
      ...ws,
      habits: [{ id: "run", name: "Correr", icon: DEFAULT_HABIT_ICON, weeklyTarget: 2, created: addDays(T, -40) }],
      habitLog: Object.fromEntries([-14, -12, -7, -5].map((offset) => [addDays(mon, offset), ["run"]])),
    },
  });

  act(() => root.render(<Habits />));
  clickButton("Estatísticas");
  clickButton("30 dias");
  expect(host.textContent).toContain("Nos hábitos semanais, contamos semanas inteiras.");
  expect(host.textContent).not.toContain("O total de dias inclui hoje.");
});

function seedTimes(log: Record<string, string[]>) {
  const T = today();
  const ws = useStore.getState().ws;
  useStore.setState({
    ws: { ...ws, habits: [{ id: "e", name: "Escovar", icon: DEFAULT_HABIT_ICON, dailyTarget: 3, created: addDays(T, -30) }], habitLog: log },
  });
}
const timesRow = () => host.querySelector('[data-del="habit:e"]')!;
const timesDot = (day: string) => {
  const dots = [...timesRow().querySelectorAll<HTMLButtonElement>('[aria-label="Últimos dias"] button')];
  return dots[6 - (Number(new Date(today()).getTime() - new Date(day).getTime()) / 86400000)];
};

it("hoje parcial: bolinha mostra 2 de 3, botão diz 2 de 3 hoje e a linha também", () => {
  const T = today();
  seedTimes({ [T]: ["e", "e"] });
  act(() => root.render(<Habits />));
  const dot = timesDot(T);
  expect(dot.getAttribute("aria-label")).toContain("2 de 3");
  expect(dot.getAttribute("aria-pressed")).toBe("false");
  expect(timesRow().querySelector<HTMLButtonElement>('[data-tour="habit-today"]')!.textContent).toContain("2 de 3 hoje");
  expect(timesRow().textContent).toContain("2 de 3 hoje");
});

it("dia passado parcial de diário é não feito e mostra a contagem", () => {
  const T = today();
  seedTimes({ [addDays(T, -2)]: ["e", "e", "e"], [addDays(T, -1)]: ["e"] });
  act(() => root.render(<Habits />));
  expect(timesDot(addDays(T, -1)).getAttribute("aria-label")).toContain("não feito, 1 de 3");
});

it("dia passado parcial não feito mantém o contorno tracejado e o anel", () => {
  const T = today();
  seedTimes({ [addDays(T, -2)]: ["e", "e", "e"], [addDays(T, -1)]: ["e"] });
  act(() => root.render(<Habits />));
  const partial = timesDot(addDays(T, -1));
  const plain = timesDot(addDays(T, -3));
  expect(partial.className).toContain("border-dashed");
  expect(partial.querySelector("svg")).not.toBeNull();
  expect(plain.className).not.toContain("border-dashed");
});

it("o primeiro dia deixado parcial também é não feito", () => {
  const T = today();
  seedTimes({ [addDays(T, -1)]: ["e"] });
  act(() => root.render(<Habits />));
  expect(timesDot(addDays(T, -1)).getAttribute("aria-label")).toContain("não feito, 1 de 3");
});

it("o título da bolinha parcial traz o progresso e o botão tem nome sem repetir hoje", () => {
  const T = today();
  seedTimes({ [T]: ["e", "e"], [addDays(T, -1)]: ["e"] });
  act(() => root.render(<Habits />));
  expect(timesDot(T).title).toBe("Hoje, 2 de 3");
  expect(timesDot(addDays(T, -1)).title).toContain(", 1 de 3");
  expect(timesRow().querySelector('[data-tour="habit-today"]')!.getAttribute("aria-label")).toBe("Marcar hoje, 2 de 3");
});

it("tocar no botão percorre até feito e volta", () => {
  const T = today();
  seedTimes({});
  act(() => root.render(<Habits />));
  const button = () => timesRow().querySelector<HTMLButtonElement>('[data-tour="habit-today"]')!;
  for (let i = 0; i < 3; i++) act(() => button().click());
  expect(button().textContent).toContain("Feito hoje");
  expect(button().getAttribute("aria-pressed")).toBe("true");
  act(() => button().click());
  expect(useStore.getState().ws.habitLog[T]).toBeUndefined();
});

it("nas estatísticas, hábito de vezes por dia fala em vezes e só lista dias completos", () => {
  const T = today();
  seedTimes({ [addDays(T, -1)]: ["e", "e", "e"], [addDays(T, -2)]: ["e", "e"] });
  act(() => root.render(<Habits />));
  clickButton("Estatísticas");
  clickButton("30 dias");
  const rowButton = host.querySelector<HTMLButtonElement>('[aria-labelledby="habit-breakdown"] button[aria-expanded]')!;
  act(() => rowButton.click());
  const details = rowButton.closest("li")!.querySelector("dl")!;
  expect(details.textContent).toContain("Vezes cumpridas");
  expect(details.textContent).toContain("(3 vezes por dia)");
  expect(details.querySelectorAll("li")).toHaveLength(1);
});

it("não cria hábito com nome repetido, ignorando caixa, espaços e acentos", () => {
  useStore.setState({ ws: { ...useStore.getState().ws, habits: [{ id: "a", name: "Água", icon: DEFAULT_HABIT_ICON }] } });
  act(() => root.render(<Habits />));
  typeNewHabit("  agua ");
  const message = host.querySelector('[role="status"]');
  expect(message?.textContent).toBe("Já existe um hábito chamado “Água”.");
  const input = host.querySelector<HTMLInputElement>("form input")!;
  expect(input.getAttribute("aria-invalid")).toBe("true");
  expect(input.closest("label")?.textContent).not.toContain("Já existe");
  expect(input.getAttribute("aria-describedby")).toBe(message!.id);
  const create = [...host.querySelectorAll("button")].find((b) => b.textContent?.trim() === "Criar hábito")!;
  expect(create.disabled).toBe(true);
  act(() => {
    host.querySelector("form")!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
  });
  expect(useStore.getState().ws.habits).toHaveLength(1);
});

it("renomear para um nome repetido volta ao anterior; mudar só a caixa do próprio nome pode", () => {
  const success = vi.spyOn(toast, "success").mockImplementation(() => "");
  useStore.setState({
    ws: {
      ...useStore.getState().ws,
      habits: [
        { id: "r", name: "Ler", icon: DEFAULT_HABIT_ICON },
        { id: "a", name: "Água", icon: DEFAULT_HABIT_ICON },
      ],
    },
  });
  act(() => root.render(<Habits />));
  const rename = (value: string) => {
    const input = host.querySelector<HTMLInputElement>('input[aria-label="Nome do hábito"]')!;
    act(() => {
      input.focus();
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value);
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    act(() => input.blur());
    return input;
  };
  const input = rename("ÁGUA");
  expect(input.value).toBe("Ler");
  expect(useStore.getState().ws.habits[0].name).toBe("Ler");
  expect(success).toHaveBeenCalledWith("Já existe um hábito chamado “Água”.", expect.anything());
  rename("LÊR");
  expect(useStore.getState().ws.habits[0].name).toBe("LÊR");
});
