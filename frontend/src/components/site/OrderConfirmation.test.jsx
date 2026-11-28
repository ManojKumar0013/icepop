import { act } from "react";
import { createRoot } from "react-dom/client";
import { OrderConfirmation } from "./OrderConfirmation";

const order = { order_number: "ICE-123", payment_method: "online", status: "pending_confirmation" };
let root;
let container;

beforeEach(() => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  sessionStorage.clear();
  container = document.createElement("div");
  root = createRoot(container);
});

afterEach(() => act(() => root.unmount()));

function renderOrder(paymentStatus, justPlaced, overrides = {}) {
  act(() => root.render(
    <OrderConfirmation order={{ ...order, payment_status: paymentStatus, ...overrides }} justPlaced={justPlaced} />
  ));
}

test("waits for server confirmation, including when retrying an existing order", () => {
  renderOrder("pending", false);
  expect(container.textContent).toBe("");
  renderOrder("paid", false);
  expect(container.textContent).toContain("Order placed");
  renderOrder("paid", false, { status: "cancelled" });
  expect(container.textContent).toBe("");
});

test("a newly placed, verified wallet order celebrates only once per session", () => {
  renderOrder("paid", true, { payment_method: "wallet" });
  expect(container.textContent).toContain("Payment verified");
  act(() => root.render(null));
  renderOrder("paid", true, { payment_method: "wallet" });
  expect(container.textContent).toBe("");
});

test.each([
  ["pending", true, {}], ["failed", true, {}], ["paid", false, {}],
  ["paid", true, { status: "refund_pending" }], ["paid", true, { payment_method: "pay_at_pickup" }],
])("skips unverified, offline, closed or historical orders", (status, placed, overrides) => {
  renderOrder(status, placed, overrides);
  expect(container.textContent).toBe("");
});
