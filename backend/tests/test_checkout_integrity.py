"""Run with unittest discover on an isolated local PostgreSQL database ending in _test."""
import asyncio
import hashlib
import hmac
import json
import os
import secrets
import unittest
from contextlib import ExitStack
from urllib.parse import urlsplit
from unittest.mock import patch

import httpx
from sqlalchemy import select


def sign(secret, message):
    return hmac.new(secret.encode(), message.encode(), hashlib.sha256).hexdigest()


class CheckoutIntegrity(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        url = urlsplit(os.getenv("DATABASE_URL", ""))
        if url.hostname not in ("127.0.0.1", "localhost") or not url.path.endswith("_test"):
            self.skipTest("Requires an isolated local PostgreSQL database ending in _test")
        import server
        from core.db import engine
        stack = ExitStack()
        self.addCleanup(stack.close)
        stack.enter_context(patch.dict(os.environ, RAZORPAY_KEY_ID="rzp_test_fixture",
            RAZORPAY_KEY_SECRET="local-test-secret", RAZORPAY_WEBHOOK_SECRET="local-webhook"))
        await server.startup()
        self.addAsyncCleanup(engine.dispose)
        self.http = httpx.AsyncClient(transport=httpx.ASGITransport(app=server.app),
            base_url="http://local.test/api/", headers={"X-CSRF-Guard": "1"})
        self.addAsyncCleanup(self.http.aclose)
        self.amounts, self.payments = {}, {}

        async def provider(fn, *args):
            if fn.__name__ == "create":
                oid = "order_" + secrets.token_hex(8)
                self.amounts[oid] = args[0]["amount"]
                return {"id": oid}
            if fn.__name__ == "fetch":
                return self.payments[args[0]]
            self.fail(f"Unexpected provider operation {fn.__name__}")

        for module in ("routes.payments", "routes.giftcards"):
            stack.enter_context(patch(module + ".rzp_call", provider))
        stack.enter_context(patch("routes.orders.draw_scratch_reward", return_value=("cashback", 200, "₹2 Cashback")))
        products = (await self.http.get("catalog/products")).json()
        self.variant = next(p["variants"][0]["id"] for p in products if p["category"]["is_popsicle"])
        self.phone = "9" + str(secrets.randbelow(10**9)).zfill(9)
        self.guest = {"X-Guest-Order-Token": secrets.token_hex(32)}

    async def post(self, path, body, headers=None):
        r = await self.http.post(path, json=body, headers=headers)
        self.assertEqual(r.status_code, 200, r.text[:350])
        return r.json()

    async def order(self, box=False, method="online", wallet=False, headers=None):
        payload = dict(items=[{"variant_id": self.variant, "quantity": 6 if box else 1}],
                       customer_name="Test Customer", customer_phone=self.phone, fulfilment_type="pickup",
                       payment_method=method, use_wallet=wallet, idempotency_key=secrets.token_hex(16))
        if box:
            payload["box_size"] = 6
        headers = self.guest if headers is None else headers
        order = await self.post("orders", payload, headers)
        again = await self.post("orders", payload, headers)
        self.assertEqual(order["order_number"], again["order_number"])
        return order["order_number"]

    def capture(self, oid):
        pid = "pay_" + secrets.token_hex(8)
        self.payments[pid] = dict(id=pid, order_id=oid, amount=self.amounts[oid], status="captured", currency="INR")
        return dict(razorpay_order_id=oid, razorpay_payment_id=pid,
                    razorpay_signature=sign("local-test-secret", oid + "|" + pid))

    async def webhook(self, pid):
        raw = json.dumps({"event":"payment.captured","payload":{"payment":{"entity":self.payments[pid]}}})
        r = await self.http.post("payments/razorpay/webhook", content=raw, headers={
            "content-type":"application/json","X-Razorpay-Signature":sign("local-webhook", raw)})
        self.assertEqual(r.status_code, 200, r.text[:350])

    async def flow(self, box, callback):
        n = await self.order(box)
        base = "orders/" + n
        self.assertFalse((await self.http.get(base+"/scratch-card",headers=self.guest)).json()["eligible"])
        checkout = await self.post("payments/razorpay/order", {"order_number":n}, self.guest)
        signed = self.capture(checkout["razorpay_order_id"])
        if callback:
            await asyncio.gather(self.webhook(signed["razorpay_payment_id"]),
                self.post("payments/razorpay/verify",dict(signed,order_number=n),self.guest))
        else:
            await self.webhook(signed["razorpay_payment_id"])
        await self.webhook(signed["razorpay_payment_id"])
        self.assertEqual((await self.http.get(base,headers=self.guest)).json()["payment_status"], "paid")
        await asyncio.gather(*(self.post(base+"/scratch-card/claim",{},self.guest) for _ in range(2)))
        from core.db import SessionLocal
        from core.models import User
        async with SessionLocal() as db:
            self.assertEqual(await db.scalar(select(User.wallet_balance_paise).where(User.phone==self.phone)), 200)

    async def test_regular_checkout(self): await self.flow(False, True)
    async def test_box_checkout(self): await self.flow(True, True)
    async def test_regular_checkout_webhook_only(self): await self.flow(False, False)
    async def test_box_checkout_webhook_only(self): await self.flow(True, False)

    async def test_voucher(self):
        intent = await self.post("giftcards/razorpay/order", dict(amount_paise=12000,sender_name="Buyer",recipient_name="Recipient"))
        signed = self.capture(intent["razorpay_order_id"])
        await self.webhook(signed["razorpay_payment_id"])
        a,b = await asyncio.gather(*(self.post("giftcards/razorpay/verify",signed) for _ in range(2)))
        self.assertEqual((a["code"],a["amount_paise"]), (b["code"],12000))

    async def wallet_case(self, initial, method, switch):
        from core.db import SessionLocal
        from core.models import Role, User
        from core.security import create_session
        from fastapi import Response
        async with SessionLocal() as db:
            role = await db.scalar(select(Role).where(Role.name=="customer"))
            user = User(name="Wallet Tester",email=self.phone+"@example.test",phone=self.phone,
                        wallet_balance_paise=initial,roles=[role])
            db.add(user)
            await db.flush()
            token = await create_session(db,user,Response())
            await db.commit()
        h = {"Authorization":"Bearer "+token}
        n = await self.order(method=method,wallet=not switch,headers=h)
        if switch:
            await self.post("payments/razorpay/order",{"order_number":n},h)
            await self.post("payments/wallet/pay",{"order_number":n},h)
        self.assertLess((await self.http.get("giftcards/wallet",headers=h)).json()["wallet_balance_paise"],initial)
        await self.post("orders/"+n+"/cancel",{},h)
        self.assertEqual((await self.http.get("giftcards/wallet",headers=h)).json()["wallet_balance_paise"],initial)

    async def test_full_wallet_refund(self): await self.wallet_case(50000,"wallet",False)
    async def test_split_wallet_refund(self): await self.wallet_case(100,"online",False)
    async def test_switched_wallet_refund(self): await self.wallet_case(50000,"online",True)

    async def test_private_receipt(self):
        n = await self.order()
        self.assertEqual((await self.http.get("orders/"+n,headers=self.guest)).status_code,200)
        self.assertEqual((await self.http.get("auth/me",headers=self.guest)).status_code,401)
        self.assertEqual((await self.http.get("orders/events",headers=self.guest)).status_code,401)
