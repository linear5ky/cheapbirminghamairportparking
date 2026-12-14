# Go-live guide

This takes the system from source code to a live server.

## 1. What you are running

- **One Node.js API** (`server/`), listening on a local port (5000 by default), served under `/api/v1`.
- **One static React build** (`client/dist/`), which contains both the public booking pages and the
  staff back office (`/admin`).
- **One MySQL database.**
- **A reverse proxy** (nginx in the examples) in front of both, with HTTPS.

Every parking website domain, and the domain staff use for `/admin`, points at the same server. The
proxy serves the React build and passes `/api/` to the Node API, so the browser always talks to its
own domain. The API works out which website is being viewed from the domain, using the
**Domain** field on each website in the back office.

## 2. Requirements

- A Linux server (Ubuntu 24.04 LTS or similar).
- Node.js 20 or newer (22 LTS recommended; tested on 22 and 26).
- MySQL 8.0 or newer (8.4 LTS recommended; tested on 9.6). MariaDB 10.5+ should also work but has
  not been tested.
- nginx, and an HTTPS certificate for every domain (for example from Let's Encrypt via certbot).
- An SMTP mailbox for booking confirmation emails.
- A Stripe account for each set of websites that takes payments.
- Optional: a ClickSend account for SMS, and a Tawk.to property for live chat.

## 3. Install

```bash
# as a non-root user, e.g. /srv/booking
cd server && npm ci --omit=dev
cd ../client && npm ci && npm run build      # produces client/dist
```

`client/.env.production` is read at build time. The default `VITE_API_BASE_URL=/api/v1` suits the
same-origin setup below. Set `VITE_TAWK_PROPERTY_ID` there if you use Tawk.to live chat. Rebuild the
client after changing anything in this file.

## 4. Database

Follow `server/sql/HOWTO.txt`:

- **Fresh install:** create the database and load `server/sql/schema.sql`.
- **Moving the existing booking database:** dump it, load it, then run the scripts in
  `server/sql/patches/` in order. Do not skip `002-roles.sql`. Without it, new operator, driver and
  supplier logins are given the Admin role. It also turns the legacy per-operator "Admin" logins
  (Admin users with an operator or airport set) into Operators, so they keep seeing only their own
  operator's bookings.

Create a dedicated database user with rights on this database only, and don't let the API use
`root`.

## 5. Configure the API

```bash
cp server/.env.production.example server/.env.production
chmod 600 server/.env.production
```

| Setting | Required | Notes |
|---|---|---|
| `NODE_ENV` | yes | `production` |
| `PORT` | yes | Local port the API listens on, e.g. `5000`. |
| `MYSQL_HOST`, `MYSQL_PORT`, `MYSQL_USER`, `MYSQL_PASSWORD`, `MYSQL_DATABASE` | yes | Database connection. |
| `JWT_SECRET` | yes | Generate with `openssl rand -hex 48`. The API will not start without a strong value. Changing it signs everyone out. |
| `CLIENT_URL` | yes | The main staff URL, e.g. `https://admin.example.com`. Each website's Domain is also allowed automatically. |
| `CORS_ORIGINS` | no | Extra allowed origins, comma separated. |
| `STRIPE_WEBHOOK_SECRET` | yes, for card payments | See step 9. |
| `STRIPE_SECRET_KEY`, `STRIPE_PUBLISHABLE_KEY` | no | Fallback keys for websites that have none of their own. Websites normally hold their own keys (step 8). |
| `DEFAULT_CURRENCY` | no | Defaults to `gbp`. |
| `PUBLIC_BOOKING_FEE_AMOUNT` | no | Booking fee added to public bookings. Defaults to `1.95`; set `0` to turn it off. |
| `PRICING_CALENDAR_TIMEZONE` | no | Defaults to `Europe/London`. |
| `REFRESH_COOKIE_SECURE`, `REFRESH_COOKIE_SAMESITE` | no | Leave at the production defaults (`true`, `lax`) for the same-origin setup. |
| `TRUST_PROXY` | no | Which proxy may report the visitor's IP address. The default, `loopback`, suits nginx on the same server. If the proxy runs elsewhere, set its address. Rate limits rely on this. |
| `PUBLIC_WEBSITE_HOST_MAP` | no | `host=websiteId` pairs, when a domain must map to a website whose Domain field differs. |
| `CLICKSEND_USERNAME`, `CLICKSEND_API_KEY`, `CLICKSEND_FROM` | no | SMS from the booking screen. Without `CLICKSEND_FROM` the ClickSend account's default sender is used. |

SMTP settings are not in this file: set them in the back office under **Settings** (step 8).

## 6. Create the first staff login

```bash
cd server
NODE_ENV=production npm run create-admin -- you@example.com "First" "Last"
```

A random password is printed once. To choose one instead, set `ADMIN_PASSWORD` (12+ characters) on
the same command. There is no default account. Never run `npm run seed` in production: it loads demo
data, and it refuses to run when `NODE_ENV=production`.

## 7. Run the API and the proxy

Example systemd unit, `/etc/systemd/system/booking-api.service`:

```ini
[Unit]
Description=Booking API
After=network.target mysql.service

[Service]
User=booking
WorkingDirectory=/srv/booking/server
ExecStart=/usr/bin/node src/server.js
Environment=NODE_ENV=production
Restart=always

[Install]
WantedBy=multi-user.target
```

```bash
sudo systemctl enable --now booking-api
curl -s http://127.0.0.1:5000/api/v1/health    # {"success":true,...}
```

Uploaded logos are stored in `server/uploads/`, so the service user must be able to write there.

Example nginx site, listing every domain that serves the system:

```nginx
server {
    listen 443 ssl http2;
    server_name admin.example.com parking-site-one.co.uk parking-site-two.co.uk;
    # ssl_certificate / ssl_certificate_key from certbot

    root /srv/booking/client/dist;
    client_max_body_size 5m;

    # client/public → dist: robots.txt and sitemap.xml are served via try_files $uri
    gzip on;
    gzip_types text/css application/javascript application/xml text/plain;

    location /api/ {
        proxy_pass http://127.0.0.1:5000;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    location / {
        try_files $uri $uri/ /index.html;
    }
}
```

**SEO notes**

- After each client build, `dist/robots.txt` and `dist/sitemap.xml` are copied from `client/public/`.
  `try_files $uri` serves them with the correct content type instead of returning the SPA shell.
- Include **www** on the TLS certificate (or redirect www → apex) so `https://www…` does not fail SSL.
- The React app still returns `index.html` for unknown paths (HTTP 200). Fixing soft 404s needs a
  prerender service or custom nginx rules; crawlers rely on the sitemap for the real URLs.
- In **Domains**, set **Web name**, **Page title**, **Meta description (SEO)**, **Introduction**,
  and **Why choose** for each site. Restarting the API applies `meta_description` if the column
  was missing (`ensureSchema`).

```nginx
server {
    listen 80;
    server_name admin.example.com parking-site-one.co.uk parking-site-two.co.uk;
    return 301 https://$host$request_uri;
}
```

## 8. Set up in the back office

Sign in at `https://<your admin domain>/admin/login`, change your password, then:

1. **Settings:** SMTP host, user, password and port; BCC address for booking copies; capacity limit.
   Like the Stripe keys, the SMTP password is write-only: after saving, the form only shows that
   one is saved, and leaving it blank keeps it.
2. **Domains:** one entry per public website. The Domain field must match the site's real host
   name. Add that site's Stripe secret and publishable keys. The secret key is write-only: after
   saving, the form only shows that one is saved. Leave **Payment redirection** on **Self**.
3. **Operators**, then **Products** and **Manage range** (prices, date ranges, close-outs).
4. **Users:** add staff with the least access they need, and set the **operator** and/or **airport**
   on every login that is not a full admin (see Roles and access below).

`docs/USER_GUIDE.md` explains how websites, products, operators and suppliers fit together.

### Roles and access

| Role | Sees | Can change |
|---|---|---|
| Admin | Everything | Everything: users, settings, websites and their Stripe keys, operators, suppliers and their API tokens, promotions, invoices, booking imports |
| Operator | Bookings, reports and products for their operator and/or airport | Those bookings and products (including prices), reviews |
| Agent | Bookings and reports for their operator and/or airport | Nothing |
| Driver | The booking list for their operator and/or airport | Nothing |
| Supplier | Third-party (supplier API) bookings | Nothing |

Operator, agent and driver logins only see data for the **operator** and **airport** set on the
login. A login with neither set sees no bookings at all. Setting an operator or airport on an admin
limits that admin in the same way.

The public endpoints have attempt limits. Sign-in allows 10 failed attempts per IP address every 15
minutes, card payments 20 per 15 minutes, the contact form 5 per hour and reviews 10 per hour. The
counts are kept in the API's memory, so they reset when it restarts and assume a single API process.

## 9. Stripe webhook

In each Stripe account's dashboard, add a webhook endpoint:

- URL: `https://<any of your domains>/api/v1/webhooks/stripe`
- Events: `payment_intent.succeeded`, `payment_intent.payment_failed`, `charge.refunded`

Put the endpoint's signing secret in `STRIPE_WEBHOOK_SECRET` and restart the API. If your websites
use more than one Stripe account, add an endpoint in each account and list all the signing secrets,
separated by commas. Webhooks work whether the Stripe keys are set per website or on the server.

How card payments behave:

- A booking is created when the customer starts paying, then marked paid (and the confirmation
  email sent once) by the webhook or the payment return page, whichever comes first.
- A card payment not completed within an hour is cancelled with the reason "Card payment not
  completed", so it stops holding a space. If the payment still succeeds later, the webhook
  restores the booking.

## 10. Scheduled job

Return-date reminder emails are sent by a daily job:

```cron
0 8 * * * cd /srv/booking/server && NODE_ENV=production /usr/bin/node scripts/reminder-emails.js
```

## 11. Backups

Back up both the database and `server/uploads/` every day, and test restoring them.

```bash
mysqldump --single-transaction booking > booking-$(date +%F).sql
```

## 12. Go-live checklist

- [ ] Every non-admin login has an operator and/or airport set.
- [ ] Health check returns OK over HTTPS on every domain.
- [ ] First admin signed in and password changed. No demo data present.
- [ ] Settings: SMTP works (make a test booking and check the confirmation and BCC copy arrive).
- [ ] Each website opens on its own domain with the right name, logo and colours.
- [ ] A full booking paid with Stripe **test** keys and test card `4242 4242 4242 4242` shows as paid.
- [ ] A refund made in Stripe shows on the booking (webhook working).
- [ ] Live Stripe keys entered on each website, and the test booking removed.
- [ ] Reminder job scheduled; backups running.
- [ ] DNS for each domain moved to the new server last, once everything above passes.
