// Cuántas unidades quedan para varios contadores a la vez (servidor).
// Los de stock del ERP se piden en una sola consulta; los de ventas, de a 4.
import "server-only";
import { MagentoError } from "./magento";
import { getSourceItemsMany } from "./stock";
import { countSoldUnits } from "./stockSales";
import { remainingUnits } from "./stockDiagnosis";
import type { StockWidget } from "./stockWidgets";

export type QuedanResult = { quedan: number } | { error: string };

const errMsg = (e: unknown) => (e instanceof MagentoError ? e.message : "Error consultando Magento");

/** `token`: el de la tienda (MAGENTO_TOKEN) o, sin pasarlo, el del usuario conectado. */
export async function remainingFor(widgets: StockWidget[], token?: string): Promise<Map<string, QuedanResult>> {
  const out = new Map<string, QuedanResult>();
  const byOrders = widgets.filter((w) => w.mode === "orders" && w.since);
  const bySources = widgets.filter((w) => !(w.mode === "orders" && w.since));

  const sourcesTask = bySources.length
    ? getSourceItemsMany(bySources.map((w) => w.sku), token).then(
        (r) => bySources.forEach((w) => out.set(w.sku, { quedan: remainingUnits(r[w.sku] ?? [], w.sources) })),
        (e) => bySources.forEach((w) => out.set(w.sku, { error: errMsg(e) })),
      )
    : Promise.resolve();

  const ordersTask = (async () => {
    for (let i = 0; i < byOrders.length; i += 4) {
      await Promise.all(
        byOrders.slice(i, i + 4).map((w) =>
          countSoldUnits(w.sku, w.since!, w.statuses, token).then(
            (r) => out.set(w.sku, { quedan: Math.max(0, w.initial - r.units) }),
            (e) => out.set(w.sku, { error: errMsg(e) }),
          ),
        ),
      );
    }
  })();

  await Promise.all([sourcesTask, ordersTask]);
  return out;
}
