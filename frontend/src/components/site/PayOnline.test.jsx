import { act, StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { api } from "../../lib/api";
import { PayOnline } from "./PayOnline";

jest.mock("../../lib/api", () => ({ api: { get: jest.fn(), post: jest.fn() }, errMsg: () => "Please retry" }));
jest.mock("../../context/LangContext", () => ({ useLang: () => ({ t: s => s }) }));

const order = { order_number: "TEST-42", total_paise: 24000, fulfilment_type: "pickup" };
const proof = { razorpay_order_id: "rp-order", razorpay_payment_id: "rp-payment", razorpay_signature: "test-signature" };
let root, container, options, opened, changed, consumed;
async function render(autoStart = true) {
  await act(async () => root.render(<StrictMode><PayOnline o={order} autoStart={autoStart} onAutoStart={consumed} onChange={changed} /></StrictMode>));
}
beforeEach(() => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  sessionStorage.clear();
  jest.clearAllMocks();
  container = document.createElement("div");
  root = createRoot(container);
  opened = jest.fn();
  changed = jest.fn();
  consumed = jest.fn();
  window.Razorpay = function (config) { options = config; this.open = opened; this.on = jest.fn(); };
  api.get.mockResolvedValue({ data: {} });
  api.post.mockResolvedValue({ data: { amount: 24000, currency: "INR" } });
});
afterEach(() => { act(() => root.unmount()); delete window.Razorpay; });

test("opens once and waits for server verification without offering another payment", async () => {
  await render();
  expect(opened).toHaveBeenCalledTimes(1);
  expect(consumed).toHaveBeenCalledTimes(1);
  expect(container.querySelector("button")).toBeNull();
  let finish;
  api.post.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
  await act(async () => { options.handler(proof); options.modal.ondismiss(); });
  expect(container.textContent).toContain("Confirming your payment");
  expect(container.querySelector("button")).toBeNull();
  expect(changed).not.toHaveBeenCalled();
  const paid = { ...order, payment_status: "paid" };
  await act(async () => finish({ data: paid }));
  expect(changed).toHaveBeenCalledWith(paid);
});

test("dismissal leaves the same order ready for an explicit retry", async () => {
  await render();
  await act(async () => options.modal.ondismiss());
  await render(false);
  expect(opened).toHaveBeenCalledTimes(1);
  await act(async () => container.querySelector('[data-testid="pay-online-button"]').click());
  expect(opened).toHaveBeenCalledTimes(2);
  expect(api.post.mock.calls.map(call => call[1].order_number)).toEqual([order.order_number, order.order_number]);
});

test("restores unfinished verification after refresh without opening Razorpay", async () => {
  sessionStorage.setItem("icepops_verifying_" + order.order_number, JSON.stringify(proof));
  api.post.mockResolvedValue({ data: { ...order, payment_status: "paid" } });
  await render(false);
  expect(opened).not.toHaveBeenCalled();
  expect(changed).toHaveBeenCalledWith(expect.objectContaining({ payment_status: "paid" }));
  expect(api.post.mock.calls.every(call => call[0] === "/payments/razorpay/verify")).toBe(true);
});
