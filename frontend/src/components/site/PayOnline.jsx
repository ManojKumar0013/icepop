import { useCallback, useEffect, useRef, useState } from "react";
import { CheckCircle2, CreditCard, Landmark, Loader2, Smartphone, Wallet } from "lucide-react";
import { toast } from "sonner";
import { api, errMsg } from "../../lib/api";
import { inr } from "../../lib/format";
import { useLang } from "../../context/LangContext";

const SCRIPT = "https://checkout.razorpay.com/v1/checkout.js";
let scriptPromise;
function loadScript() {
  if (window.Razorpay) return Promise.resolve();
  if (!scriptPromise) {
    scriptPromise = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = SCRIPT;
      const timer = setTimeout(() => finish(false), 15000);
      function finish(ok) {
        clearTimeout(timer);
        script.onload = script.onerror = null;
        if (ok) resolve();
        else {
          script.remove();
          scriptPromise = undefined;
          reject(new Error("load"));
        }
      }
      script.onload = () => finish(Boolean(window.Razorpay));
      script.onerror = () => finish(false);
      document.body.appendChild(script);
    });
  }
  return scriptPromise;
}

export const PaidTick = () => {
  const { t } = useLang();
  return (
  <div data-testid="order-paid-tick" className="rise flex items-center gap-3 rounded-3xl bg-pistachio/15 p-5">
    <CheckCircle2 className="h-10 w-10 shrink-0 text-pistachio" />
    <div><p className="font-display text-lg font-extrabold">{t("Paid")}</p><p className="text-sm text-muted-foreground">{t("Your online payment is confirmed.")}</p></div>
  </div>
  );
};

export const PayOnline = ({ o, autoStart, onChange, onAutoStart, onCancel }) => {
  const verificationKey = "icepops_verifying_" + o.order_number;
  const [response, setResponse] = useState(() => {
    try { return JSON.parse(sessionStorage.getItem(verificationKey)); } catch { return null; }
  });
  const [stage, setStage] = useState(autoStart ? "opening" : "ready");
  const [failed, setFailed] = useState(o.payment_error || "");
  const [walletBalance, setWalletBalance] = useState(0);
  const started = useRef(false);
  const active = useRef(false);
  const mounted = useRef(false);
  const modal = useRef(null);
  const { t } = useLang();
  const busy = stage !== "ready";

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; modal.current?.close?.(); };
  }, []);

  useEffect(() => {
    if (busy || response) return;
    api.get("/giftcards/wallet").then(({ data }) => setWalletBalance(data.wallet_balance_paise || 0)).catch(() => {});
  }, [busy, response]);

  useEffect(() => {
    if (!response) return;
    let disposed = false;
    let timer;
    let delay = 3000;
    async function verify() {
      try {
        const { data } = await api.post("/payments/razorpay/verify", { order_number: o.order_number, ...response }, { timeout: 15000 });
        if (disposed) return;
        if (data.payment_status === "paid") {
          onChange(data);
          return;
        }
      } catch (error) {
        if (disposed) return;
        if (error.response?.status >= 400 && error.response.status < 500 && error.response.status !== 429) {
          setFailed(errMsg(error));
          return; // Order updates still reconcile a later capture.
        }
      }
      timer = setTimeout(verify, delay);
      delay = Math.min(30000, delay * 2);
    }
    Promise.resolve().then(() => { if (!disposed) verify(); });
    return () => { disposed = true; clearTimeout(timer); };
  }, [response, o.order_number, verificationKey, onChange]);

  const pay = useCallback(async () => {
    if (active.current || response) return;
    active.current = true;
    setStage("opening");
    setFailed("");
    try {
      await loadScript();
      if (!mounted.current) return;
      const { data } = await api.post("/payments/razorpay/order", { order_number: o.order_number }, { timeout: 20000 });
      if (!mounted.current) return;
      let submitted = false;
      const rzp = new window.Razorpay({
        key: data.key_id, order_id: data.razorpay_order_id, amount: data.amount, currency: data.currency,
        name: data.name, description: data.description, prefill: data.prefill, theme: { color: "#3D2314" },
        handler: (result) => {
          if (!mounted.current || submitted) return;
          submitted = true;
          const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = result;
          const proof = { razorpay_order_id, razorpay_payment_id, razorpay_signature };
          try { sessionStorage.setItem(verificationKey, JSON.stringify(proof)); } catch { /* Verify in memory. */ }
          setFailed("");
          setResponse(proof);
        },
        modal: { ondismiss: () => {
          if (!mounted.current || submitted) return;
          active.current = false;
          setStage("ready");
        } },
      });
      modal.current = rzp;
      rzp.on("payment.failed", (r) => setFailed(r?.error?.description || "Payment didn't go through."));
      setStage("checkout");
      rzp.open();
    } catch (e) {
      if (!mounted.current) return;
      active.current = false;
      setFailed(e?.message === "load" ? "Couldn't open the payment window. Check your internet and try again." : errMsg(e));
      setStage("ready");
    }
  }, [o.order_number, response, verificationKey]);

  useEffect(() => {
    if (autoStart && !started.current) {
      started.current = true;
      onAutoStart();
      if (!response) pay();
    }
  }, [autoStart, onAutoStart, pay, response]);

  const switchTo = async () => {
    setStage("switching");
    const method = o.fulfilment_type === "delivery" ? "pay_on_delivery" : "pay_at_pickup";
    try {
      const { data } = await api.post("/payments/switch-method", { order_number: o.order_number, payment_method: method });
      toast.success(o.fulfilment_type === "delivery" ? "You'll pay on delivery" : "You'll pay at pickup");
      onChange(data);
    } catch (e) {
      toast.error(errMsg(e));
      setStage("ready");
    }
  };

  if (response || busy) {
    return <section role="status" className="rounded-3xl border border-border bg-white p-8 text-center">
      <Loader2 aria-hidden="true" className="mx-auto mb-4 h-7 w-7 text-strawberry motion-safe:animate-spin" />
      <h1 className="font-display text-2xl font-bold">{t(response ? "Confirming your payment" : stage === "checkout" ? "Complete payment in Razorpay" : stage === "switching" ? "Updating your order" : "Opening secure checkout")}</h1>
      <p className="mt-2 text-sm text-muted-foreground">{o.order_number} · {inr(o.total_paise)}</p>
      {response && <p className="mt-3 text-sm">{t("Your receipt will open automatically.")}</p>}
      {response && failed && <p className="mt-2 text-sm">{failed}</p>}
    </section>;
  }

  return (
    <div data-testid="pay-online-card" className="space-y-4 rounded-3xl border-2 border-choco bg-white p-6">
      <div>
        <h1 className="font-display text-xl font-extrabold">{t("Resume payment")}</h1>
        <p className="mt-1 text-sm">{o.order_number} · {inr(o.total_paise)}</p>
        <p className="mt-1 flex flex-wrap items-center gap-3 text-xs font-semibold text-muted-foreground">
          <span className="flex items-center gap-1"><Smartphone className="h-4 w-4" />UPI</span>
          <span className="flex items-center gap-1"><CreditCard className="h-4 w-4" />Card</span>
          <span className="flex items-center gap-1"><Landmark className="h-4 w-4" />Netbanking</span>
        </p>
      </div>
      {failed && <p data-testid="pay-online-error" className="rounded-2xl bg-mango/15 px-4 py-3 text-sm font-semibold">{t("Payment didn't go through")} — {failed.replace(/^Payment didn't go through\.?\s*/, "") || "please try again."} {t("If your bank shows a debit, refresh the order before retrying.")}</p>}
      
      {walletBalance >= o.total_paise && (
        <button
          type="button"
          data-testid="pay-wallet-button"
          disabled={busy}
          onClick={async () => {
            setStage("switching");
            try {
              const { data } = await api.post("/payments/wallet/pay", { order_number: o.order_number });
              toast.success("Paid with ICEPOPS Wallet!");
              onChange(data);
            } catch (e) {
              toast.error(errMsg(e));
            } finally {
              setStage("ready");
            }
          }}
          className="flex w-full items-center justify-center gap-2 rounded-full bg-emerald-600 py-3.5 font-bold text-white transition-transform hover:-translate-y-0.5 disabled:opacity-60 shadow-sm"
        >
          <Wallet className="h-4 w-4" /> {t("Pay")} {inr(o.total_paise)} {t("from Wallet")} ({inr(walletBalance)} available)
        </button>
      )}

      <button data-testid="pay-online-button" onClick={pay} disabled={busy} className="flex w-full items-center justify-center gap-2 rounded-full bg-strawberry py-4 font-bold text-white transition-transform hover:-translate-y-0.5 disabled:opacity-60">
        {busy && <Loader2 className="h-4 w-4 animate-spin" />}{t("Resume payment")} {inr(o.total_paise)} {t("via Razorpay")}
      </button>
      <button data-testid="pay-online-switch" onClick={switchTo} className="w-full text-center text-sm font-bold text-choco underline-offset-4 hover:underline">
        {t(o.fulfilment_type === "delivery" ? "Pay on delivery instead" : "Pay at pickup instead")}
      </button>
      {o.status === "pending_confirmation" && <button type="button" onClick={onCancel} className="w-full text-center text-sm text-muted-foreground underline">{t("Cancel this order?")}</button>}
    </div>
  );
};
