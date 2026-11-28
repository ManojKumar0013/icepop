import { useEffect, useRef, useState } from "react";
import { CheckCircle2, Package, Truck } from "lucide-react";
import "./OrderConfirmation.css";

export function OrderConfirmation({ order, justPlaced, lang }) {
  const [show, setShow] = useState(false);
  const sawPending = useRef(false);
  const eligible = ["online", "wallet"].includes(order.payment_method)
    && !["cancelled", "refund_pending", "refunded"].includes(order.status);
  const paid = order.payment_status === "paid";

  useEffect(() => {
    if (!eligible) return;
    if (!paid) {
      if (order.payment_status === "pending") sawPending.current = true;
      return;
    }
    if (!justPlaced && !sawPending.current) return;
    const key = `icepops_confirmation_seen_${order.order_number}`;
    try {
      if (sessionStorage.getItem(key)) return;
      sessionStorage.setItem(key, "1");
    } catch { /* The confirmation still works with browser storage disabled. */ }
    setShow(true);
  }, [eligible, paid, justPlaced, order.order_number, order.payment_status]);

  if (!eligible || !paid || !show) return null;

  return (
    <div role="status" className="ice-confirm" data-testid="verified-order-confirmation">
      <div aria-hidden="true" className="ice-confirm__scene">
        <span className="ice-confirm__road" />
        <Package className="ice-confirm__parcel" size={20} />
        <Truck className="ice-confirm__truck" size={48} strokeWidth={1.7} />
      </div>
      <span className="ice-confirm__result">
        <CheckCircle2 aria-hidden="true" size={24} />
        {lang === "te" ? "చెల్లింపు విజయవంతం · ఆర్డర్ నమోదైంది" : "Payment verified · Order placed"}
      </span>
    </div>
  );
}
