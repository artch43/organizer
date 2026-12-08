// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { template } from "@/lib/template";
import { pixelBurst } from "@/lib/pixelBurst";
import { statusProp } from "@/lib/model";
import { useStore } from "@/store";
import { Board } from "./Board";

vi.mock("@/lib/pixelBurst", async (orig) => ({ ...(await orig<typeof import("@/lib/pixelBurst")>()), pixelBurst: vi.fn() }));
vi.mock("sonner", () => ({ toast: Object.assign(vi.fn(), { success: vi.fn() }) }));

let host: HTMLDivElement;
let root: Root;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("matchMedia", () => ({ matches: false }));
  vi.stubGlobal("requestAnimationFrame", (cb: () => void) => {
    cb();
    return 0;
  });
  useStore.setState({ ws: template() });
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});

function Fixture() {
  const ws = useStore((s) => s.ws);
  const page = ws.pages.find((p) => p.title === "Pessoal")!;
  const db = ws.dbs[page.id];
  const list = Object.values(ws.items).filter((i) => i.db === page.id);
  return <Board page={page} db={db} view={db.views[0]} list={list} />;
}

const optId = (name: string) => {
  const { pages, dbs } = useStore.getState().ws;
  const db = dbs[pages.find((p) => p.title === "Pessoal")!.id];
  return statusProp(db)!.options!.find((o) => o.name === name)!.id;
};
const column = (name: string) => host.querySelector<HTMLElement>(`section[aria-label="${name}"]`)!;
const card = (title: string) =>
  [...host.querySelectorAll<HTMLElement>("[data-card]")].find((c) => c.textContent?.includes(title))!;
function fire(type: string, el: Element, x = 0, y = 0) {
  const event = new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y });
  Object.defineProperty(event, "dataTransfer", { value: { setData: vi.fn(), effectAllowed: "", dropEffect: "" } });
  act(() => {
    el.dispatchEvent(event);
  });
}
function dragTo(title: string, colName: string, x: number, y: number) {
  fire("dragstart", card(title));
  fire("dragover", column(colName), x, y);
  fire("drop", column(colName), x, y);
}

it("solta um cartão na coluna Feito: dispara o burst no ponto do drop e conclui", () => {
  act(() => root.render(<Fixture />));
  dragTo("Toque em mim", "Feito", 123, 45);
  expect(pixelBurst).toHaveBeenCalledTimes(1);
  expect(pixelBurst).toHaveBeenCalledWith(123, 45);
  expect(useStore.getState().ws.items["ex-toque"].props.status).toBe(optId("Feito"));
});

it("solta numa coluna que não é Feito: não dispara", () => {
  act(() => root.render(<Fixture />));
  dragTo("Toque em mim", "Fazendo", 10, 10);
  expect(useStore.getState().ws.items["ex-toque"].props.status).toBe(optId("Fazendo"));
  expect(pixelBurst).not.toHaveBeenCalled();
});

it("reordenar dentro da coluna não dispara", () => {
  act(() => root.render(<Fixture />));
  dragTo("Toque em mim", "A fazer", 10, 10);
  expect(pixelBurst).not.toHaveBeenCalled();
});

it("soltar de novo em Feito um cartão já concluído, ou reabri-lo, não dispara", () => {
  act(() => root.render(<Fixture />));
  dragTo("Toque em mim", "Feito", 1, 1);
  vi.mocked(pixelBurst).mockClear();
  dragTo("Toque em mim", "Feito", 1, 1);
  dragTo("Toque em mim", "A fazer", 1, 1);
  expect(pixelBurst).not.toHaveBeenCalled();
});

async function pickFromMenu(title: string, option: string) {
  const trigger = card(title).querySelector<HTMLElement>('button[aria-label="Mudar status"]')!;
  await act(async () => {
    trigger.focus();
    trigger.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, key: "Enter" }));
  });
  const item = [...document.querySelectorAll<HTMLElement>('[role="menuitemradio"]')].find((i) => i.textContent === option);
  expect(item, `Opção ${option}`).toBeDefined();
  await act(async () => {
    item!.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, key: "Enter" }));
  });
}

it("menu 'Mover para' do cartão: Fazendo não dispara, Feito dispara", async () => {
  act(() => root.render(<Fixture />));
  await pickFromMenu("Toque em mim", "Fazendo");
  expect(pixelBurst).not.toHaveBeenCalled();
  await pickFromMenu("Toque em mim", "Feito");
  expect(pixelBurst).toHaveBeenCalledTimes(1);
  expect(useStore.getState().ws.items["ex-toque"].props.status).toBe(optId("Feito"));
});
