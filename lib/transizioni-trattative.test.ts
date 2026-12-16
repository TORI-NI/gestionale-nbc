import { describe, expect, it } from "vitest";
import { FASI, STATI_PREVENTIVO, type StatoPreventivo, bloccoFase, faseDopoPreventivo, transizioneTrattativaConsentita } from "./dominio";

describe("transizioni trattative", () => {
  it("blocca ogni cambio di fase delle trattative concluse", () => {
    for (const da of ["vinta", "persa"]) {
      for (const { id } of FASI) {
        expect(transizioneTrattativaConsentita(da, id)).toBe(da === id);
      }
    }
  });
  it("mantiene le transizioni delle trattative aperte", () => {
    for (const da of ["contatto", "valutazione", "preventivo"]) {
      for (const { id } of FASI) {
        expect(transizioneTrattativaConsentita(da, id)).toBe(true);
      }
    }
  });
  it("rifiuta fasi sconosciute", () => {
    expect(transizioneTrattativaConsentita("ignota", "vinta")).toBe(false);
    expect(transizioneTrattativaConsentita("contatto", "ignota")).toBe(false);
  });
});

describe("fase della trattativa dopo il suo preventivo", () => {
  it("l'invio porta avanti a «Preventivo inviato», mai indietro", () => {
    expect(faseDopoPreventivo("contatto", "inviato")).toBe("preventivo");
    expect(faseDopoPreventivo("valutazione", "inviato")).toBe("preventivo");
    expect(faseDopoPreventivo("preventivo", "inviato")).toBeNull();
  });
  it("l'accettazione chiude la trattativa come vinta", () => {
    for (const da of ["contatto", "valutazione", "preventivo"]) expect(faseDopoPreventivo(da, "accettato")).toBe("vinta");
    // #105: il no del cliente chiude la trattativa solo se non restano altri preventivi in corso
    expect(faseDopoPreventivo("preventivo", "rifiutato")).toBe("persa");
    expect(faseDopoPreventivo("preventivo", "rifiutato", true)).toBeNull();
    expect(faseDopoPreventivo("vinta", "rifiutato")).toBeNull();
  });
  it("non tocca le trattative già concluse", () => {
    for (const da of ["vinta", "persa"]) {
      expect(faseDopoPreventivo(da, "inviato")).toBeNull();
      expect(faseDopoPreventivo(da, "accettato")).toBeNull();
    }
  });
});

describe("controllo sui preventivi collegati", () => {
  const pv = (stato: StatoPreventivo) => ({ codice: "PV-1", stato });
  /** Stati del preventivo con cui una trattativa aperta può passare a quella fase. */
  const ammessi = (a: string) => STATI_PREVENTIVO.filter((stato) => bloccoFase("valutazione", a, [pv(stato)]) === null);

  it("«Preventivo inviato» solo con un preventivo inviato, «Vinta» solo con uno accettato", () => {
    expect(ammessi("preventivo")).toEqual(["Inviato"]);
    expect(ammessi("vinta")).toEqual(["Accettato"]);
  });
  it("con un preventivo accettato resta solo «Vinta»", () => {
    for (const a of ["contatto", "preventivo", "persa"]) expect(bloccoFase("valutazione", a, [pv("Accettato")])).toContain("ha già accettato PV-1");
  });
  it("tornare indietro o perdere la trattativa è sempre possibile finché il cliente non accetta", () => {
    const aperti = STATI_PREVENTIVO.filter((s) => s !== "Accettato");
    expect(ammessi("contatto")).toEqual(aperti);
    expect(ammessi("persa")).toEqual(aperti);
  });
  it("senza preventivo si può vincere o perdere, ma non dire che il preventivo è inviato", () => {
    expect(bloccoFase("valutazione", "preventivo", [])).toContain("Nessun preventivo collegato");
    for (const a of ["contatto", "vinta", "persa"]) expect(bloccoFase("valutazione", a, [])).toBeNull();
  });
  it("chi non cambia fase non viene mai fermato; una conclusa non si sposta", () => {
    for (const { id } of FASI) expect(bloccoFase(id, id, [pv("Bozza")])).toBeNull();
    expect(bloccoFase("vinta", "persa", [])).toBe("Una trattativa conclusa non può essere spostata.");
  });
  it("con più preventivi basta che uno sia inviato, o che uno sia accettato", () => {
    const [bozza, inviato, accettato] = (["Bozza", "Inviato", "Accettato"] as const).map((stato, i) => ({ codice: `PV-${i}`, stato }));
    expect(bloccoFase("valutazione", "preventivo", [bozza, inviato])).toBeNull();
    expect(bloccoFase("valutazione", "preventivo", [bozza, bozza])).toContain("Nessuno dei preventivi collegati è stato inviato");
    expect(bloccoFase("preventivo", "vinta", [bozza, inviato])).toContain("non ha ancora accettato nessuno");
    expect(bloccoFase("preventivo", "vinta", [inviato, accettato])).toBeNull();
    expect(bloccoFase("preventivo", "persa", [inviato, accettato])).toContain("ha già accettato PV-2");
  });
  it("un preventivo in archivio non conta più, a meno che il cliente l'abbia accettato", () => {
    const fuori = (stato: StatoPreventivo) => [{ ...pv(stato), archiviato: true }];
    expect(bloccoFase("valutazione", "preventivo", fuori("Inviato"))).toContain("Nessun preventivo collegato");
    expect(bloccoFase("valutazione", "vinta", fuori("Bozza"))).toBeNull();
    expect(bloccoFase("valutazione", "persa", fuori("Accettato"))).toContain("ha già accettato");
  });
});
