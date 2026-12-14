/** Codici a barre EAN-8 ed EAN-13 (GS1): cifre più cifra di controllo. */

export const normalizzaEan = (valore: string) => valore.replace(/[\s-]/g, "");

export function eanValido(ean: string): boolean {
  if (!/^(\d{8}|\d{13})$/.test(ean)) return false;
  const cifre = [...ean].map(Number);
  const controllo = cifre.pop()!;
  // da destra, la prima cifra pesa 3, la seconda 1, e così via
  const somma = cifre.reverse().reduce((tot, c, i) => tot + c * (i % 2 === 0 ? 3 : 1), 0);
  return (10 - (somma % 10)) % 10 === controllo;
}
