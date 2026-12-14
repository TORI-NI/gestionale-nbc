import { mese, oggi } from "@/lib/formato";
import { pubblicaBusta } from "@/server/aziendale";
import { FinestraModulo } from "./azioni";
import { Campo, Scelta } from "./ui";

export const CaricaBusta = ({ persone, bottone, classe }: { persone: { id: number; nome: string }[]; bottone: string; classe?: string }) => (
  <FinestraModulo titolo="Carica busta paga" bottone={bottone} classe={classe} azione={pubblicaBusta} invia="Pubblica nel profilo dipendente">
    <div className="grid g2">
      <Campo etichetta="Dipendente">
        <Scelta name="staffId" voci={persone.map((p) => ({ valore: p.id, testo: p.nome }))} />
      </Campo>
      <Campo etichetta="Mensilità">
        <input className="in" type="month" name="mese" required defaultValue={oggi().slice(0, 7)} />
      </Campo>
      <Campo etichetta="Netto in busta €">
        <input className="in" type="number" name="netto" min="0" step="0.01" required />
      </Campo>
      <Campo etichetta="Nome file PDF" aiuto="In questa versione si registra solo il nome, non il file">
        <input className="in" name="file" required defaultValue={`Cedolino_${mese(oggi()).replace(" ", "")}.pdf`} />
      </Campo>
    </div>
  </FinestraModulo>
);
