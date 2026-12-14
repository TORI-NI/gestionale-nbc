// Crea gli account di accesso per le persone in `staff` che non ne hanno ancora uno,
// poi chiude la registrazione pubblica. Le password finiscono in .credenziali-demo.txt (ignorato da git).
import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { appendFileSync, chmodSync } from "node:fs";
import { eq, isNull, sql } from "drizzle-orm";
import { staff } from "../db/schema";
import { connetti, richiesta } from "./ambiente";

const FILE = ".credenziali-demo.txt";
const { db, pool, branch } = connetti();
const base = richiesta("NEON_AUTH_BASE_URL");
const neon = (...args: string[]) => execFileSync("neon", ["neon-auth", ...args, "--branch", richiesta("NEON_BRANCH_ID")], { stdio: "pipe" });
const registrazione = (aperta: boolean) => neon("config", "email-password", "update", `--disable-sign-up=${!aperta}`);

// Account tecnico con cui il server gestisce gli altri account: è l'unico admin su Neon Auth.
const servizio = { email: richiesta("NEON_AUTH_SERVIZIO_EMAIL"), password: richiesta("NEON_AUTH_SERVIZIO_PASSWORD") };
const { rows: giaServizio } = await db.execute(sql`select id from neon_auth."user" where email = ${servizio.email}`);

async function registra(email: string, name: string, password: string): Promise<string> {
  const r = await fetch(`${base}/sign-up/email`, {
    method: "POST",
    headers: { "content-type": "application/json", origin: "http://localhost:3000" },
    body: JSON.stringify({ email, name, password }),
  });
  if (!r.ok) throw new Error(`${email}: ${r.status} ${await r.text()}`);
  return ((await r.json()) as { user: { id: string } }).user.id;
}

const mancanti = await db.select().from(staff).where(isNull(staff.authUserId));
try {
  if (mancanti.length || !giaServizio.length) registrazione(true);
  if (!giaServizio.length) neon("user", "set-role", await registra(servizio.email, "Servizio gestionale", servizio.password), "--roles", "admin");
  for (const p of mancanti) {
    const password = randomBytes(9).toString("base64url");
    const authUserId = await registra(p.email, p.nome, password);
    await db.update(staff).set({ authUserId }).where(eq(staff.id, p.id));
    appendFileSync(FILE, `${branch}\t${p.ruolo}\t${p.email}\t${password}\n`, { mode: 0o600 });
    console.log(`Creato ${p.email}`);
  }
} finally {
  registrazione(false);
}
if (mancanti.length) {
  chmodSync(FILE, 0o600);
  await db.execute(sql`delete from neon_auth.session`); // la registrazione apre una sessione: si chiudono tutte
}

const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(staff).where(isNull(staff.authUserId));
console.log(`Branch "${branch}": ${mancanti.length} account creati, ${n} mancanti. Password in ${FILE}. Registrazione pubblica chiusa.`);
await pool.end();
