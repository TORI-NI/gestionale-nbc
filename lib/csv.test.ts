import { describe, expect, it } from "vitest";
import { cella, creaCsv } from "./csv";

describe("csv", () => {
  it("neutralizza le formule nei testi ma non nei numeri", () => {
    expect(cella("=SOMMA(A1)")).toBe(`"'=SOMMA(A1)"`);
    expect(cella(-12.5)).toBe(`"-12,5"`);
  });
  it("raddoppia le virgolette e mette il BOM", () => {
    const out = creaCsv(["a"], [['di "Rossi"']]);
    expect(out.startsWith("﻿")).toBe(true);
    expect(out).toContain(`"di ""Rossi"""`);
  });
});
