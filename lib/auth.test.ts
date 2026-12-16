import { beforeEach, expect, it, vi } from "vitest";

const getSession = vi.hoisted(() => vi.fn());
vi.mock("@neon/auth/next/server", () => ({ createNeonAuth: () => ({ getSession }) }));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
const { leggiSessione } = await import("./auth");

beforeEach(() => {
  process.env.NEON_AUTH_BASE_URL = "https://auth.prova.example";
  process.env.NEON_AUTH_COOKIE_SECRET = "segreto-di-prova";
  getSession.mockReset();
});

it("mentre prepara una pagina non chiede di rinnovare la sessione: i cookie non si possono scrivere", async () => {
  getSession.mockResolvedValue({ data: { user: { id: "u1" } }, error: null });
  expect((await leggiSessione())?.user.id).toBe("u1");
  expect(getSession).toHaveBeenCalledWith({ query: { disableRefresh: true } });
});

it("una sessione revocata manda all'accesso, non a una pagina di errore", async () => {
  getSession.mockRejectedValue(new Error("Cookies can only be modified in a Server Action or Route Handler."));
  expect(await leggiSessione()).toBeNull();
});

it("gli altri errori non si nascondono", async () => {
  getSession.mockRejectedValue(new Error("rete"));
  await expect(leggiSessione()).rejects.toThrow("rete");
});
