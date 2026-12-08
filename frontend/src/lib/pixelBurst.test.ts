import { describe, expect, it } from "vitest";
import { completesTask } from "./pixelBurst";
import { DEFAULT_STATUS, mkDb } from "./template";
import { statusProp } from "./model";
import type { Item } from "./types";

const db = mkDb([...DEFAULT_STATUS, ["Concluída", "green", "done"]]);
const sp = statusProp(db)!;
const optIds = (group: string) => sp.options!.filter((o) => o.group === group).map((o) => o.id);
const [todo] = optIds("todo");
const [doing] = optIds("doing");
const [done, otherDone] = optIds("done");
const item = (status: string): Item => ({
  id: "i",
  db: "tasks",
  title: "t",
  area: "pessoal",
  props: { [sp.id]: status },
  notes: "",
  created: 1,
  updated: 1,
  order: 0,
  log: [],
});

describe("completesTask", () => {
  it("é verdadeiro ao ir de a fazer para concluída", () => {
    expect(completesTask(db, item(todo), done)).toBe(true);
  });
  it("é falso ao reabrir", () => {
    expect(completesTask(db, item(done), todo)).toBe(false);
  });
  it("é falso entre duas opções concluídas", () => {
    expect(otherDone).toBeDefined();
    expect(completesTask(db, item(done), otherDone)).toBe(false);
  });
  it("é falso de a fazer para em andamento", () => {
    expect(completesTask(db, item(todo), doing)).toBe(false);
  });
  it("é falso sem opção ou com opção inexistente", () => {
    expect(completesTask(db, item(todo), null)).toBe(false);
    expect(completesTask(db, item(todo), undefined)).toBe(false);
    expect(completesTask(db, item(todo), "nao-existe")).toBe(false);
  });
});
