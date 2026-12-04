// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { template } from "@/lib/template";
import { weekStartOf } from "@/lib/habitWeek";
import { DEFAULT_HABIT_ICON, addDays, today } from "@/lib/util";
import { useStore } from "@/store";
import { HabitsBlock } from "./Home";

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
