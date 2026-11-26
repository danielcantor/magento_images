import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Las miniaturas vienen del dominio de Magento; usamos <img> normal, sin optimizador.
  images: { unoptimized: true },
  // El script de los contadores se carga en cada página de la tienda: que el navegador lo
  // reutilice 1 hora en vez de volver a pedirlo (cada pedido cuenta en el plan de Vercel).
  async headers() {
    return [
      {
        source: "/stock-widget.js",
        headers: [{ key: "Cache-Control", value: "public, max-age=3600, s-maxage=86400, stale-while-revalidate=86400" }],
      },
    ];
  },
};

export default nextConfig;
