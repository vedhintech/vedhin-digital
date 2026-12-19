/**
 * Saving an order: reserves stock line by line (rolled back on any failure), then writes the order, its items and
 * the first event in one batch with the next order number for the shop. Used by the shop checkout and by the
 * seller's "new order" form (orders that come in on Instagram DM, WhatsApp or by phone).
 */
import type { Env } from "../types";
import { newId } from "./id";

export interface OrderLine { id: string | null; name: string; qty: number; price: number }
export interface Buyer { name: string; phone: string; address: string; pincode: string; city: string }
export type SaveResult = { ok: true; id: string; number: number; total: number } | { ok: false; error: "stock" | "failed" };

export async function saveOrder(env: Env, shopId: string, buyer: Buyer, lines: OrderLine[], method: "upi_manual" | "cod", source: "site" | "seller"): Promise<SaveResult> {
  const reserved: { id: string; qty: number }[] = [];
  const release = async () => { for (const x of reserved) await env.DB.prepare("UPDATE products SET stock = stock + ? WHERE id = ? AND shop_id = ?").bind(x.qty, x.id, shopId).run(); };
  for (const l of lines) {
    if (!l.id) continue;
    const r = (await env.DB.prepare("UPDATE products SET stock = stock - ? WHERE id = ? AND shop_id = ? AND stock >= ?").bind(l.qty, l.id, shopId, l.qty).run()) as { meta?: { changes?: number } };
    if ((r.meta?.changes ?? 0) < 1) { await release(); return { ok: false, error: "stock" }; }
    reserved.push({ id: l.id, qty: l.qty });
  }
  const total = lines.reduce((a, l) => a + l.price * l.qty, 0);
  const orderId = newId();
  const now = new Date().toISOString();
  const payStatus = method === "cod" ? "cod" : "pending";
  let number = 0;
  for (let attempt = 0; attempt < 4 && !number; attempt++) {
    try {
      await env.DB.batch([
        env.DB.prepare(
          `INSERT INTO orders (id, shop_id, number, created_at, buyer_name, buyer_phone, address, pincode, city, subtotal, shipping, total, payment_method, payment_status, status, notes)
           VALUES (?,?,(SELECT COALESCE(MAX(number),0)+1 FROM orders WHERE shop_id = ?),?,?,?,?,?,?,?,0,?,?,?,'placed',?)`,
        ).bind(orderId, shopId, shopId, now, buyer.name, buyer.phone, buyer.address, buyer.pincode, buyer.city, total, total, method, payStatus, source === "seller" ? "added by seller" : null),
        ...lines.map((l) => env.DB.prepare("INSERT INTO order_items (id, order_id, shop_id, product_id, name, qty, price) VALUES (?,?,?,?,?,?,?)").bind(newId(), orderId, shopId, l.id, l.name, l.qty, l.price)),
        env.DB.prepare("INSERT INTO order_events (id, order_id, shop_id, at, type, detail) VALUES (?,?,?,?,?,?)").bind(newId(), orderId, shopId, now, "placed", source === "seller" ? `${method} (seller)` : method),
      ]);
      number = (await env.DB.prepare("SELECT number FROM orders WHERE id = ? AND shop_id = ?").bind(orderId, shopId).first<{ number: number }>())?.number ?? 0;
    } catch {
      /* number collision or transient error: the batch rolled back, retry */
    }
  }
  if (!number) { await release(); return { ok: false, error: "failed" }; }
  return { ok: true, id: orderId, number, total };
}
