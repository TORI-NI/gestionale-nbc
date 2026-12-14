import './globals.css';

export const metadata = {
  title: 'Gestionale Bitrova Demo S.r.l.',
  description: 'Gestionale Bitrova Demo S.r.l.: clienti, preventivi, ordini, magazzini, spedizioni e centralino AI',
};
export const viewport = { width: 'device-width', initialScale: 1 };

export default function RootLayout({ children }) {
  return (
    <html lang="it" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Space+Grotesk:wght@500;600;700&display=swap" rel="stylesheet" />
      </head>
      <body>{children}</body>
    </html>
  );
}
