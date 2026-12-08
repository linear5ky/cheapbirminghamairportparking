import { Link } from "react-router-dom";

const setupOrder = [
  {
    step: "1",
    item: "Users",
    why: "Create admin/staff accounts and role permissions before anything else."
  },
  {
    step: "2",
    item: "Domains (Websites)",
    why: "Each website defines a brand/channel and short code used by products and bookings."
  },
  {
    step: "3",
    item: "Operators (optional)",
    why: "Use when products need operational ownership, shared capacity, or limiter rules."
  },
  {
    step: "4",
    item: "Suppliers (optional API)",
    why: "Needed only when third-party supplier systems push bookings to your API."
  },
  {
    step: "5",
    item: "Products",
    why: "Products are the sellable parking offers shown in public checkout and Add booking."
  },
  {
    step: "6",
    item: "Product Pricing (Manage range)",
    why: "Bands/ranges/close-outs must exist or booking search returns no valid quote."
  }
];

const sectionMap = [
  {
    title: "Dashboard",
    explanation: "Quick health view of booking volume, revenue trends, and recent activity.",
    steps: [
      "Open Dashboard and choose a date preset (7, 30, 90 days, or custom).",
      "Set status filter if you only want specific booking states.",
      "Use Refresh to reload metrics after changing filters.",
      "Review Recent bookings to spot issues before moving into Bookings."
    ]
  },
  {
    title: "Bookings",
    explanation:
      "Operational queue for creating and managing reservations. Every booking ties to one product and dates.",
    steps: [
      "Go to Bookings and choose All bookings or Supplier bookings.",
      "For new reservations, open Add booking and select Airport (supplier code).",
      "Pick dates, choose a priced product, then complete customer and payment fields.",
      "Use booking actions to review, update status, or manage follow-up."
    ]
  },
  {
    title: "Products",
    explanation:
      "Catalogue of what you sell: availability, operator assignment, supplier/airport code, and website exclusivity.",
    steps: [
      "Open Products and click Add product (or edit an existing product).",
      "Complete key info, airport/supplier parent code, operator, and availability rules.",
      "Set website exclusivity only when a product should be visible on one website.",
      "Save product, then open Manage range to configure pricing."
    ]
  },
  {
    title: "Domains",
    explanation:
      "Brand configuration for each website/channel. A website controls public branding and product visibility scope.",
    steps: [
      "Open Domains and create a website with domain, short code, and brand details.",
      "Confirm payment and contact fields are set for that channel.",
      "Use the website id/short code consistently when testing products and booking flows.",
      "Edit existing domains when branding or payment keys change."
    ]
  },
  {
    title: "Operators",
    explanation: "Parking provider entities used by products for operational grouping and capacity logic.",
    steps: [
      "Create operators when products need grouped operational control.",
      "Assign an operator to relevant products in the product editor.",
      "Review capacity and limiter-related settings linked to those products."
    ]
  },
  {
    title: "Suppliers",
    explanation:
      "API partner records for external systems. Distinct from the product supplier/airport parent code.",
    steps: [
      "Use Suppliers only for external API partners sending booking data.",
      "Create supplier code/token details and share with integration partner.",
      "Do not confuse this with Product parent (airport/supplier) field."
    ]
  },
  {
    title: "Promotions + Agents",
    explanation: "Marketing controls for discount behaviour and reporting dimensions.",
    steps: [
      "Create Agents first if promotions need agent-level reporting.",
      "Create or edit promotion rules, validity windows, and channel restrictions.",
      "Test promo flow from booking journey and confirm impact in reports."
    ]
  },
  // {
  //   title: "Reports",
  //   explanation: "Performance and operational analysis by period, status, source, and airport.",
  //   steps: [
  //     "Choose date range and optional filters (airport, status, channel).",
  //     "Run reports and review booking totals, revenue, and refund numbers.",
  //     "Use airport/channel and hourly tables to support operations planning.",
  //     "Open Promotions report for code-level marketing performance."
  //   ]
  // },
  {
    title: "Settings + Audit Log",
    explanation:
      "Control panel and traceability. Audit Log helps verify who changed critical setup values.",
    steps: [
      "Apply configuration changes in Settings with controlled access.",
      "Use Audit Log to verify who changed records and when.",
      "Check audit entries after key updates to domains, users, or pricing."
    ]
  }
];

const connectionFlow = [
  "Domain (website) is created with a short code.",
  "Products are configured and linked to supplier/airport codes, optional operator, and optional exclusive website.",
  "Pricing ranges are added to each product so quotes can be calculated.",
  "Customer or admin creates a booking that selects one priced product for chosen dates.",
  "Reports aggregate booking outcomes by website, product, source, and status."
];

export const AdminManualPage = () => {
  return (
    <div className="space-y-6">
      <header className="card bg-gradient-to-br from-brand-900 via-brand-700 to-brand-500 text-white">
        <p className="text-xs font-semibold uppercase tracking-wider text-brand-100">Admin guide</p>
        <h1 className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">Documentation</h1>
        <p className="mt-3 max-w-3xl text-sm text-brand-50/95">
          Complete admin documentation for setup, daily processes, and section-by-section operating steps.
        </p>
      </header>

      <section className="card">
        <h2 className="text-lg font-semibold text-slate-900">Recommended setup order</h2>
        <p className="mt-1 text-sm text-slate-600">
          Follow this sequence on a new environment to avoid missing dependencies during booking creation.
        </p>
        <ol className="mt-4 space-y-3">
          {setupOrder.map((row) => (
            <li key={row.step} className="rounded-xl border border-slate-200 bg-white px-4 py-3">
              <p className="text-sm font-semibold text-slate-900">
                Step {row.step}: {row.item}
              </p>
              <p className="mt-1 text-sm text-slate-600">{row.why}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="card">
        <h2 className="text-lg font-semibold text-slate-900">How sections connect</h2>
        <ol className="mt-4 space-y-2 text-sm text-slate-700">
          {connectionFlow.map((line) => (
            <li key={line} className="rounded-lg bg-slate-50 px-3 py-2">
              {line}
            </li>
          ))}
        </ol>
      </section>

      <section className="card">
        <h2 className="text-lg font-semibold text-slate-900">Section-by-section processes</h2>
        <p className="mt-1 text-sm text-slate-600">
          Use these steps as the standard process for carrying out work in each section.
        </p>
        <div className="mt-4 grid gap-3">
          {sectionMap.map((section) => (
            <article key={section.title} className="rounded-xl border border-slate-200 p-4">
              <h3 className="text-sm font-semibold text-slate-900">{section.title}</h3>
              <p className="mt-1 text-sm text-slate-600">{section.explanation}</p>
              <ol className="mt-3 list-decimal space-y-1 pl-5 text-sm text-slate-700">
                {section.steps.map((step) => (
                  <li key={`${section.title}-${step}`}>{step}</li>
                ))}
              </ol>
            </article>
          ))}
        </div>
      </section>

      <section className="card">
        <h2 className="text-lg font-semibold text-slate-900">Deep-dive documentation</h2>
        <p className="mt-2 text-sm text-slate-600">
          For a longer technical + business guide, see the repo document:
          <code className="ml-1 rounded bg-slate-100 px-1 py-0.5 text-xs">mern-app/docs/USER_GUIDE.md</code>.
        </p>
        <p className="mt-2 text-sm text-slate-600">
          You can also jump directly to key areas:{" "}
          <Link to="/admin/websites" className="font-medium text-brand-800 hover:underline">
            Domains
          </Link>{" "}
          /{" "}
          <Link to="/admin/products" className="font-medium text-brand-800 hover:underline">
            Products
          </Link>{" "}
          /{" "}
          <Link to="/admin/bookings" className="font-medium text-brand-800 hover:underline">
            Bookings
          </Link>
          .
        </p>
      </section>
    </div>
  );
};
