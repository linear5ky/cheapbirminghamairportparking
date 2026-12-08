# Booking system: user guide

This guide explains how the booking system fits together: websites (“domains”), suppliers, operators, products, pricing and bookings. It uses the same MySQL tables as the earlier PHP booking app (`tbl_websites`, `tbl_products`, `tbl_operators`, `tbl_booking` and so on). Every table and how they link is described in [DATA_MODEL.md](DATA_MODEL.md).

---

## 1. What the system does (one paragraph)

Staff run a **back office** to configure **customer-facing websites** (brands), **parking products** (what is sold), **prices** (bands, date ranges, close-outs), and **operators** (who runs the car park). **Bookings** attach a customer and vehicle to a **product** for specific dates; customers can book via the **public** site or staff can use **Add booking**.

---

## 2. What you must create first (to actually use the app)

Use this as the **dependency order**. Anything marked **optional** can be skipped until you need that feature.

### 2.1 Already in place (before you “use” the UI)

| Item | Required? | Notes |
|------|-----------|--------|
| MySQL `booking` database + schema | **Yes** | Same tables as legacy (`tbl_*`). MERN reads/writes them. |
| Server `.env` + client API URL | **Yes** | So the browser can reach `/api/v1`. |

### 2.2 Minimum configuration (smallest path to a test booking)

Do these **in order**:

| Order | What | Required? | Why |
|-------|------|-------------|-----|
| **1** | **Staff user** (login) | **Yes** | Without **Users** + a role that can access admin, you cannot open the back office. |
| **2** | **Website** | **Yes** for a real public site | Each row in **Websites** is a brand: domain, **short code**, Stripe keys, currency. The product wizard lists **website short codes** under “Airport / supplier (parent)” so codes stay consistent. In dev you can use `?id=<websiteId>`, but that **id** must still exist in `tbl_websites`. |
| **3** | **Operator** | **No** | **Operators** are only needed if you want a product linked to an operator (capacity, limiter-style rules, operator invoicing). The product form allows **Operator → NONE**. Create operators **before** products only if you already know every product will use one. |
| **4** | **Supplier** (Admin → **Suppliers**) | **No** for normal parking | That screen manages **`tbl_supplier`**: external systems that **push bookings via API** (name, code, access token). It is **not** the same as the **supplier / parent code on a product**. For a simple setup you **do not** create API suppliers first; you set **Airport / supplier (parent)** to a **website short code** (recommended) or pick an API supplier code only if you use that integration. |
| **5** | **Product** | **Yes** | Nothing can be booked without at least one **active** product. Set **Airport / supplier (parent)** to the same code you will choose as **Airport** in **Add booking** (usually equals a website **short code**). Set **Exclusively for website** only if that product should appear on one site. |
| **6** | **Pricing** (**Manage range**) | **Yes** for quotes | Bands + date ranges (and any close-outs) must cover your test dates; otherwise the quote step returns **no products** or zero price. |

**Short version:** **User → Website → Product (+ pricing).** Add **Operators** and **Suppliers (API)** only when your business needs them.

### 2.3 After the minimum — what each “extra” unlocks

| You create… | When it becomes important |
|-------------|-------------------------|
| **More websites** | More brands/domains; exclusivity per product (`exclusive_to_website_id`). |
| **Operators** | Link products to the same operator for shared capacity / surcharges; staff users can be scoped to an operator. |
| **Suppliers (API)** | Third-party feeds **insert/update** bookings; product parent dropdown can include those **codes**. |
| **Promotions / Agents** | Discount codes and reporting dimensions. |
| **Staff logins** (Users) | Give each login a role, and set the operator and/or airport for every login that is not a full admin (see "Roles and access" in GO_LIVE.md). |

### 2.4 Checklist copy-paste

- [ ] Can log in as staff (**Users** / roles OK)  
- [ ] At least one **Website** with domain + **short code** you will reuse on products  
- [ ] (Optional) **Operators** created if products should not use NONE  
- [ ] (Optional) **Suppliers** only if using supplier API  
- [ ] **Product** created: **parent** code matches **Add booking → Airport**  
- [ ] **Manage range** saved for dates you will test  
- [ ] Try **Add booking** and/or public `/` (or `?id=`)

---

## 3. Glossary — what each thing means

### Website (“domain”, “agent site”, `tbl_websites`)

- A **website** is one branded channel: domain, logo, colours, currency, Stripe keys, contact details.
- In the database it is a row in **`tbl_websites`** with a numeric **`id`** (used everywhere as “website id”).
- It also has a **`short_code`** (e.g. `AIRPARK`, `STN`) used like an “airport or channel code” on products and in APIs.
- **Legacy UI:** Domains → add/edit/view. **MERN UI:** **Admin → Websites** (`/admin/websites`).

**Why it matters:** The public booking page loads config by **domain** or, in development, by **`?id=<websiteId>`**. Products can be limited to one site with **“Exclusively for website”** (`exclusive_to_website_id`); that value must be the **same numeric id** as the site customers use.

---

### Supplier (two related meanings)

**A) Product “parent” / airport supplier code (`tbl_products.parent`)**

- Each **product** belongs to a **supplier code** stored in the **`parent`** column (legacy name; the MERN UI calls it **Airport / supplier** or **supplier code**).
- This is usually the **same short code as a website** (e.g. everything for “Heathrow Parking Brand X” uses `AIRPARK`), but it is technically a **free-text code** on the product.
- **Add booking** step 1 asks for **Airport** — that list is built from **distinct `parent` values** on products. You must pick the code that matches the product’s **Supplier** column on the Products list.

**B) External supplier (`tbl_supplier`)**

- Separate table for **third-party systems** that push bookings via a supplier API (name, code, access token).
- **Legacy:** Supplier controller. **MERN:** **Admin → Suppliers** (`/admin/suppliers`).
- **Not required** to go live with your own websites and products — see **§2.2**.

Do not confuse **B** with the **parent** code on a product; for day-to-day booking, **A** is what must match when choosing an airport in Add booking.

---

### Operator (`tbl_operators`)

- The **legal/operational parking company** running capacity, limiter rules, etc.
- A product can link to an **operator** (`operator_id` on `tbl_products`); the wizard allows **NONE** if you do not need that yet (**§2.2**).
- Used for capacity-based surcharges and related logic when linked across products.
- **Legacy:** Operators CRUD. **MERN:** **Admin → Operators** (`/admin/operators`).

---

### Product (`tbl_products`)

- A **sellable parking offer**: code, name, address, type (meet & greet, park & ride, …), opening hours, capacity, logo, **supplier parent**, **API airport**, optional **exclusive website**, **operator**, text for emails, add-ons, etc.
- **Pricing** (bands, ranges, close-outs) lives in related tables (`tbl_product_band_master`, `tbl_product_band`, `tbl_ranges`, `tbl_close_outs`, …) — same data edited under **Manage range** in MERN.
- **Legacy:** Products → add/edit, range.php. **MERN:** **Admin → Products** (`/admin/products`), **Edit product**, **Manage range** (`/admin/products/:id/pricing`).

---

### Booking (`tbl_booking`)

- A reservation: customer, vehicle, flight info, **departure/return** datetimes, **product**, price, status, payments, etc.
- **Legacy:** Booking → create_booking2/3, list, reports. **MERN:** **Admin → Bookings**, **Add booking** (`/admin/bookings/new`), public home page booking flow.

---

### Promotions / agents (legacy `tbl_promotion_code`, `tbl_agents`)

- **Promotions:** discount codes and their validity. A code only works on the website it is made for (its short code), or on every site when its website is **All**. Admins create them.
- **Agents:** legacy agent dimension for promos; MERN has **Agents** and **Promotions** admin sections.

---

## 4. How the pieces connect

```mermaid
flowchart LR
  subgraph sites [Websites]
    W[tbl_websites id + short_code + domain]
  end
  subgraph catalogue [Catalogue]
    P[tbl_products]
    O[tbl_operators]
  end
  subgraph sale [Sale]
    B[tbl_booking]
  end
  W -->|public site lists products filtered by website id + exclusivity| P
  P -->|parent = supplier code| W
  P --> O
  B --> P
  B --> W
```

- **Website** decides **which products** appear for customers (plus exclusivity rules).
- **Product.parent** groups products under an **airport/supplier code** used in **Add booking** and search.
- **Booking** always points at one **product** (and stores enough context to print / invoice).

---

## 5. First-time setup (same order, admin routes)

Same order as **§2**; this table adds **MERN** and **legacy** menu names.

| Step | What to do | MERN route | Legacy parallel |
|------|------------|------------|-----------------|
| 1 | Create **admin users** and roles | **Users** | Users |
| 2 | Create **websites** (domain, short code, Stripe, etc.) | **Websites** | Domains |
| 3 | **Optional:** **operators** (only if products need them) | **Operators** | Operators |
| 4 | **Optional:** **suppliers** (API only) | **Suppliers** | supplier |
| 5 | Create **products** (wizard): contact, key info, availability, … | **Products → Add product** | Products → add |
| 6 | Set **pricing**: price bands, **date ranges**, **close-outs** | **Manage range** on a product | range.php / bands |
| 7 | **Optional:** **promotions**, **agents** | **Promotions**, **Agents** | promotion, Agents |
| 8 | Test **public** booking on `/` (or `?id=` for a website) | Public | ApiController / site |
| 9 | Test **Add booking** with **Airport** = product **parent** | **Bookings → Add booking** | create_booking2 |

---

## 6. Day-to-day workflows

### 6.1 Staff: create a booking manually

1. Go to **Admin → Bookings → Add booking** (`/admin/bookings/new`).
2. **Airport:** choose the **supplier code** that matches the product’s **Supplier** (`parent`) — *not* necessarily the city name in the product title.
3. **Agent (website id):** optional. Use **All** to see every product for that airport, or pick a website **id** to mimic that site (product must be **ALL** or exclusive to that **id**).
4. Set **Parking from / collect** dates and times; continue to see quoted products.
5. If the list is empty: check supplier code, website exclusivity, **opening hours** vs chosen times, and **close-outs / pricing** (no quote = product skipped).

### 6.2 Staff: edit a product

1. **Admin → Products** → **Actions → Edit product**.
2. Use the stepper: contact, key info (logo upload), availability (notice, hours, **exclusively for website**), scores, capacity, add-ons.
3. **Save** on the last step.

### 6.3 Staff: change prices or date rules

1. **Products → Manage range** (same data as legacy bands / ranges / close-outs).
2. Edit bands, ranges, or close-outs in the UI.
3. Click **Save changes** at the bottom (not only “Done” in a popup) so MySQL is updated.

### 6.4 Customer: book on the public site

1. Open the site root `/` (unless `VITE_ADMIN_ONLY` is on).
2. The app loads **website config** from the **hostname** or `?id=<tbl_websites.id>` in dev.
3. Products are loaded with **active** filter and **website** rules (exclusive vs all-sites).
4. Customer picks product, dates and add-ons, then pays by card with Stripe.

---

## 7. MERN ↔ legacy naming cheat sheet

| Concept | MySQL (typical) | MERN UI / API |
|--------|------------------|---------------|
| Website | `tbl_websites` | Websites, `websiteId` in queries |
| Product supplier / airport grouping | `tbl_products.parent` | Supplier code, Add booking “Airport” |
| Product exclusivity | `exclusive_to_website_id` (0 = all) | “Exclusively for website” |
| Operator | `tbl_products.operator_id` → `tbl_operators` | Operator on product |
| Pricing | `tbl_product_band*`, `tbl_ranges`, `tbl_close_outs` | Manage range / pricing page |
| Booking | `tbl_booking` | Bookings, Add booking |

---

## 8. Common pitfalls

1. **Add booking:** Airport dropdown must match **`parent`** on the product — not the marketing name (“Dublin”) if `parent` is `AIRPARK`.
2. **Exclusive website:** The id must match the **website row id** your public URL resolves to; mismatch = product missing on that site.
3. **Manage range:** Incomplete date ranges (From after To) or unsaved modal changes — use **Save changes** and valid From/To.
4. **Tier names:** Stored as day indices in the DB; the API expects string tier names — the app normalises this on load/save.

---

## 9. Where to read more in this repo

| Topic | Location |
|-------|-----------|
| Tables and how they link | `docs/DATA_MODEL.md` |
| Setting up a live server | `docs/GO_LIVE.md` |
| Public product filter | `server/src/controllers/productController.js` (`list`) |
| Pricing (bands, ranges, close-outs) | `server/src/services/productPricingQuoteService.js` |
| Settings for each environment | `server/.env.*.example`, `client/.env.production` |

---

*Extend this guide with your own screenshots and procedures as you roll out.*
