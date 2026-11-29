import { useEffect, useRef, useState } from "react";
import { CheckCircle2 } from "lucide-react";
import { inr } from "../../lib/format";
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
      <div className="ice-confirm__printer" aria-hidden="true">
        <div className="ice-confirm__machine"><i /></div>
        <div className="ice-confirm__slot">
          <div className="ice-confirm__paper">
            <b>ICEPOPS</b>
            <span>{order.order_number}</span>
            <strong>{inr(order.total_paise)}</strong>
          </div>
        </div>
      </div>
      <div className="ice-confirm__message">
        <span className="ice-confirm__verified"><CheckCircle2 aria-hidden="true" size={17} />{lang === "te" ? "చెల్లింపు విజయవంతం" : "Payment verified"}</span>
        <h2>{lang === "te" ? "ఆర్డర్ నమోదైంది" : "Order placed"}</h2>
        <p>{lang === "te" ? "రసీదు" : "Receipt"} · {order.order_number}</p>
      </div>
      <div className="ice-run" aria-hidden="true">
        <div className="ice-run__lane" />
        <div className="ice-run__parcel" />
        <div className="ice-run__truck">
          <i className="ice-run__door ice-run__door--upper" />
          <i className="ice-run__door ice-run__door--lower" />
          <span className="ice-run__cargo">ICEPOPS</span>
          <span className="ice-run__cab"><i /></span>
          <i className="ice-run__lights" />
        </div>
        <span className="ice-run__finish"><CheckCircle2 size={20} />{lang === "te" ? "ఆర్డర్ నమోదైంది" : "Order placed"}</span>
      </div>
    </div>
  );
}
