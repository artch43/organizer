// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { template } from "@/lib/template";
import { DEFAULT_HABIT_ICON, addDays, today } from "@/lib/util";
import { useStore } from "@/store";
import { Habits } from "./Habits";

let host: HTMLDivElement;
let root: Root;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.spyOn(window, "scrollTo").mockImplementation(() => {});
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
