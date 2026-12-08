import { connectDatabase } from "./database.js";
import { getKnex } from "../db/knex.js";
import { T } from "../db/tables.js";
import { Booking } from "../models/Booking.js";
import { Product } from "../models/Product.js";
import { Review } from "../models/Review.js";
import { Operator } from "../models/Operator.js";
import { Supplier } from "../models/Supplier.js";
import { Promotion } from "../models/Promotion.js";
import { generateSupplierAccessToken } from "../utils/supplierToken.js";

/** Demo data for local development only. Create real logins with `npm run create-admin`. */
const seed = async () => {
  if (process.env.NODE_ENV === "production") {
    throw new Error("The seed script loads demo data and must not run in production.");
  }
  await connectDatabase();


  const operatorsCount = await Operator.countDocuments();
  if (operatorsCount === 0) {
    await Operator.insertMany([
      {
        description: "Main Luton operator",
        parked: "On-site",
        capacity: 200,
        status: "active",
        getLimiterTime: ""
      },
      {
        description: "Heathrow partner",
        parked: "Off-site",
        capacity: 350,
        status: "active",
        getLimiterTime: ""
      }
    ]);
  }

  const suppliersCount = await Supplier.countDocuments();
  if (suppliersCount === 0) {
    await Supplier.create({
      name: "Demo supplier",
      code: "SP-DEMO",
      status: "active",
      accessToken: generateSupplierAccessToken(42)
    });
  }

  const promoExists = await Promotion.findOne({ code: "DEMO10" });
  if (!promoExists) {
    const validFrom = new Date();
    const validTo = new Date();
    validTo.setFullYear(validTo.getFullYear() + 1);
    await Promotion.create({
      code: "DEMO10",
      promotionalName: "Demo 10% off",
      amount: 10,
      discountType: "percent",
      validFrom,
      validTo,
      website: "default"
    });
  }

  const productsCount = await Product.countDocuments();
  if (productsCount === 0) {
    await Product.insertMany([
      {
        code: "LTN-MG-01",
        name: "Luton Meet & Greet",
        airport: "Luton",
        location: "Terminal 1",
        parkingType: "meet-and-greet",
        capacity: 200,
        dailyRate: 12.5,
        features: ["CCTV", "24/7 Staff", "Fully Insured"]
      },
      {
        code: "LHR-PR-01",
        name: "Heathrow Park & Ride",
        airport: "Heathrow",
        location: "Off-Airport",
        parkingType: "park-and-ride",
        capacity: 300,
        dailyRate: 9.99,
        features: ["Shuttle every 15 min", "EV charging"]
      }
    ]);
  }

  const db = getKnex();
  await db(T.products)
    .where({ product_code: "LTN-MG-01" })
    .where(function emptySupplier() {
      this.whereNull("parent").orWhere("parent", "");
    })
    .update({ parent: "SP-DEMO" });

  const luton = await Product.findOne({ code: "LTN-MG-01" });
  if (luton && (!luton.rateBands || luton.rateBands.length === 0)) {
    luton.rateBands = [
      {
        name: "Standard",
        dailyRate: 12.5,
        dayRate: 12.5,
        tiers: [{ name: "7+ days", dailyRate: 11, dayRate: 11 }]
      }
    ];
    luton.addons = [{ name: "Car wash", price: 15, description: "Return valet", active: true }];
    await luton.save();
  }

  const lutonForRange = await Product.findOne({ code: "LTN-MG-01" });
  if (
    lutonForRange?.rateBands?.length &&
    (!lutonForRange.dateRanges || lutonForRange.dateRanges.length === 0)
  ) {
    const bid = lutonForRange.rateBands[0]._id;
    const y = new Date().getUTCFullYear();
    lutonForRange.dateRanges = [
      {
        dateFrom: new Date(Date.UTC(y, 0, 1, 0, 0, 0, 0)),
        dateTo: new Date(Date.UTC(y + 2, 11, 31, 23, 59, 59, 999)),
        monday: String(bid),
        tuesday: String(bid),
        wednesday: String(bid),
        thursday: String(bid),
        friday: String(bid),
        saturday: String(bid),
        sunday: String(bid)
      }
    ];
    await lutonForRange.save();
  }

  const product = await Product.findOne({ code: "LTN-MG-01" });
  if (product) {
    const bookingsCount = await Booking.countDocuments();
    if (bookingsCount === 0) {
      await Booking.insertMany([
        {
          bookingRef: "BK-10000001",
          customerName: "James Walker",
          email: "james@example.com",
          phone: "+447700900001",
          vehicleReg: "AB12CDE",
          vehicleMake: "BMW",
          vehicleModel: "3 Series",
          departureAt: new Date(),
          returnAt: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000),
          days: 3,
          passengers: 2,
          product: product._id,
          airport: product.airport,
          status: "confirmed",
          paymentStatus: "paid",
          totalPrice: 37.5,
          source: "website"
        },
        {
          bookingRef: "BK-10000002",
          customerName: "Olivia Smith",
          email: "olivia@example.com",
          phone: "+447700900002",
          vehicleReg: "XY99XYZ",
          departureAt: new Date(),
          returnAt: new Date(Date.now() + 5 * 24 * 60 * 60 * 1000),
          days: 5,
          passengers: 1,
          product: product._id,
          airport: product.airport,
          status: "refunded",
          paymentStatus: "refunded",
          totalPrice: 62.5,
          source: "agent"
        }
      ]);
    }
  }

  const firstBooking = await Booking.findOne();
  if (firstBooking) {
    await Review.findOneAndUpdate(
      { reference: firstBooking.bookingRef },
      {
        reference: firstBooking.bookingRef,
        websiteCode: "default",
        booking: firstBooking._id,
        customerName: firstBooking.customerName,
        airport: firstBooking.airport,
        rating: 5,
        description: "Smooth process and very professional team.",
        status: "published"
      },
      { upsert: true }
    );
  }


  console.log("Seed complete");
  process.exit(0);
};

seed().catch((error) => {
  console.error(error);
  process.exit(1);
});
