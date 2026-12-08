import { describe, expect, it } from "vitest";
import { habitNameKey, habitNamedLike } from "./habitName";

describe("nome único de hábito", () => {
  it("ignora caixa, espaços e acentos", () => {
    expect(habitNameKey("  Beber   ÁGUA ")).toBe("beber agua");
    expect(habitNameKey("Agua")).toBe(habitNameKey("água"));
  });
  it("só tira marcas de acento, não outros símbolos", () => {
    expect(habitNameKey("a^b")).not.toBe(habitNameKey("ab"));
  });
  it("acha o outro hábito com o mesmo nome, nunca o próprio", () => {
    const hs = [
      { id: "a", name: "Ler", icon: "x" },
      { id: "b", name: "Água", icon: "x" },
    ];
    expect(habitNamedLike(hs, " agua ")?.id).toBe("b");
    expect(habitNamedLike(hs, "LÊR", "a")).toBeUndefined();
    expect(habitNamedLike(hs, "Correr")).toBeUndefined();
    expect(habitNamedLike(hs, "   ")).toBeUndefined();
  });
});
