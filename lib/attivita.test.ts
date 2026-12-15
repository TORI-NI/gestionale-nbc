import { beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("next/headers", () => ({ cookies: async () => ({}) }));
beforeAll(() => {
  process.env.NEON_AUTH_COOKIE_SECRET = "segreto-di-prova";
});
const { firmaAttivita, leggiAttivita } = await import("./attivita");

describe("cookie dell'ultima attività (#63)", () => {
  it("si rilegge l'istante firmato", async () => {
    expect(await leggiAttivita("utente", await firmaAttivita("utente", 1_797_000_000_000))).toBe(1_797_000_000_000);
  });

  it("non si può spostare in avanti a mano", async () => {
    const [, firma] = (await firmaAttivita("utente", 1_797_000_000_000)).split(".");
    expect(await leggiAttivita("utente", `1797999999999.${firma}`)).toBeNull();
  });

  it("vale solo per l'utente a cui è stato dato", async () => {
    expect(await leggiAttivita("altro", await firmaAttivita("utente", 1_797_000_000_000))).toBeNull();
  });

  it("un cookie assente o rovinato vale come sessione scaduta", async () => {
    expect(await leggiAttivita("utente", undefined)).toBeNull();
    expect(await leggiAttivita("utente", "abc")).toBeNull();
  });
});
