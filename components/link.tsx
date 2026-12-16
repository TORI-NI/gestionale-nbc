import NextLink from "next/link";
import type { ComponentProps } from "react";

/**
 * Collegamento interno da usare al posto di `next/link`: non scarica in anticipo la pagina a cui porta.
 * Con il caricamento anticipato ogni pagina aperta chiedeva al Worker tutti i link in vista, una ventina,
 * e lo rifaceva a ogni aggiornamento automatico: abbastanza da superare il limite di CPU di Cloudflare.
 */
export const Link = (props: ComponentProps<typeof NextLink>) => <NextLink prefetch={false} {...props} />;
