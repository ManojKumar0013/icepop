import { api, newKey } from "./api";

const hex = (bytes) => Array.from(bytes, b => b.toString(16).padStart(2, "0")).join("");

export async function placeCheckout(payload, userId) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify([userId, payload])));
  const key = "icepops_attempt_" + hex(new Uint8Array(digest));
  const stored = sessionStorage.getItem(key);
  const attempt = stored ? JSON.parse(stored) : {
    id: newKey(), guest: userId ? null : hex(crypto.getRandomValues(new Uint8Array(32))),
  };
  sessionStorage.setItem(key, JSON.stringify(attempt));
  const headers = attempt.guest ? { "X-Guest-Order-Token": attempt.guest } : {};
  const { data } = await api.post("/orders", { ...payload, idempotency_key: attempt.id }, { headers });
  if (attempt.guest) sessionStorage.setItem("icepops_receipt_" + data.order_number, attempt.guest);
  sessionStorage.removeItem(key);
  return data;
}

export function checkoutDestination(order) {
  const path = `/orders/${order.order_number}`;
  return order.payment_method === "online" && order.payment_status !== "paid"
    ? path + "/pay?start=1"
    : path + "?placed=1";
}
