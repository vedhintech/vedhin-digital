import type { Env } from "../types";
import { hmac } from "./auth";
import { secretOf } from "./secret";

/** Secret key in a buyer's order link (/s/:slug/order/:n?k=...). Without it nobody can open someone else's order. */
export async function trackKey(env: Env, shopId: string, number: number): Promise<string> {
  return (await hmac(secretOf(env), `order:${shopId}:${number}`)).slice(0, 24);
}
