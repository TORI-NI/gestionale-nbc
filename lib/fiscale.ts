// Partita IVA e codice fiscale italiani: pulizia e controllo delle cifre. Nessuna dipendenza.

/** Maiuscolo, senza spazi, punti, trattini e barre. */
const pulisci = (v: string) => v.toUpperCase().replace(/[\s.\-/]/g, "");

/** Partita IVA come si salva: solo le 11 cifre, senza il prefisso IT. */
export function normalizzaPiva(v: string): string {
  const p = pulisci(v);
  return /^IT\d{11}$/.test(p) ? p.slice(2) : p;
}

/** 11 cifre con la cifra di controllo giusta (algoritmo dell'Agenzia delle Entrate). */
export function pivaValida(p: string): boolean {
  if (!/^\d{11}$/.test(p) || p === "00000000000") return false;
  let somma = 0;
  for (let i = 0; i < 10; i++) {
    const d = Number(p[i]);
    if (i % 2 === 0) somma += d;
    else somma += d * 2 > 9 ? d * 2 - 9 : d * 2;
  }
  return (10 - (somma % 10)) % 10 === Number(p[10]);
}

export const normalizzaCf = pulisci;

// valori dei caratteri in posizione dispari (1ª, 3ª, …), per cifre e lettere
const DISPARI: Record<string, number> = {
  "0": 1, "1": 0, "2": 5, "3": 7, "4": 9, "5": 13, "6": 15, "7": 17, "8": 19, "9": 21,
  A: 1, B: 0, C: 5, D: 7, E: 9, F: 13, G: 15, H: 17, I: 19, J: 21, K: 2, L: 4, M: 18,
  N: 20, O: 11, P: 3, Q: 6, R: 8, S: 12, T: 14, U: 16, V: 10, W: 22, X: 25, Y: 24, Z: 23,
};
const pari = (c: string) => (/\d/.test(c) ? Number(c) : c.charCodeAt(0) - 65);

// cifre sostituibili da lettere nei codici omocodici: L M N P Q R S T U V
const NUM = "[0-9LMNPQRSTUV]";
const FORMA_CF = new RegExp(`^[A-Z]{6}${NUM}{2}[ABCDEHLMPRST]${NUM}{2}[A-Z]${NUM}{3}[A-Z]$`);

/**
 * Codice fiscale valido: 16 caratteri di una persona (anche omocodico) con il carattere
 * di controllo giusto, oppure 11 cifre di un'azienda (stesse regole della partita IVA).
 */
export function cfValido(cf: string): boolean {
  if (/^\d{11}$/.test(cf)) return pivaValida(cf);
  if (!FORMA_CF.test(cf)) return false;
  let somma = 0;
  for (let i = 0; i < 15; i++) somma += i % 2 === 0 ? DISPARI[cf[i]] : pari(cf[i]);
  return String.fromCharCode(65 + (somma % 26)) === cf[15];
}
