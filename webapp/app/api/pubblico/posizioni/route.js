/* GET /api/pubblico/posizioni → posizioni aperte da mostrare sul sito vetrina.
   Sono informazioni pubbliche: lettura libera; i browser di altri siti le leggono solo se il dominio è in SITO_ORIGINI (CORS). */
import { json, opzioni } from '@/lib/pubblico';
import { listPosizioni } from '@/lib/lavoro';

export const OPTIONS = opzioni;
export async function GET(req) {
  const posizioni = (await listPosizioni()).map(({ id, titolo, sede, tipo, descrizione, requisiti }) => ({ id, titolo, sede, tipo, descrizione, requisiti }));
  return json(req, { posizioni });
}
