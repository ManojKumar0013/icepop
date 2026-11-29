import asyncio
import logging
import os
import re

import razorpay
from fastapi import HTTPException

from core.config import RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET
from core.models import Order, OrderStatusHistory, Payment

logger = logging.getLogger(__name__)

OFFLINE_METHODS = {"pay_on_delivery": "delivery", "pay_at_pickup": "pickup"}


def rzp_keys() -> tuple[str, str | None]:
    # Keys come only from the environment (core.config validates them in production).
    key_id = (os.environ.get("RAZORPAY_KEY_ID") or RAZORPAY_KEY_ID or "").strip()
    key_secret = (os.environ.get("RAZORPAY_KEY_SECRET") or RAZORPAY_KEY_SECRET or "").strip()
    return key_id, key_secret


def online_ready() -> bool:
    key_id, secret = rzp_keys()
    return bool(re.fullmatch(r"rzp_(test|live)_[A-Za-z0-9]+", key_id) and secret
                and not secret.upper().startswith(("YOUR_", "REPLACE", "PLACEHOLDER")))


def rzp():
    if not online_ready():
        raise HTTPException(status_code=503, detail="Online payment is unavailable. Please choose an offline method.")
    return razorpay.Client(auth=rzp_keys())


async def rzp_call(fn, *args):
    try:
        return await asyncio.to_thread(fn, *args)
    except razorpay.errors.BadRequestError as e:
        raise HTTPException(status_code=400, detail=f"Payment provider: {e}")
    except (razorpay.errors.ServerError, razorpay.errors.GatewayError, OSError):
        raise HTTPException(status_code=502, detail="The payment provider is not responding. Please try again in a minute.")


class PaymentService:
    """Single entry point for payments: offline (cash/UPI at shop) and Razorpay online."""

    @staticmethod
    def validate_method(methods: list, code: str, fulfilment_type: str) -> None:
        if code == "wallet":
            return
        m = next((x for x in methods if x.get("code") == code), None)
        if not m or not m.get("enabled"):
            raise HTTPException(status_code=400, detail="This payment method is not available.")
        if code in OFFLINE_METHODS and OFFLINE_METHODS[code] != fulfilment_type:
            raise HTTPException(status_code=400, detail="This payment method doesn't match your pickup/delivery choice.")
        if code == "online" and not online_ready():
            raise HTTPException(status_code=503, detail="Online payment isn't available right now. Please choose pay on delivery or pickup.")

    @staticmethod
    def create_pending(order: Order) -> Payment:
        if order.payment_method == "wallet":
            return Payment(order_id=order.id, provider="wallet", method="wallet",
                           amount_paise=order.total_paise, status="paid", details={"paid_from_wallet": True})
        provider = "razorpay" if order.payment_method == "online" else "offline"
        return Payment(order_id=order.id, provider=provider, method=order.payment_method,
                       amount_paise=order.total_paise, status="pending", details={})

    @staticmethod
    def record_offline_collection(payment: Payment, admin_id: int, note: str | None) -> None:
        payment.status = "paid"
        payment.details = {**(payment.details or {}), "collected_by_admin": admin_id, "note": note or ""}

    @staticmethod
    def validate_capture(payment: Payment, rp: dict) -> None:
        if (rp.get("status") != "captured" or rp.get("currency") != "INR"
                or rp.get("order_id") != payment.provider_order_id
                or rp.get("amount") != payment.amount_paise or not rp.get("id")):
            raise HTTPException(status_code=400, detail="Payment details do not match this order.")

    @staticmethod
    def apply_captured(order: Order, payment: Payment, rp: dict) -> bool:
        PaymentService.validate_capture(payment, rp)
        if payment.provider_payment_id == rp["id"]:
            return False
        if payment.provider_payment_id or payment.status in ("paid", "refunded"):
            raise HTTPException(status_code=409, detail="A different payment was already recorded.")
        payment.provider, payment.status, payment.provider_payment_id = "razorpay", "paid", rp["id"]
        payment.method = rp.get("method") or "online"
        payment.details = {**(payment.details or {}), "rzp_method": rp.get("method"), "bank": rp.get("bank"),
                           "wallet": rp.get("wallet"), "card_network": (rp.get("card") or {}).get("network"),
                           "last_error": None}
        order.payment_method, order.payment_status = "online", "paid"
        return True

    @staticmethod
    async def refund_online(order: Order, payment: Payment | None, actor_id: int | None, db) -> bool:
        """Start an automatic Razorpay refund for a paid online order and move it to Refund pending."""
        if not payment or payment.provider != "razorpay" or payment.status != "paid" or not payment.provider_payment_id:
            return False
        rf = await rzp_call(rzp().payment.refund, payment.provider_payment_id,
                            {"amount": payment.amount_paise, "speed": "normal", "notes": {"order_number": order.order_number}})
        payment.details = {**(payment.details or {}), "refund_id": rf.get("id"), "refund_status": rf.get("status")}
        previous = order.status
        order.status = "refund_pending"
        db.add(OrderStatusHistory(order_id=order.id, from_status=previous, to_status="refund_pending",
                                  note=f"Automatic refund started ({rf.get('id')})", actor_user_id=actor_id))
        return True
