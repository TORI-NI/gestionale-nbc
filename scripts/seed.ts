// Dati dimostrativi, gli stessi del prototipo in demo/index.html.
//   npm run db:seed                    solo su un database vuoto
//   npm run db:seed -- --ripristina    cancella i dati presenti e ricarica la demo
import { sql } from "drizzle-orm";
import * as t from "../db/schema";
import type { Ruolo } from "../lib/dominio";
import { connetti } from "./ambiente";

const { db, pool, branch } = connetti();
const ripristina = process.argv.includes("--ripristina");
const alle = (s: string) => new Date(s + ":00+01:00");

const PERSONE: { nome: string; ruolo: Ruolo; utente: string; telefono: string; qualifica: string; assuntoIl: string; contratto: string }[] = [
  { nome: "N. Bartoli", ruolo: "ceo", utente: "n.bartoli", telefono: "335 801 1100", qualifica: "Amministratore Delegato", assuntoIl: "2018-03-01", contratto: "Tempo indeterminato · Dirigente" },
  { nome: "M. Bianchi", ruolo: "comm", utente: "m.bianchi", telefono: "347 412 8890", qualifica: "Account Commerciale B2B", assuntoIl: "2021-05-15", contratto: "Tempo indeterminato · 4° liv." },
  { nome: "G. Russo", ruolo: "mag", utente: "g.russo", telefono: "349 221 5531", qualifica: "Responsabile Magazzino & Logistica", assuntoIl: "2020-01-10", contratto: "Tempo indeterminato · 4° liv." },
  { nome: "L. Marini", ruolo: "tec", utente: "l.marini", telefono: "340 778 9912", qualifica: "Tecnico Assemblaggio & Setup Custom", assuntoIl: "2022-09-01", contratto: "Tempo indeterminato · 3° liv." },
  { nome: "S. Ferri", ruolo: "tec", utente: "s.ferri", telefono: "348 334 1020", qualifica: "Tecnico Hardware & Periferiche", assuntoIl: "2024-02-12", contratto: "Tempo indeterminato · 4° liv." },
  { nome: "A. Conti", ruolo: "amm", utente: "a.conti", telefono: "338 990 1244", qualifica: "Amministrazione & Risorse Umane", assuntoIl: "2019-06-01", contratto: "Tempo indeterminato · 3° liv." },
];

const ARTICOLI: (typeof t.articoli.$inferInsert)[] = [
  { codice: "CPU-I7-14", nome: "Intel Core i7-14700K", tipo: "Componente", costo: 310, prezzo: 399, qty: 6, soglia: 3 },
  { codice: "CPU-R9-79", nome: "AMD Ryzen 9 7950X", tipo: "Componente", costo: 430, prezzo: 549, qty: 2, soglia: 2 },
  { codice: "RAM-32-D5", nome: "Kit RAM DDR5 32 GB 6000MHz", tipo: "Componente", costo: 95, prezzo: 135, qty: 8, soglia: 4 },
  { codice: "SSD-NV-2T", nome: "SSD NVMe PCIe 4.0 · 2 TB", tipo: "Componente", costo: 115, prezzo: 159, qty: 5, soglia: 3 },
  { codice: "GPU-4070S", nome: "NVIDIA RTX 4070 Super 12 GB", tipo: "Componente", costo: 520, prezzo: 659, qty: 2, soglia: 2 },
  { codice: "PSU-850G", nome: "Alimentatore 850W 80+ Gold Modulare", tipo: "Componente", costo: 98, prezzo: 139, qty: 4, soglia: 3 },
  { codice: "CASE-PRO", nome: "Case Workstation Airflow Silent", tipo: "Componente", costo: 78, prezzo: 119, qty: 5, soglia: 2 },
  { codice: "MON-27Q", nome: 'Monitor Dell 27" QHD IPS', tipo: "Periferica", costo: 185, prezzo: 259, qty: 7, soglia: 3 },
  { codice: "KEY-MECH", nome: "Kit Tastiera Meccanica + Mouse Pro", tipo: "Periferica", costo: 65, prezzo: 99, qty: 10, soglia: 4 },
  { codice: "LIC-W11P", nome: "Licenza Windows 11 Pro OEM", tipo: "Software", costo: 110, prezzo: 149, qty: 12, soglia: 5 },
  { codice: "SRV-BUILD", nome: "Assemblaggio Custom, Cable Mgmt & Stress Test", tipo: "Servizio", costo: 60, prezzo: 150, qty: 0, soglia: 0 },
];
const articolo = (codice: string) => ARTICOLI.find((a) => a.codice === codice)!;

await db.transaction(async (tx) => {
  const [{ n }] = await tx.select({ n: sql<number>`count(*)::int` }).from(t.staff);
  if (n > 0 && !ripristina) throw new Error(`Il branch "${branch}" contiene già dati. Per cancellarli usa --ripristina.`);

  // I collegamenti agli account di accesso sopravvivono al ripristino.
  const account = new Map((await tx.select().from(t.staff)).map((s) => [s.email, s.authUserId]));

  await tx.execute(sql`truncate staff, clienti, richieste_cliente, trattative, articoli, preventivi, preventivo_righe, ordini, ordine_righe,
    richieste_modifica, ddt, ddt_righe, movimenti_magazzino, eventi, permessi, buste_paga, documenti, comunicazioni,
    comunicazioni_letture, commercialista_log, notifiche, storico, contatori restart identity cascade`);

  const staff = await tx
    .insert(t.staff)
    .values(
      PERSONE.map(({ utente, ...p }) => {
        const email = `${utente}@gestionaletorinidemo.example`; // dominio riservato: nessuna email può partire davvero
        return { ...p, email, ferieResidue: 14, authUserId: account.get(email) ?? null };
      }),
    )
    .returning();
  const chi = (nome: string) => staff.find((s) => s.nome === nome)!.id;
  const [ceo, comm, mag, tec1, tec2, amm] = ["N. Bartoli", "M. Bianchi", "G. Russo", "L. Marini", "S. Ferri", "A. Conti"].map(chi);

  const [rossi, legale, creator, delta] = (
    await tx
      .insert(t.clienti)
      .values([
        { codice: "CL-00101", tipo: "Azienda", nome: "Studio Architettura Rossi Srl", piva: "04512780489", sdi: "M5UXCR1", telefono: "055 214 8890", email: "acquisti@studiorossi.example", indirizzo: "Via Cavour 42, Firenze", canale: "Telefono", responsabileId: comm },
        { codice: "CL-00102", tipo: "Azienda", nome: "Studio Legale Ferri", piva: "05820010485", sdi: "KRRH6B9", telefono: "055 240 1188", email: "segreteria@studioferri.example", indirizzo: "Viale Matteotti 8, Firenze", canale: "Passaparola", responsabileId: comm },
        { codice: "CL-00103", tipo: "Privato", nome: "Lorenzo Conti (Creator)", sdi: "0000000", telefono: "347 889 1204", email: "lorenzo.conti@mail.example", indirizzo: "Via Romana 15, Prato", canale: "Sito web", responsabileId: comm },
        { codice: "CL-00104", tipo: "Azienda", nome: "Officina Meccanica Delta Snc", piva: "06173320489", sdi: "USAL8PV", telefono: "055 881 4400", email: "info@officinadelta.example", indirizzo: "Via Pratese 99, Campi Bisenzio", canale: "Negozio", responsabileId: comm },
      ])
      .returning()
  ).map((c) => c.id);

  const [cad, , , ufficio] = (
    await tx
      .insert(t.trattative)
      .values([
        { clienteId: rossi, titolo: '3 Workstation CAD custom + 6 Monitor 27"', fase: "valutazione", valore: 5850, responsabileId: comm, prossimaAzione: "Inviare PV-2026-026 appena il CEO autorizza lo sconto", entro: "2026-12-14" },
        { clienteId: creator, titolo: "PC Gaming / Editing 4K ad-hoc", fase: "valutazione", valore: 2450, responsabileId: comm, prossimaAzione: "Verificare compatibilità GPU in magazzino", entro: "2026-12-13" },
        { clienteId: legale, titolo: "Upgrade 8 kit periferiche ufficio", fase: "contatto", valore: 950, responsabileId: comm, prossimaAzione: "Chiamare segreteria per appuntamento", entro: "2026-12-15" },
        { clienteId: delta, titolo: "2 PC Ufficio + Stampante etichette", fase: "vinta", valore: 1980, responsabileId: comm, prossimaAzione: "In lavorazione presso officina", entro: "2026-12-10" },
      ])
      .returning()
  ).map((x) => x.id);

  await tx.insert(t.articoli).values(ARTICOLI);

  const [pv25, pv26] = (
    await tx
      .insert(t.preventivi)
      .values([
        { codice: "PV-2026-025", clienteId: delta, trattativaId: ufficio, responsabileId: comm, titolo: "2 PC Ufficio + Periferiche", stato: "Accettato", creatoIl: alle("2026-12-09T10:30") },
        { codice: "PV-2026-026", clienteId: rossi, trattativaId: cad, responsabileId: comm, titolo: "Setup 3 Workstation CAD Custom", stato: "In approvazione CEO", motivoCeo: "Sconto commerciale 12% su ordine da 3 postazioni complete (soglia standard 8%).", creatoIl: alle("2026-12-11T15:30") },
      ])
      .returning()
  ).map((p) => p.id);

  const righe = (preventivoId: number, voci: [string, number, number][]) =>
    voci.map(([codice, qty, sconto]) => {
      const a = articolo(codice);
      return { preventivoId, articoloCodice: codice, descrizione: a.nome, prezzo: a.prezzo, costo: a.costo, qty, sconto };
    });
  await tx.insert(t.preventivoRighe).values([
    ...righe(pv26, [["CPU-I7-14", 3, 12], ["RAM-32-D5", 6, 12], ["SSD-NV-2T", 3, 10], ["GPU-4070S", 3, 12], ["PSU-850G", 3, 10], ["CASE-PRO", 3, 10], ["MON-27Q", 6, 12], ["LIC-W11P", 3, 5], ["SRV-BUILD", 3, 0]]),
    ...righe(pv25, [["CPU-I7-14", 2, 5], ["RAM-32-D5", 2, 5], ["SSD-NV-2T", 2, 5], ["CASE-PRO", 2, 0], ["PSU-850G", 2, 0], ["KEY-MECH", 2, 5], ["LIC-W11P", 2, 0], ["SRV-BUILD", 2, 0]]),
  ]);

  const [oc410, oc411] = (
    await tx
      .insert(t.ordini)
      .values([
        { codice: "OC-410", clienteId: creator, titolo: "Upgrade GPU + Alimentatore su PC esistente", creatoIl: alle("2026-12-12T08:45") },
        { codice: "OC-411", preventivoId: pv25, clienteId: delta, titolo: "2 PC Ufficio + Periferiche (Setup Custom)", stato: "In assemblaggio", tecnicoId: tec1, prelevatoIl: alle("2026-12-10T14:15"), noteTecniche: "Case e CPU già montati. In attesa verifica alimentatori e test termico.", creatoIl: alle("2026-12-10T09:30") },
      ])
      .returning()
  ).map((o) => o.id);

  const rigaOrdine = (ordineId: number, codice: string, qty: number, pronto = false, seriali = "") => ({
    ordineId, articoloCodice: codice, descrizione: articolo(codice).nome, qty, pronto, seriali,
  });
  await tx.insert(t.ordineRighe).values([
    rigaOrdine(oc411, "CPU-I7-14", 2, true, "SN-CPU-8841, SN-CPU-8842"),
    rigaOrdine(oc411, "RAM-32-D5", 2, true, "LOT-DDR5-221"),
    rigaOrdine(oc411, "SSD-NV-2T", 2, true, "SN-SSD-9901, SN-SSD-9902"),
    rigaOrdine(oc411, "PSU-850G", 2),
    rigaOrdine(oc411, "CASE-PRO", 2, true, "CH-019, CH-020"),
    rigaOrdine(oc411, "KEY-MECH", 2, true),
    rigaOrdine(oc411, "LIC-W11P", 2),
    rigaOrdine(oc411, "SRV-BUILD", 2),
    rigaOrdine(oc410, "GPU-4070S", 1),
    rigaOrdine(oc410, "PSU-850G", 1),
    rigaOrdine(oc410, "SRV-BUILD", 1),
  ]);

  await tx.insert(t.richiesteModifica).values({
    codice: "MOD-003", ordineId: oc411, richiedenteId: tec1,
    oggetto: "Sostituzione PSU da 850W a 1000W per futura espansione richiesta dal cliente",
    impatto: "€ +45,00 (cambio componente su entrambi i PC: +90 € totali)",
    creatoIl: alle("2026-12-11T17:10"),
  });

  const [bolla] = await tx
    .insert(t.ddt)
    .values({ numero: "DDT-2026-0088", data: "2026-12-08", destinatario: "Studio Legale Ferri", indirizzo: "Viale Matteotti 8, Firenze", corriere: "BRT", tracking: "058012349910", colli: 2, peso: 14.5 })
    .returning();
  await tx.insert(t.ddtRighe).values([
    { ddtId: bolla.id, descrizione: 'Monitor Dell 27" QHD IPS', qty: 4 },
    { ddtId: bolla.id, descrizione: "Kit Tastiera Meccanica + Mouse Pro", qty: 4 },
  ]);

  await tx.insert(t.storico).values([
    { clienteId: rossi, testo: "Inviata brochure workstation CAD", autore: "M. Bianchi", creatoIl: alle("2026-12-08T10:20") },
    { preventivoId: pv26, testo: "Creato preventivo da M. Bianchi", autore: "M. Bianchi", creatoIl: alle("2026-12-11T15:30") },
    { preventivoId: pv26, testo: "Inviato al CEO per autorizzazione sconto 12%", autore: "M. Bianchi", creatoIl: alle("2026-12-11T16:00") },
    { preventivoId: pv25, testo: "Approvato e inviato al cliente via email", autore: "M. Bianchi", creatoIl: alle("2026-12-09T11:00") },
    { preventivoId: pv25, testo: "Accettato dal cliente · Generato ordine OC-411", autore: "M. Bianchi", creatoIl: alle("2026-12-10T09:15") },
    { ordineId: oc411, testo: "Ordine generato da preventivo PV-2026-025", autore: "Sistema", creatoIl: alle("2026-12-10T09:30") },
    { ordineId: oc411, testo: "Pezzi prelevati e ordine assegnato a L. Marini", autore: "G. Russo", creatoIl: alle("2026-12-10T14:15") },
    { ordineId: oc411, testo: "Avviato assemblaggio in laboratorio", autore: "L. Marini", creatoIl: alle("2026-12-11T09:00") },
    { ordineId: oc410, testo: "Ordine confermato dal cliente, in attesa preparazione magazzino", autore: "M. Bianchi", creatoIl: alle("2026-12-12T08:45") },
  ]);

  await tx.insert(t.eventi).values([
    { data: "2026-12-12", ora: "11:00", titolo: "Call chiusura preventivo Studio Rossi", tipo: "Appuntamento", staffId: comm, clienteId: rossi },
    { data: "2026-12-12", ora: "15:30", titolo: "Consegna parziale periferiche", tipo: "Consegna", staffId: mag, clienteId: legale },
    { data: "2026-12-14", ora: "09:30", titolo: "Installazione 2 PC in sede", tipo: "Installazione", staffId: tec1, clienteId: delta },
    { data: "2026-12-16", ora: "09:00", titolo: "Scadenza invio cedolini al commercialista", tipo: "Amministrazione", staffId: amm },
  ]);

  await tx.insert(t.permessi).values([
    { codice: "PM-012", staffId: mag, tipo: "Permesso (2 ore)", dal: "2026-12-05", al: "2026-12-05", motivo: "Commissioni personali", stato: "Approvato" },
    { codice: "PM-013", staffId: comm, tipo: "Ferie (più giorni)", dal: "2026-12-23", al: "2026-12-24", motivo: "Ferie natalizie", stato: "Approvato" },
    { codice: "PM-014", staffId: tec1, tipo: "Permesso (4 ore)", dal: "2026-12-18", al: "2026-12-18", motivo: "Visita medica specialistica" },
  ]);

  const busta = (staffId: number, cognome: string, netto: number, letta: boolean) => ({
    staffId, mese: "2026-11-01", netto, file: `Cedolino_Nov2026_${cognome}.pdf`, pubblicataIl: "2026-12-05", lettaIl: letta ? alle("2026-12-07T09:00") : null,
  });
  await tx.insert(t.bustePaga).values([
    busta(tec1, "Marini", 1840, false), busta(comm, "Bianchi", 2120, true), busta(mag, "Russo", 1710, true),
    busta(amm, "Conti", 1890, true), busta(tec2, "Ferri", 1680, false),
  ]);

  await tx.insert(t.documenti).values([
    { titolo: "Regolamento Aziendale e Sicurezza Laboratorio 2026", tipo: "Comune", data: "2026-01-15" },
    { titolo: "Modello CU 2025 (Certificazione Unica)", tipo: "Personale", data: "2026-03-10" },
    { titolo: "Manuale Procedure Assemblaggio & Test", tipo: "Tecnico", data: "2026-06-01" },
  ]);

  const [soglie, inventario] = (
    await tx
      .insert(t.comunicazioni)
      .values([
        { titolo: "Nuove soglie sconti per setup workstation B2B", testo: "Gli sconti superiori all'8% su configurazioni complete richiedono l'approvazione del CEO direttamente da gestionale.", autoreId: ceo, creatoIl: alle("2026-12-04T09:00") },
        { titolo: "Chiusura inventario di fine anno: 29-30 Dicembre", testo: "Si ricorda a tutto il team che il 29 e 30 dicembre effettueremo il conteggio fisico di fine anno in magazzino.", autoreId: amm, creatoIl: alle("2026-12-10T09:00") },
      ])
      .returning()
  ).map((c) => c.id);
  await tx.insert(t.comunicazioniLetture).values([
    { comunicazioneId: soglie, staffId: ceo }, { comunicazioneId: soglie, staffId: comm }, { comunicazioneId: inventario, staffId: amm },
  ]);

  await tx.insert(t.commercialistaLog).values([
    { data: "2026-12-01", direzione: "Inviato", oggetto: "Report presenze, permessi e straordinari Novembre 2026 (.xlsx)" },
    { data: "2026-12-05", direzione: "Ricevuto", oggetto: "Pacchetto Cedolini Novembre 2026 (6 PDF caricati nei profili)" },
  ]);

  await tx.insert(t.notifiche).values([
    { staffId: ceo, testo: "Preventivo PV-2026-026 richiede autorizzazione (sconto 12%)", href: "/approvazioni" },
    { staffId: ceo, testo: "Tecnico L. Marini ha richiesto modifica su OC-411", href: "/approvazioni" },
    { staffId: amm, testo: "Nuova richiesta permesso da L. Marini (18/12)", href: "/hr" },
    { staffId: mag, testo: "Ordine OC-410 da preparare e assegnare a un tecnico", href: "/ordini/OC-410" },
  ]);

  await tx.insert(t.contatori).values([
    { chiave: "CL", valore: 104 }, { chiave: "PV-2026", valore: 26 }, { chiave: "OC", valore: 411 },
    { chiave: "DDT-2026", valore: 88 }, { chiave: "MOD", valore: 3 }, { chiave: "PM", valore: 14 },
  ]);
});

console.log(`Dati demo caricati sul branch "${branch}".`);
await pool.end();
