# ICEPOPS · Storefront & rewards

A bilingual ordering and shop-management application for an ice cream parlour in **Gajapathinagaram, Andhra Pradesh**. A customer can browse flavours in English or Telugu, order for pickup or delivery, and follow the order timeline. Staff manage the same order from the seller dashboard.

![Cone and seasonal ice cream scoops from the storefront’s product imagery](frontend/public/images/hero.jpg)

## Follow an order

| Customer | Shop team |
| --- | --- |
| Choose products and variants from the menu. | Maintain the catalogue, stock and opening hours. |
| Review the cart, promotions and fulfilment options. | Accept orders and track preparation in the kitchen view. |
| Choose an available payment method and place the order. | Handle delivery or counter collection and update the order status. |
| Check the timeline, loyalty stamps and previous orders. | Review sales, stock warnings and moderated customer reviews. |

Customers can build a box or share a referral. Staff can track referral and voucher activity alongside regular shop operations.

## Local setup

Use Python 3.11+, Node.js and a local PostgreSQL database. Start the API and the React frontend in separate terminals. The examples below use a POSIX shell.

**API**

```sh
cd backend
python -m venv .venv
. .venv/bin/activate
python -m pip install -r requirements.txt
cp .env.example .env
```

Set `DATABASE_URL` to your development database, choose your own `ADMIN_EMAIL` and `ADMIN_PASSWORD`, and set `APP_PUBLIC_URL` and `CORS_ORIGINS` to your frontend origin. Then run `uvicorn server:app --reload --port 8000`.

**Storefront**

```sh
cd frontend
cp .env.example .env
npm install --legacy-peer-deps
npm start
```

Open `http://localhost:3000`. The development frontend can proxy `/api` to port 8000. For a separate host, set `REACT_APP_BACKEND_URL` to the backend origin. The seller area is at `/admin`.

## Services and data

![A box order moves from checkout to pickup or rider delivery](docs/images/guide.png)

- **API and storage.** FastAPI routes call the async SQLAlchemy data layer. Database changes are applied at startup with Alembic. Review the [migration guide](backend/MIGRATIONS.md) before changing an existing installation. Delivery OTP and referral flows have dedicated regression tests.
- **Payments.** Online payments use Razorpay. Use your own test credentials for development and configure the webhook secret on the backend when testing callbacks.
- **Updates.** Order views consume status updates. Customer and seller actions share the same order record.
- **Images.** The frontend includes its product catalogue photography. Upload handling is in the backend storage layer.

[Frontend routes](frontend/src/App.js) · [API routes](backend/routes/) · [Backend tests](backend/tests/)

Proprietary software for ICEPOPS Parlour. All rights reserved.
