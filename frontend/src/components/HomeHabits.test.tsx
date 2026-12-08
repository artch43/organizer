// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { template } from "@/lib/template";
import { weekStartOf } from "@/lib/habitWeek";
import { DEFAULT_HABIT_ICON, addDays, today } from "@/lib/util";
import { useStore } from "@/store";
import { HabitsBlock } from "./Home";

vi.mock("@/lib/pixelBurst", async (orig) => ({ ...(await orig<typeof import("@/lib/pixelBurst")>()), pixelBurst: vi.fn() }));
vi.mock("sonner", () => ({ toast: Object.assign(vi.fn(), { success: vi.fn() }) }));

let host: HTMLDivElement;
let root: Root;

const T = today();
const mon = weekStartOf(T);
const other = T === mon ? addDays(mon, 1) : mon;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.spyOn(window, "scrollTo").mockImplementation(() => {});
  const ws = template();
  const created = addDays(T, -30);
  ws.habits = [
    { id: "ler", name: "Ler", icon: DEFAULT_HABIT_ICON, created },
    { id: "correr", name: "Correr", icon: DEFAULT_HABIT_ICON, created, weeklyTarget: 1 },
    { id: "nadar", name: "Nadar", icon: DEFAULT_HABIT_ICON, created, weeklyTarget: 2 },
  ];
  ws.habitLog = { [other]: ["correr", "nadar"] };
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

const section = () => host.querySelector('[aria-labelledby="home-habits"]')!;
const buttonOf = (name: string) => {
  const b = [...host.querySelectorAll("button")].find((c) => c.textContent?.includes(name));
  expect(b, `Botão ${name}`).toBeDefined();
  return b!;
};

it("conta o semanal já cumprido como feito e mostra o progresso dos outros", () => {
  act(() => root.render(<HabitsBlock D={T} isToday />));
  expect(section().textContent).toContain("1 de 3 hoje");
  expect(buttonOf("Correr").textContent).toContain("Meta da semana feita");
  expect(buttonOf("Correr").getAttribute("aria-pressed")).toBe("false");
  expect(buttonOf("Nadar").textContent).toContain("1 de 2 nesta semana");
  expect(buttonOf("Ler").textContent).not.toContain("semana");
});

it("marcar o semanal pendente hoje conta como feito", () => {
  act(() => root.render(<HabitsBlock D={T} isToday />));
  expect(buttonOf("Nadar").getAttribute("aria-pressed")).toBe("false");
  act(() => buttonOf("Nadar").click());
  expect(section().textContent).toContain("2 de 3 hoje");
  expect(buttonOf("Nadar").getAttribute("aria-pressed")).toBe("true");
});

it("em outro dia, fala da semana daquele dia", () => {
  act(() => root.render(<HabitsBlock D={addDays(T, -7)} isToday={false} />));
  expect(buttonOf("Nadar").textContent).toContain("0 de 2 na semana");
  expect(section().textContent).toContain("0 de 3 no dia");
});

it("toque extra num semanal já cumprido não mostra mais marcas que a meta", () => {
  const day = addDays(mon, -7 + 3);
  useStore.setState({ ws: { ...useStore.getState().ws, habitLog: { [addDays(mon, -7)]: ["correr"] } } });
  act(() => root.render(<HabitsBlock D={day} isToday={false} />));
  expect(buttonOf("Correr").textContent).toContain("Meta da semana feita");
  act(() => buttonOf("Correr").click());
  expect(useStore.getState().ws.habitLog[day]).toContain("correr");
  expect(buttonOf("Correr").textContent).toContain("Meta da semana feita");
  expect(buttonOf("Correr").textContent).not.toContain("2 de 1");
});

it("num dia passado, conta só as marcas até aquele dia", () => {
  const lastMon = addDays(mon, -7);
  useStore.setState({
    ws: { ...useStore.getState().ws, habitLog: { [addDays(lastMon, 1)]: ["nadar"], [addDays(lastMon, 2)]: ["nadar"], [addDays(lastMon, 3)]: ["nadar"] } },
  });
  act(() => root.render(<HabitsBlock D={lastMon} isToday={false} />));
  expect(buttonOf("Nadar").textContent).toContain("0 de 2 na semana");
});

it("hábito de 3 vezes por dia com 2 marcas fica pendente e mostra 2 de 3 hoje", () => {
  const ws = useStore.getState().ws;
  useStore.setState({
    ws: {
      ...ws,
      habits: ws.habits.map((h) => (h.id === "ler" ? { ...h, dailyTarget: 3 } : h)),
      habitLog: { [T]: ["ler", "ler"] },
    },
  });
  act(() => root.render(<HabitsBlock D={T} isToday />));
  expect(section().textContent).toContain("0 de 3 hoje");
  expect(buttonOf("Ler").textContent).toContain("2 de 3 hoje");
  expect(buttonOf("Ler").getAttribute("aria-pressed")).toBe("false");
  act(() => buttonOf("Ler").click());
  expect(section().textContent).toContain("1 de 3 hoje");
  expect(buttonOf("Ler").getAttribute("aria-pressed")).toBe("true");
  expect(buttonOf("Ler").textContent).not.toContain("de 3 hoje");
});

it("semanal com vezes por dia mostra a semana e o dia", () => {
  const D = addDays(mon, 1);
  const ws = useStore.getState().ws;
  useStore.setState({
    ws: {
      ...ws,
      habits: ws.habits.map((h) => (h.id === "nadar" ? { ...h, dailyTarget: 2, weeklyTarget: 3 } : h)),
      habitLog: { [mon]: ["nadar", "nadar"], [D]: ["nadar"] },
    },
  });
  act(() => root.render(<HabitsBlock D={D} isToday />));
  expect(buttonOf("Nadar").textContent).toContain("1 de 3 nesta semana · 1 de 2 hoje");
});
