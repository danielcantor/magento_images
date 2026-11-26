// Endpoint PÚBLICO: todo lo que necesita el script de la tienda en una sola respuesta
// (contadores activos con sus unidades, texto y cupón). Reemplaza a stock-active + un
// pedido por producto: cada visitante hace como mucho un pedido cada BROWSER_TTL segundos.
import { NextResponse } from "next/server";
import { getProductIds } from "@/lib/stock";
import { remainingFor } from "@/lib/stockQuedan";
import { widgetVisibility } from "@/lib/stockVisibility";
import { listWidgets } from "@/lib/stockWidgets";

export const dynamic = "force-dynamic";

const CORS = { "Access-Control-Allow-Origin": process.env.STOCK_WIDGET_ORIGIN || "*", Vary: "Origin" };

/** El navegador reutiliza la respuesta 5 min (no vuelve a pedirla al cambiar de página). */
const BROWSER_TTL = 300;
/** La CDN de Vercel la guarda 2 min y la sirve vieja mientras la renueva: Magento recibe ~1 consulta cada 2 min. */
const CDN_TTL = 120;

export interface StockDataItem {
  sku: string;
  id: number | null;
  quedan: number;
  inicial: number;
  texto: string;
  visible: boolean;
  cupon?: string;
  cuponTexto?: string;
}

export async function GET() {
  const token = process.env.MAGENTO_TOKEN;
  try {
    const active = (await listWidgets({ cached: true })).filter((w) => w.enabled);
    const [remaining, ids] = await Promise.all([
      active.length && token ? remainingFor(active, token) : new Map(),
      active.length && token ? getProductIds(active.map((w) => w.sku), token).catch(() => ({}) as Record<string, number>) : {},
    ]);
    const items: StockDataItem[] = [];
    for (const w of active) {
      const r = remaining.get(w.sku);
      if (!r || !("quedan" in r)) continue; // sin datos: ese contador no se muestra
      items.push({
        sku: w.sku,
        id: (ids as Record<string, number>)[w.sku] ?? null,
        quedan: r.quedan,
        inicial: w.initial,
        texto: w.text,
        visible: widgetVisibility(r.quedan, w.showAtOrBelow) === "visible",
        ...(w.coupon ? { cupon: w.coupon, cuponTexto: w.couponText } : {}),
      });
    }
    return NextResponse.json(
      { v: 2, items },
      {
        headers: {
          ...CORS,
          "Cache-Control": `public, max-age=${BROWSER_TTL}, s-maxage=${CDN_TTL}, stale-while-revalidate=600, stale-if-error=86400`,
        },
      },
    );
  } catch (e) {
    console.error("stock-data", e);
    return NextResponse.json({ v: 2, items: [] }, { status: 502, headers: { ...CORS, "Cache-Control": "public, max-age=300, s-maxage=300" } });
  }
}
