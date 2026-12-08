// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { template } from "@/lib/template";
import { useStore } from "@/store";
import { WhatsAppNumber } from "./AlertPicker";

const PHONE = "+5511987654321";
let host: HTMLDivElement;
let root: Root;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const ws = template();
  ws.settings.whatsapp = PHONE;
  useStore.setState({ ws });
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  document.body.innerHTML = "";
  vi.unstubAllGlobals();
});

const button = (text: string) => [...document.body.querySelectorAll("button")].find((b) => b.textContent?.trim() === text);
const click = (text: string) => {
  const b = button(text);
  expect(b, `botão "${text}"`).toBeTruthy();
  act(() => b!.click());
};
const render = (removable?: boolean) => act(() => root.render(<WhatsAppNumber phone={PHONE} removable={removable} />));

it("Remover número pede confirmação e apaga o número", () => {
  render(true);
  click("Remover número");
  expect(document.body.textContent).toContain("Os alarmes marcados como WhatsApp vão passar a chegar no seu e-mail.");
  click("Remover");
  expect(useStore.getState().ws.settings).not.toHaveProperty("whatsapp");
  const input = document.body.querySelector<HTMLInputElement>('input[aria-label="Seu número de WhatsApp"]');
  expect(input).toBeTruthy();
  expect(input!.value).toBe("");
  expect(document.activeElement).toBe(input);
});

it("Cancelar mantém o número", () => {
  render(true);
  click("Remover número");
  click("Cancelar");
  expect(useStore.getState().ws.settings.whatsapp).toBe(PHONE);
});

it("sem removable não há botão de remover", () => {
  render();
  expect(button("Remover número")).toBeUndefined();
});
