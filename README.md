<div align="center">

<img src="public/favicon.svg" alt="" width="72" height="72">

# Doorly

**Your neighbourhood, delivered.**

A local delivery marketplace where customers order from the restaurants and pharmacies on their street,<br>
shops manage their menus and orders, riders deliver, and admins run the whole platform.

![SQL Server](https://img.shields.io/badge/SQL%20Server-T--SQL-CC2927?logo=microsoftsqlserver&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js-18%2B-5FA04E?logo=nodedotjs&logoColor=white)
![Express](https://img.shields.io/badge/Express-4-000000?logo=express&logoColor=white)
![EJS](https://img.shields.io/badge/EJS-templates-B4CA65)
![No framework](https://img.shields.io/badge/CSS%20%26%20JS-hand--written-D6265F)

<img src="docs/screenshots/home-light.jpg" alt="Doorly customer home page" width="100%">

</div>

---

## About

Doorly began as our **Databases I** course project: design a SQL Server database for a local delivery platform, then build a website on top of it.

We built it around one rule: **the database is the brain**. The website never rewrites a business rule. Every action, from placing an order to approving a new shop, calls one of our stored procedures, functions or views. The website's job is to present what the database decides, and to make it a pleasure to use.

## Highlights

- **One bag, several shops.** Fill one bag from a restaurant and a pharmacy. Checkout splits it into one part per shop, gives each part its own rider, applies your voucher and records the payment, all in a single procedure.
- **Live tracking.** Follow every rider from their shop to your door, with an estimated arrival worked out from your zone's real delivery times.
- **Four connected portals.** Customers, shop partners, riders and admins each get a space designed around their job.
- **Rules live in the database.** One active address, one rating per rider, wallet balance checks, zone-based delivery fees and refunds are all enforced in T-SQL, not in the interface.
- **Admin analytics.** Platform health checks, orders that don't add up, revenue, customers, deliveries and a zone map, straight from the database.
- **Doorly Wrapped.** A year-in-review story made from each customer's own orders.
- **Light and dark mode**, and a Christmas theme for good measure.

## Screenshots

| | |
|---|---|
| <img src="docs/screenshots/start.jpg" alt="Start page with the four account types"> | <img src="docs/screenshots/home-dark.jpg" alt="Customer home in dark mode"> |
| **Start page:** pick how you use Doorly | **Customer home** in dark mode, with a live order |
| <img src="docs/screenshots/shop.jpg" alt="Shop page"> | <img src="docs/screenshots/checkout.jpg" alt="Checkout"> |
| **Shop page:** best sellers, your usuals and reviews | **Checkout:** every delivery fee and voucher explained |
| <img src="docs/screenshots/tracking.jpg" alt="Live order tracking"> | <img src="docs/screenshots/wrapped.jpg" alt="Doorly Wrapped"> |
| **Live tracking:** one order, two shops, two riders | **Doorly Wrapped:** your year as a story |
| <img src="docs/screenshots/partner-live.jpg" alt="Partner live orders board"> | <img src="docs/screenshots/rider.jpg" alt="Rider home"> |
| **Partners:** a live orders board | **Riders:** next job, daily goal and earnings |
| <img src="docs/screenshots/admin.jpg" alt="Admin dashboard"> | <img src="docs/screenshots/analytics.jpg" alt="Admin analytics"> |
| **Admins:** platform health first | **Analytics** with period filters and a zone map |

## The four portals

| Portal | What you can do |
|---|---|
| **Customer** | Browse shops in your zone, search, save favourites, fill one bag from several shops, add notes to items, pay by cash, card or wallet, use vouchers, track every rider, cancel with a refund, reorder, and review the shop and the rider separately. |
| **Partner** (restaurants and pharmacies) | Register a business, manage products, prices and discounts, follow incoming orders on a live board, and see sales and reviews. |
| **Rider** | Go online or offline, take one job at a time, mark pickups and deliveries, and follow earnings, ratings and a daily goal. |
| **Admin** | Approve, reject, suspend and reinstate businesses, blacklist customers, issue vouchers, manage zones, fees and admins, and monitor the platform through reports and analytics. Super Admins see everything; Zone Admins manage their own zone. |

## How it works

```mermaid
flowchart LR
    B["Browser<br/>(HTML, CSS, JS)"] <--> W["Express routes<br/>+ EJS pages"]
    W --> D["src/db.js<br/>view · tvf · scalar · proc"]
    D --> P["Our Milestone 2 database<br/>procedures, functions, views"]
    D --> H["Team_88.sql helpers<br/>read-only lookups"]
    P --> S[("SQL Server")]
    H --> S
```

- **Reads** go through our views and table-valued functions.
- **Every change** goes through a stored procedure. The website passes the inputs and turns the procedure's return code into a clear message, such as *"This business does not deliver to your active address. Change your active address or choose another business."*
- **`src/db.js`** is the only file that talks to SQL Server, with four calls: `view`, `tvf`, `scalar` and `proc`.

### The database

**`sql/Team_88_Database.sql`** is our Milestone 2 database, written by the team: 25 tables plus the procedures, functions and views that hold the business logic. A few examples:

| Object | What it does |
|---|---|
| `Checkout_Cart` | Validates the bag, splits it into a suborder per business, assigns the least-busy available rider to each, applies the voucher, records the payment and charges the wallet if needed. |
| `Cancel_Order` | Cancels the parts not yet picked up, refunds card and wallet payments to the wallet, and gives the voucher back. |
| `Suspend_Business` | Hides the shop's products and cancels and refunds its open orders. |
| `Mark_Picked_Up`, `Mark_Delivered` | Move a delivery forward, record timings and recompute the order's status. |
| `Daily_Revenue_Report`, `TopRiders`, `ZoneOrderReport` | Reports for the admin insights pages. |
| `Reconcile_Order_Totals` | Finds orders whose totals don't match their suborders or payment. |

### Our helpers for the website

**`sql/Team_88.sql`** adds read-only views and functions the pages need. It never changes data.

- **Page lookups:** profiles, lists, the active cart, cart items, order parts and so on, such as `h_CustomerProfile`, `h_CartItems` and `h_OrderSubOrders`. They reuse our database code where possible, for example `IsBusinessOpenNow`, `BusinessTypeOf`, `BusinessRatingsSummary` and `ActiveVouchers`.
- **Discovery:** shops and products in your zone, trending items, your usuals, best sellers, reviews and "often ordered with this".
- **Analytics:** the rows behind the admin dashboard, the partner live board and receipts.

## Getting started

You need **[Node.js](https://nodejs.org) 18 or newer** and **SQL Server** (Express or LocalDB is fine).

```bash
git clone https://github.com/<your-username>/doorly.git
cd doorly
cp .env.example .env        # on Windows: copy .env.example .env
npm install
npm start
```

Open **http://localhost:3000**.

On the first start Doorly sets everything up by itself:
1. It finds SQL Server on your computer, trying `localhost\SQLEXPRESS`, `localhost` and LocalDB.
2. It creates the database `LocalDeliveryMarketplace_Team_88`.
3. It runs `sql/Team_88_Database.sql`, then `sql/Team_88.sql`, then loads `sql/seed_data.sql`.
4. It prints the accounts you can log in with.

If SQL Server is somewhere else, set `DB_SERVER` in `.env`. To use a SQL login instead of Windows login, set `DB_TRUSTED=false` with `DB_USER` and `DB_PASSWORD`.

### Sample accounts (from `seed_data.sql`)

| Role | Username | Password |
|---|---|---|
| Super Admin | `mona.hassan` | `Pass@001` |
| Zone Admin (Maadi) | `karim.adel` | `Pass@002` |
| Partner | `tarek.fouad` | `Pass@004` |
| Rider | `ali.ibrahim` | `Pass@012` |
| Customer | `ahmed.salem` | `Pass@017` |

<details>
<summary><b>Setting up the database by hand in SSMS</b></summary>

Run these in order:
1. `sql/Team_88_Database.sql`, which creates the database, tables, procedures, functions and views.
2. `sql/Team_88.sql`, which adds the website helpers.
3. `sql/seed_data.sql`, which adds the sample data.

Then set `AUTO_SETUP=off` in `.env` if you don't want the site to touch the database.
</details>

<details>
<summary><b>Troubleshooting</b></summary>

| Problem | Fix |
|---|---|
| Could not find SQL Server | Set `DB_SERVER` in `.env` to the server name you use in SSMS. |
| `Login failed for user` | Use Windows login (`DB_TRUSTED=true`), or enable SQL Server and Windows Authentication mode in SSMS. |
| Driver errors | Install **ODBC Driver 18 for SQL Server**, or set `DB_ODBC_DRIVER=SQL Server`. |
| Port 3000 is busy | Set `PORT=3001` in `.env`. |
</details>

## Design

- **Identity:** rose `#D6265F` marks actions, tangerine `#FF7A3D` marks movement and savings, and a rose-to-tangerine sunset gradient is the brand mark.
- **Type:** *Fraunces* for headlines and big numbers, *Instrument Sans* for text. Both are bundled, so nothing loads from the internet.
- **Signature details:** a doorway arch in the logo, shop avatars and passport stamps, and a custom scooter that rides across checkout and the tracking map.
- **Light and dark mode:** dark mode is built from its own tokens, not an automatic inversion, and charts redraw in the right colours.
- **Accessible by default:** keyboard focus, readable contrast and reduced motion are respected throughout.

All colours live as tokens at the top of `public/css/app.css`.

## Project structure

```
server.js              app setup, layout, menus, error pages
src/db.js              the only file that talks to SQL Server
src/messages.js        return code -> clear message, per action
src/helpers.js         formatting, validation, sign-in guards
src/analytics.js       admin analytics built from the helper rows
src/routes/            public, customer, partner, rider, admin
views/                 EJS pages, one folder per portal
public/css/app.css     the design system
public/js/app.js       interactions, charts, Wrapped, themes
sql/Team_88_Database.sql   our Milestone 2 database
sql/Team_88.sql            our website helpers (read-only)
sql/seed_data.sql          sample data
```

## Built with

Microsoft SQL Server and T-SQL · Node.js · Express · EJS · HTML, CSS and JavaScript (no framework) · Chart.js · Lucide icons

## Team

Built by **Team 88** for Databases I:

- Maya Abdelrahman
- Sarah Hany
- Karim Sherif
- Hana Shabayek
- Rokaya Hussein

Each object in `sql/Team_88_Database.sql` is credited to the team member who wrote it.

---

<div align="center"><sub>Doorly is a course project. The shops, riders and orders in the sample data are made up.</sub></div>
