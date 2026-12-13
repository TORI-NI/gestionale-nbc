import { describe, expect, test } from 'vitest';
import { creaCsv } from '@/lib/commercialista';

const preventivo = (cliente = {}, riga = {}) => ({
  id: 'PV-001', data: '2026-12-01T10:00:00Z', accettatoDa: 'M. Bianchi', ordine: 'OR-001',
  cliente: { cod: 'C001', nome: 'Rossi S.r.l.', tipo: 'Azienda', piva: '12345678903', cf: '', sdi: 'M5UXCR1', pec: '', ind: 'Via Roma 1', email: 'a@esempio.it', ...cliente },
  righe: [{ codice: 'PC', descr: 'PC ufficio', tipo: 'Prodotto', qty: 2, prezzo: 900, sconto: 10, imponibile: 1620, ivaPct: 22, iva: 356.4, totale: 1976.4, ricorrente: false, ...riga }],
});
const rows = csv => csv.replace(/^﻿/, '').trimEnd().split('\r\n');

describe('creaCsv', () => {
  test('writes a UTF-8 BOM, a header and one ;-separated row per item with Italian decimals', () => {
    const csv = creaCsv([preventivo()]);
    expect(csv.startsWith('﻿')).toBe(true);
    const [header, row] = rows(csv);
    expect(header.split(';')).toHaveLength(24);
    expect(row).toContain(';1620,00;22,00;356,40;1976,40;No');
  });

  test('quotes cells containing the separator, quotes or line breaks', () => {
    const [, row] = rows(creaCsv([preventivo({ nome: 'Rossi; "Bianchi"\nSoci' })]));
    expect(row).toContain('"Rossi; ""Bianchi""\nSoci"');
  });

  test.each(['=HYPERLINK("http://x","clic")', '+1+1', '-2+3', '@SUM(A1)', '\t=1', '\r=1'])(
    'neutralises spreadsheet formulas at the start of a cell (%j)',
    (nome) => {
      const csv = creaCsv([preventivo({ nome })]);
      const cells = rows(csv)[1].split(';');
      const cell = cells[5].replace(/^"|"$/g, '');
      expect(cell.startsWith("'")).toBe(true);
    },
  );

  test('leaves negative numbers in numeric columns untouched', () => {
    const [, row] = rows(creaCsv([preventivo({}, { sconto: -5 })]));
    expect(row).toContain(';-5,00;');
  });
});
