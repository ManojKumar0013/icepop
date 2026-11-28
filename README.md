<table role="presentation">
<tr><td width="920">
<h1><picture><source media="(max-width: 640px)" srcset="docs/images/parlour-mobile.webp"><img src="docs/images/parlour.webp" alt="ICEPOPS · The ice cream parlour storefront and order desk in Gajapathinagaram, Andhra Pradesh"></picture></h1>
<p><strong>ICEPOPS</strong> brings online orders and the shop counter together for an ice cream parlour in Gajapathinagaram, Andhra Pradesh. Customers shop in English or Telugu. The kitchen, counter staff, and delivery riders work from the same order record.</p>
<p><strong><a href="https://icepop-gray.vercel.app/">Visit the parlour ↗</a></strong> &nbsp;·&nbsp; <a href="https://icepop-gray.vercel.app/menu">Browse flavours</a> &nbsp;·&nbsp; <a href="#run-locally">Run locally</a></p>
</td></tr>
</table>

## At the parlour

<table role="presentation">
<tr><td width="920">
<picture><source media="(max-width: 640px)" srcset="docs/images/menu-mobile.webp"><img src="docs/images/menu.webp" alt="The ICEPOPS storefront showing the ice cream menu entry point and English and Telugu language controls"></picture>
<p>Search by flavour or browse pops, cones, scoops, shakes, and sundaes. Pick a variant, review the cart, and choose pickup or delivery at checkout. The order timeline shows what happens after the shop accepts it.</p>
<p><a href="https://icepop-gray.vercel.app/menu">Explore the menu ↗</a></p>
</td></tr>
</table>

<table role="presentation">
<tr><td width="920">
<picture><source media="(max-width: 640px)" srcset="docs/images/box-mobile.webp"><img src="docs/images/box.webp" alt="The box builder showing the Party 6-Pack and Family Jumbo 12-Pack side by side"></picture>
<p>Start with a <strong>Party 6-Pack</strong> or a <strong>Family Jumbo 12-Pack</strong>. Fill the slots with a mix of flavours and variants, then review the bundle before ordering.</p>
<p><a href="https://icepop-gray.vercel.app/box-builder">Open the box builder ↗</a></p>
</td></tr>
</table>

<table role="presentation">
<tr><td width="920">
<h3>Rewards &amp; gifting</h3>
<p>Customers can collect loyalty stamps towards a free water popsicle, share a referral, or send a gift card. Eligible orders also unlock a scratch card that can award wallet cashback, free delivery, or extra stamps.</p>
<p><a href="https://icepop-gray.vercel.app/giftcards">Gift cards</a> &nbsp;·&nbsp; <a href="https://icepop-gray.vercel.app/refer">Referrals</a></p>
</td></tr>
</table>

## Behind the counter

<table role="presentation">
<tr><td width="920">
<h3>From ticket to handoff</h3>
<p><strong>Counter.</strong> Staff enter walk-in sales at the point of sale and manage online orders, stock, and promotions from the seller dashboard.</p>
<p><strong>Kitchen.</strong> The kitchen display gives staff an order queue to prepare for counter collection or rider pickup.</p>
<p><strong>Delivery.</strong> A rider claims the delivery, tracks its status, and verifies the customer’s one-time code at handoff.</p>
<p><a href="docs/images/guide.png">View the order flow</a> &nbsp;·&nbsp; <a href="frontend/src/pages/admin/">Seller screens</a> &nbsp;·&nbsp; <a href="backend/routes/rider.py">Rider workflow</a></p>
</td></tr>
</table>

<table role="presentation">
<tr><td width="920">
<h3>How the application fits together</h3>
<p>The <a href="frontend/src/App.js">React frontend</a> contains the storefront, seller dashboard, and rider portal. They call a <a href="backend/server.py">FastAPI service</a> that stores orders and rewards in PostgreSQL through async SQLAlchemy. Alembic applies schema migrations when the API starts. Razorpay handles online payments when configured.</p>
<p><a href="backend/routes/">API routes</a> &nbsp;·&nbsp; <a href="backend/MIGRATIONS.md">Database migrations</a> &nbsp;·&nbsp; <a href="backend/tests/">Backend tests</a></p>
</td></tr>
</table>

## Run locally

<table role="presentation">
<tr><td width="920">
<h3>Start the API</h3>
<p>Use Python 3.11 or later, Node.js with npm, and a local PostgreSQL development database. From the repository root, run the following in a POSIX shell.</p>

```sh
cd backend
python -m venv .venv
. .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
```

<p>In <code>backend/.env</code>, point <code>DATABASE_URL</code> at your development database and choose your own <code>ADMIN_EMAIL</code> and <code>ADMIN_PASSWORD</code>. Set <code>APP_PUBLIC_URL</code> and <code>CORS_ORIGINS</code> to <code>http://localhost:3000</code>.</p>

```sh
uvicorn server:app --reload
```

<p><a href="http://localhost:8000/api/">Check the local API</a> &nbsp;·&nbsp; <a href="backend/.env.example">Backend settings</a></p>
</td></tr>
</table>

<table role="presentation">
<tr><td width="920">
<h3>Open the storefront</h3>
<p>In a second terminal, start from the repository root. The frontend example already points to the local API on port 8000.</p>

```sh
cd frontend
cp .env.example .env
npm ci --legacy-peer-deps
npm start
```

<p><a href="http://localhost:3000">Local storefront</a> &nbsp;·&nbsp; <a href="http://localhost:3000/admin">Seller dashboard</a> &nbsp;·&nbsp; <a href="frontend/.env.example">Frontend settings</a></p>
</td></tr>
</table>

<sub>Proprietary software for ICEPOPS Parlour. All rights reserved.</sub>
