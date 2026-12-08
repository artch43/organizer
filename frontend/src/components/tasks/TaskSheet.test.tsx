// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { template } from "@/lib/template";
import { pixelBurst } from "@/lib/pixelBurst";
import { statusProp } from "@/lib/model";
import { useStore } from "@/store";
import { TaskSheet } from "./TaskSheet";

vi.mock("@/lib/pixelBurst", async (orig) => ({ ...(await orig<typeof import("@/lib/pixelBurst")>()), pixelBurst: vi.fn() }));
vi.mock("sonner", () => ({ toast: Object.assign(vi.fn(), { success: vi.fn() }) }));

let host: HTMLDivElement;
let root: Root;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("matchMedia", () => ({ matches: false }));
  Element.prototype.scrollIntoView = vi.fn();
  Element.prototype.hasPointerCapture = vi.fn(() => false);
  Element.prototype.releasePointerCapture = vi.fn();
  const ws = template();
  useStore.setState({ ws });
  useStore.getState().setUi((u) => {
    u.peek = "ex-toque";
  });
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

const status = () => useStore.getState().ws.items["ex-toque"].props.status;
const optId = (name: string) => {
  const { items, dbs } = useStore.getState().ws;
  return statusProp(dbs[items["ex-toque"].db])!.options!.find((o) => o.name === name)!.id;
};

async function pick(option: string) {
  const trigger = document.getElementById("task-status")!;
  await act(async () => {
    trigger.focus();
    trigger.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, key: "Enter" }));
  });
  const item = [...document.querySelectorAll<HTMLElement>('[role="option"]')].find((i) => i.textContent === option);
  expect(item, `Opção ${option}`).toBeDefined();
  await act(async () => {
    item!.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, key: "Enter" }));
  });
}

it("painel: escolher Fazendo não dispara; escolher Feito dispara uma vez; e reabrir não", async () => {
  await act(async () => root.render(<TaskSheet />));
  await pick("Fazendo");
  expect(status()).toBe(optId("Fazendo"));
  expect(pixelBurst).not.toHaveBeenCalled();
  await pick("Feito");
  expect(status()).toBe(optId("Feito"));
  expect(pixelBurst).toHaveBeenCalledTimes(1);
  await pick("A fazer");
  expect(pixelBurst).toHaveBeenCalledTimes(1);
});
