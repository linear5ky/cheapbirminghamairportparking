# Data model

How the database tables connect and how the system uses them. The tables keep the names of the
legacy PHP booking app (`tbl_*`), so an existing booking database can be moved across
(`server/sql/HOWTO.txt`). The full definitions are in `server/sql/schema.sql`.

The database has **no foreign key constraints**: the links below are kept by the application. Two
values are used throughout:

- **`*`** means "any" (any operator, any airport).
- A website's **short code** (for example `LTN`) is the code that ties websites, products,
  bookings, promotions and staff logins together.

## 1. Overview

```mermaid
erDiagram
    tbl_websites ||--o{ tbl_products : "short_code = products.parent / airport"
    tbl_websites ||--o{ tbl_products : "id = exclusive_to_website_id (optional)"
    tbl_operators ||--o{ tbl_products : "id = operator_id"
    tbl_products ||--o{ tbl_product_band_master : "product_id"
    tbl_product_band_master ||--o{ tbl_product_band : "master_id"
    tbl_products ||--o{ tbl_ranges : "product_id"
    tbl_product_band_master ||--o{ tbl_ranges : "id = monday ... sunday"
    tbl_products ||--o{ tbl_close_outs : "product_id"
    tbl_products ||--o{ tbl_product_addons : "product_id"
    tbl_products ||--o{ tbl_booking : "id = product_id"
    tbl_operators ||--o{ tbl_booking : "id = operator_id"
    tbl_booking ||--o{ tbl_booking_addons : "booking_id"
    tbl_product_addons ||--o{ tbl_booking_addons : "id = addon_id"
    tbl_booking ||--o| tbl_booking_reviews : "reference"
    tbl_websites ||--o{ tbl_booking_reviews : "id = website_code"
    tbl_roles ||--o{ tbl_users : "id = role_id"
    tbl_operators ||--o{ tbl_users : "id = operator_id (or *)"
    tbl_supplier ||--o{ tbl_products : "code = products.parent"
    tbl_websites ||--o{ tbl_promotion_code : "short_code = website (or All)"
    tbl_users ||--o{ tbl_api_refresh_tokens : "user_id"
    tbl_users ||--o{ tbl_audit_logs : "actor_id"
```

In words:

- A **website** is a public booking site (a brand on its own domain).
- An **operator** is the company that runs the car park.
- A **product** is something that can be booked. It belongs to a website's code and, optionally,
  to an operator.
- A product's **pricing** is made of price bands, date ranges that pick a band for each weekday,
  and close-outs. A product can also have add-ons.
- A **booking** is one customer, one vehicle and one product for a stay. It records the product's
  operator and airport.
- **Staff logins** have a role and may be limited to one operator and/or one airport.

## 2. Websites and the catalogue

### `tbl_websites`: public booking sites

One row per website (brand). The public site finds its row by the `domain` of the address it is
opened on. Edited under **Admin > Domains**.

| Column | Meaning |
|---|---|
| `id` | Website id. Used by `tbl_products.exclusive_to_website_id` and `tbl_booking_reviews.website_code`. |
| `short_code` | The website's code, for example `LTN`. Must be unique. Products, bookings, promotions and staff logins refer to it. |
| `code` | Copy of `short_code` (legacy column). |
| `domain` | Host name the site is served on, for example `lutonparking.co.uk`. Also allowed for CORS. |
| `web_name`, `airport_name`, `legal_name`, `email`, `customer_service` | Names and contact details shown on the site. |
| `type` | `AIRPORT` or `PORT`. |
| `title`, `logo`, `reviews` | Page title, logo file and reviews banner file (files live in `server/uploads/websites/`). |
| `title`, `meta_description` | Public page H1 / browser title and meta description (SEO). |
| `introduction`, `footer`, `terms_conditions`, `privacy_policy`, `contact_us`, `why_choose` | Page content as HTML. It is sanitised before display. |
| `header_color`, `footer_color` | Brand colours. |
| `google_analytics_id`, `google_adwords_id`, `google_conversion_event_id` | Optional Google tags. The conversion is sent after a payment is confirmed. |
| `secret_key`, `publisher_key` | The site's Stripe keys. The secret key is write-only in the admin and never sent to browsers. |
| `cur` | Currency, for example `GBP`. |
| `payment_redirection` | `self` (pay on the site with Stripe). Other values are for the legacy external payment page. |
| `payment_method_redirection` | Legacy, not used. |

### `tbl_operators`: car park operators

| Column | Meaning |
|---|---|
| `id` | Operator id. Used by `tbl_products.operator_id`, `tbl_booking.operator_id` and `tbl_users.operator_id`. |
| `description` | Operator name. |
| `parked` | Short "parked" label (up to 10 characters). |
| `capacity` | Spaces, used for operator-wide capacity pricing. |
| `status` | `active` or `inactive`. |
| `get_limiter_time` | Legacy booking cut-off time. |

### `tbl_products`: bookable parking products

Edited under **Admin > Products** (product wizard). Prices are set under **Manage range**.

| Column | Meaning |
|---|---|
| `id`, `product_code` | Product id and its unique code. |
| `name`, `telephone`, `address`, `postcode`, `latitude`, `longitude`, `logo` | Details shown to customers. |
| `parent` | **Airport / supplier code**: usually a website short code. Groups products for **Add booking**, and a supplier with the same `code` can book the product through the supplier API. |
| `airport` | **API airport**: usually a website short code. Copied to each booking's `airport`, so it is what airport-limited staff logins match on. |
| `operator_id` | Operator that runs the product (`0` = none). Copied to each booking's `operator_id`. |
| `exclusive_to_website_id` | `0` = sold on every website; otherwise only on the website with this `id`. |
| `product_type` | Meet & Greet, Park & Ride, Self park, Station or Park & Stroll. |
| `opening_time`, `closing_time`, `notice_period` | When arrivals and returns are accepted, and how far ahead a booking must be made. |
| `distance_miles`, `transfer_time`, `directions`, `introduction`, `information`, `security_measures`, `arrival_procedures`, `departure_procedures`, `disabled_facilities`, `transfers` | Descriptive text for the site. |
| `useful_information`, `driver_contact`, `parking_facility_contact`, `what_to_do_when_you_arrive`, `what_to_do_when_you_return`, `security_information` | Text for the confirmation email and booking PDF. |
| `score_price` | Despite its name, the product's **base daily rate**: used when the product has no price bands or ranges ("Base daily rate" on Manage range). |
| `score_accessibility`, `score_efficiency`, `score_security` | "Trusted scores" shown on the site. |
| `commission` | Commission figure for reporting. Not shown to the public. |
| `capacity`, `adjust_prices_by_capacity`, `capacity_threshold_one`/`_two`, `..._increase` | Capacity surcharges: when the share of spaces taken passes a threshold, the price goes up by that percentage. |
| `linked_product_code`, `linked_price` | Optional: price this product as another product's price plus `linked_price`. |
| `deleted_at` | Set when a product is deleted. Deleted products are hidden everywhere. |
| `created_at`, `updated_at` | Timestamps. |
| `is_none_amendable`, `meet_and_greet`, `on_airport`, `park_mark`, `operator_id_show`, `get_limiter_time` | Legacy flags, kept for moved databases. |

### Pricing tables

A product's price for a stay comes from three tables, edited together on **Manage range**:

| Table | Meaning |
|---|---|
| `tbl_product_band_master` | A **price band** for a product (`product_id`): its `name`, `daily_rate` and `day_rate` (the daily rate and first-day price set in the band editor, used when no length-of-stay row applies). |
| `tbl_product_band` | The band's **price per length of stay**: `master_id` is the band, `name` is the number of days, `day_rate` is the total price for a stay of that many days. A name like `8+` applies to stays of 8 days or more. |
| `tbl_ranges` | **Date ranges** for a product: `dfrom` to `dto`, and for each weekday (`monday` ... `sunday`) the `id` of the band to use. |
| `tbl_close_outs` | Dates a product cannot be booked: `close_out_type_id` `1` = no arrival or departure on those dates, `2` = closed out; `close_out_from`, `close_out_to`. |
| `tbl_product_addons` | Optional extras for a product: `addon_name`, `addon_price`, `addon_desc`, `addon_status` (`1` = on). |

**How a price is worked out** (`server/src/services/productPricingQuoteService.js`):

1. The stay length is counted in calendar days, including the drop-off and return days.
2. The date range covering the drop-off date gives a band for the drop-off date's weekday (in the
   `PRICING_CALENDAR_TIMEZONE` time zone, `Europe/London` by default).
3. The band gives the price: the exact length-of-stay row if there is one, otherwise the highest
   matching `N+` row, otherwise the band's own rates. A product with no bands or ranges uses its
   base daily rate (`score_price`) for each day.
4. Close-outs can block the dates, capacity surcharges can raise the price, and chosen add-ons
   are added.
5. A promotion code reduces the total (see `tbl_promotion_code`), and public website bookings
   then add the booking fee (`PUBLIC_BOOKING_FEE_AMOUNT`, £1.95 by default).

## 3. Bookings

### `tbl_booking`: one row per booking

| Column | Meaning |
|---|---|
| `id`, `reference` | Booking id and the customer's reference, `BK-` plus 8 random digits (supplier and imported bookings may carry their own). |
| `firstName`, `surname`, `email`, `contactNumber` | Customer. |
| `carReg`, `carMake`, `carModel`, `carColour` | Vehicle. |
| `OutTerminal`, `RetTerminal`, `OutFltNo`, `InFltNo` | Terminals and flight numbers. |
| `depart_at`, `return_at` | Drop-off and return date and time. |
| `passenger` | Number of passengers. |
| `product_id` | The product booked (`tbl_products.id`). |
| `airport` | Copied from the product's `airport`. |
| `operator_id` | Copied from the product's `operator_id`. Operator-limited staff logins match on it. |
| `price` | Total charged, in pounds (decimal). |
| `promocode`, `promo_price` | Promotion code used, if any. |
| `source` | Where the booking came from: `website`, `admin`, `agent`, `supplier`, or a legacy channel code. |
| `status` | `0` new, `1` confirmed or completed, `2` cancelled, `3` no-show, `4` refunded. |
| `is_paid` | `1` = paid. |
| `payment_id`, `transaction_id`, `receipt_number` | Stripe PaymentIntent id (`pi_...`) and charge id. |
| `reason`, `cancellation_fee`, `refund_amount`, `reverse_transfer` | Cancellation and refund details. |
| `third_party_rec` | `1` = made through the supplier API. |
| `booking_type` | `Online` or `Arrival`. |
| `show_status` | `1` = shown in check-in views. |
| `note_desc` | Staff notes. |
| `google_cost` | Advertising cost recorded against the booking (used in invoices). |
| `booked_at`, `created_at` | When the booking was made. Reports filter on `booked_at`. |
| `agent_id`, `hubspot`, `hubspot_id` | Legacy fields, kept for moved databases. |

What happens to a booking:

- **Public card booking:** created with status `0` when the customer starts paying, then marked
  paid and confirmed (`is_paid = 1`, `status = 1`) by the Stripe webhook or the payment return
  page. If payment is not completed within an hour it is cancelled (`status = 2`, reason "Card
  payment not completed"); a payment that still succeeds restores it.
- **Staff booking (Add booking):** created by staff with `source = admin`.
- **Supplier booking:** created through the supplier API with `third_party_rec = 1`.

### `tbl_booking_addons`

Links a booking (`booking_id`) to the add-ons chosen (`addon_id` = `tbl_product_addons.id`).

### `tbl_booking_reviews`: customer reviews

| Column | Meaning |
|---|---|
| `reference` | The booking's `reference`. One review per booking. |
| `website_code` | The website's `id` the review belongs to. Each site only shows its own reviews. |
| `rating`, `description` | 1 to 5 stars and the text. |
| `status` | `0` pending, `1` published, `2` hidden, `3` deleted. Only published reviews are public. |

## 4. Staff, access and integrations

### `tbl_users` and `tbl_roles`: staff logins

| Column | Meaning |
|---|---|
| `tbl_users.email`, `password` | Login (unique email; bcrypt password hash). |
| `tbl_users.role_id` | The role (`tbl_roles.id`). |
| `tbl_users.operator_id` | `*` = any operator, or an operator id the login is limited to. |
| `tbl_users.airport` | `*` = any airport, or a website short code the login is limited to. |
| `tbl_users.status` | `active`, `inactive` or `pending`. Only active logins can sign in. |
| `tbl_users.type` | `Staff` or `Client`. |
| `tbl_roles.description` | The role name. The app recognises the role from it: Superadmin or Admin = admin, Operator, Driver, Supplier, Affiliate/Agent = agent. |
| `tbl_roles.permissions` | Optional extra permissions (JSON list), added to the role's defaults. |

Access rules: an admin login sees everything unless it has an operator or airport set. Operator,
agent and driver logins only see bookings, reports and products whose `operator_id` and
`airport` match theirs, and see nothing if neither is set. See "Roles and access" in
`docs/GO_LIVE.md`.

### `tbl_supplier`: supplier API partners

External systems that create and update bookings through the supplier API. `name`, `code`,
`access_token` (sent by the supplier with each call), `status` (`1` = active). A supplier can only
book and update products whose `parent` equals its `code`.

### `tbl_promotion_code` and `tbl_agents`: discount codes

| Column | Meaning |
|---|---|
| `code`, `promotional_name` | The code customers enter and its name. |
| `type`, `amount` | Percentage (default) or fixed amount (`type` containing `fixed`). |
| `valid_from`, `valid_to` | Dates the code works. |
| `website` | The website short code the code works on, or `All` for every website. |
| `agent`, `agent_id` | Agent the code is credited to, for the promotions report. |

`tbl_agents` lists agent names (`agent`) for the promotions screens. Promotions are created by
admins.

### `tbl_settings`: global settings

A single row: SMTP server, user, password and port for emails (`smtphost`, `smtpuser`,
`smtppass`, `smtpport`), the From address (`fromemail`), the BCC address for booking copies
(`bccemail`) and `capacity_limit`.
Edited under **Admin > Settings**. The SMTP password is write-only in the admin.

### `tbl_booking_account`: advertising cost records

Advertising costs per airport and period (`airport`, `date_from`, `date_to`, `qty`, `amount`,
`google_cost`, `gcost_image`), entered on the invoices screen and used when invoices are generated.

### Tables the API creates on first start

`npm run db:migrate` (and the API itself on start) creates these if they are missing:

| Table | Meaning |
|---|---|
| `tbl_invoices` | Generated invoices: `airport`, `operator_name`, `from_date`, `to_date`, `generated_by_id` (user id), `invoice_lines` and `totals` (JSON), `notes`. |
| `tbl_audit_logs` | Record of admin actions: `actor_id` (user id), `action`, `resource`, `resource_id`, `metadata` (JSON), `ip`, `user_agent`. Shown under **Audit log**. |
| `tbl_api_refresh_tokens` | Signed-in sessions: `user_id`, `token_hash` (SHA-256 of the token, never the token itself), `expires_at`. Removed on sign-out and when a password changes. |

## 5. Legacy tables the system does not use

These come from the legacy PHP app and are kept so a moved database keeps its history. The
current system neither reads nor writes them:

| Table | Legacy use |
|---|---|
| `tbl_booking_collect`, `tbl_drivers` | Driver collection and return records. |
| `tbl_booking_prices` | Price change history per booking. |
| `tbl_product_email_config` | Email text per product (now held on `tbl_products`). |
| `tbl_reference` | Next booking number. |
| `api_log`, `park_via_api` | Logs and settings of an old third-party API integration. |

## 6. Codes at a glance

| Field | Values |
|---|---|
| `tbl_booking.status` | `0` new, `1` confirmed or completed, `2` cancelled, `3` no-show, `4` refunded |
| `tbl_booking.is_paid` | `1` paid, anything else not paid |
| `tbl_booking_reviews.status` | `0` pending, `1` published, `2` hidden, `3` deleted |
| `tbl_close_outs.close_out_type_id` | `1` no arrival or departure, `2` closed out |
| `tbl_websites.type` | `AIRPORT`, `PORT` |
| `tbl_operators.status`, `tbl_users.status` | `active`, `inactive` (users also `pending`) |
| `tbl_products.exclusive_to_website_id` | `0` every website, otherwise a website `id` |
| `tbl_users.operator_id`, `tbl_users.airport` | `*` any, otherwise an operator id or website short code |
| `tbl_promotion_code.website` | a website short code, or `All` |
