# Global Booking

Airport and port parking booking system: a staff back office and the public booking pages for
each parking website, with Stripe card payments.

It runs on a server (for example a Linux VPS) with Node.js and MySQL behind a web server such as
nginx. It is not a set of files to upload to shared web hosting. See [docs/GO_LIVE.md](docs/GO_LIVE.md).

- `client/`: React 18 single-page app (Vite, Tailwind). Public booking at `/`, staff back office at `/admin`.
- `server/`: Node.js API (Express 4, knex, MySQL), served under `/api/v1`.
- `server/sql/`: database schema, upgrade patches for a legacy database, and `HOWTO.txt`.
- `docs/`: [Go-live guide](docs/GO_LIVE.md), [User guide](docs/USER_GUIDE.md) and [Data model](docs/DATA_MODEL.md) (every table and how they link).

The API reads and writes the same `tbl_*` MySQL tables as the earlier PHP booking app (called
`reference-app` in some code comments; it is not part of this repository), so an existing
booking database can be moved across. See `server/sql/HOWTO.txt`.

## Run it locally

Requirements: Node.js 20 or newer (tested on 22 and 26) and MySQL 8.0 or newer (tested on 9.6).

```bash
# 1. Database
mysql -u root -p -e "CREATE DATABASE booking CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci"
mysql -u root -p booking < server/sql/schema.sql

# 2. API (http://localhost:5000)
cd server
cp .env.development.example .env.development   # set MYSQL_* and JWT_SECRET (openssl rand -hex 48)
npm ci
npm run db:migrate
npm run create-admin -- you@example.com        # prints a one-time password
npm run seed                                   # optional demo operators, products and bookings
npm run dev

# 3. Client (http://localhost:5173)
cd ../client
npm ci
npm run dev
```

Sign in at http://localhost:5173/admin/login.

## Tests and lint

```bash
cd server
npm test
npm run lint
```

## Going live

Follow [docs/GO_LIVE.md](docs/GO_LIVE.md).
