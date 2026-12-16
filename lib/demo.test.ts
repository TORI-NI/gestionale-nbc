import { describe, expect, it } from "vitest";
import { leggiAccountDemo, ruoliDemo } from "./demo";

describe("account demo", () => {
  it("senza variabile non offre nessun ruolo", () => {
    expect(ruoliDemo(leggiAccountDemo(undefined))).toEqual([]);
  });
  it("legge i ruoli configurati nell'ordine del flusso", () => {
    const v = JSON.stringify({ tec: { email: "t@x.example", password: "p" }, ceo: { email: "c@x.example", password: "p" } });
    expect(ruoliDemo(leggiAccountDemo(v))).toEqual(["ceo", "tec"]);
  });
  it("ignora un valore non valido invece di bloccare la pagina", () => {
    expect(leggiAccountDemo("{non json")).toEqual({});
    expect(leggiAccountDemo(JSON.stringify({ ceo: { email: "no", password: "" } }))).toEqual({});
    expect(leggiAccountDemo(JSON.stringify({ capo: { email: "c@x.example", password: "p" } }))).toEqual({});
  });
});
