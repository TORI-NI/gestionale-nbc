"use client";
import { useState } from "react";
import { CODICI_MAGAZZINO, type CodiceMagazzino, nomeMagazzino } from "@/lib/dominio";
import { trasferimentoProposto } from "@/lib/magazzini";
import { trasferisciPezzi } from "@/server/trasferimenti";
import { FinestraModulo } from "./azioni";
import { Campo, Scelta, Sezione } from "./ui";

type Giacenze = ReadonlyMap<CodiceMagazzino, number>;
type Proposta = NonNullable<ReturnType<typeof trasferimentoProposto>>;

function CampiTrasferimento({ giacenze, proposta }: { giacenze: Giacenze; proposta: Proposta }) {
  const [da, setDa] = useState<CodiceMagazzino>(proposta.da);
  const [a, setA] = useState<CodiceMagazzino>(proposta.a);
  const pezzi = (m: CodiceMagazzino) => giacenze.get(m) ?? 0;
  const cambiaDa = (m: CodiceMagazzino) => {
    setDa(m);
    if (m === a) setA(CODICI_MAGAZZINO.find((c) => c !== m)!);
  };
  return (
    <>
      <Sezione titolo="Percorso" nota="Il totale in azienda non cambia">
        <Campo etichetta="Da *">
          <select className="in" name="da" required value={da} onChange={(e) => cambiaDa(e.target.value as CodiceMagazzino)}>
            {CODICI_MAGAZZINO.map((m) => (
              <option key={m} value={m} disabled={pezzi(m) <= 0}>
                {nomeMagazzino(m)} · {pezzi(m)} pz
              </option>
            ))}
          </select>
        </Campo>
        <Campo etichetta="A *">
          <Scelta name="a" required value={a} onChange={(e) => setA(e.target.value as CodiceMagazzino)} voci={CODICI_MAGAZZINO.filter((m) => m !== da).map((m) => ({ valore: m, testo: `${nomeMagazzino(m)} · ${pezzi(m)} pz` }))} />
        </Campo>
      </Sezione>
      <Sezione titolo="Pezzi">
        <Campo etichetta="Quantità *" aiuto={`Al massimo ${pezzi(da)} pz`}>
          <input className="in" type="number" name="qty" min="1" max={pezzi(da)} required defaultValue={proposta.qty} />
        </Campo>
        <Campo etichetta="Per l'ordine" aiuto="Facoltativo, es. OC-410: i pezzi aspettano lì il prelievo">
          <input className="in" name="ordine" maxLength={20} />
        </Campo>
      </Sezione>
    </>
  );
}

/** Sposta pezzi di un articolo tra due magazzini; non compare se non ce ne sono da nessuna parte. */
export function Trasferisci({ articolo, giacenze, qui, mancano = 0, classe = "btn sm" }: { articolo: { codice: string; nome: string }; giacenze: Giacenze; qui: CodiceMagazzino; mancano?: number; classe?: string }) {
  const proposta = trasferimentoProposto(giacenze, qui, mancano);
  if (!proposta) return null;
  return (
    <FinestraModulo titolo="Trasferisci pezzi" sotto={`${articolo.codice} · ${articolo.nome}`} bottone="Trasferisci" nomeAccessibile={`Trasferisci ${articolo.nome}`} classe={classe} azione={trasferisciPezzi} dati={{ codice: articolo.codice }} invia="Trasferisci">
      <CampiTrasferimento giacenze={giacenze} proposta={proposta} />
    </FinestraModulo>
  );
}
