/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // build autonoma per un host Node sempre attivo: .next/standalone/server.js (vedi DEPLOY.md)
  output: 'standalone',
};
export default nextConfig;
