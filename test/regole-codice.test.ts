import { globSync, readFileSync } from "node:fs";
import { expect, it } from "vitest";

const file = globSync("{app,components,db,lib,server}/**/*.{ts,tsx}").filter((f) => !f.includes(".test."));
const chiUsa = (cosa: RegExp) => file.filter((f) => cosa.test(readFileSync(f, "utf8")));

it("trova il codice da controllare", () => expect(file.length).toBeGreaterThan(100));

it("nessuno usa `cache` di React: dopo una richiesta interrotta può dare i dati di un'altra persona (lib/sessione.ts)", () => {
  expect(chiUsa(/import[^;]*\bcache\b[^;]*from "react"|React\.cache\(/)).toEqual([]);
});

it("i link passano da components/link.tsx, che non carica le pagine in anticipo", () => {
  expect(chiUsa(/from "next\/link"/)).toEqual(["components/link.tsx"]);
});
