import { test } from "node:test";
import assert from "node:assert/strict";
import {
  computeParkingSubtotal,
  findCloseOutMessage,
  parkingTotalFromBand,
  quoteProductStay
} from "../src/services/productPricingQuoteService.js";

test("computeParkingSubtotal counts departure and return days inclusively, like the legacy app", () => {
  const product = { dailyRate: 10, rateBands: [], dateRanges: [] };
  const r = computeParkingSubtotal(product, new Date("2025-06-01T12:00:00"), new Date("2025-06-03T12:00:00"));
  assert.equal(r.days, 3);
  assert.equal(r.parkingSubtotal, 30);
});

test("parkingTotalFromBand exact tier by day count", () => {
  const band = {
    name: "Std",
    dailyRate: 10,
    dayRate: 99,
    tiers: [{ name: "3", dailyRate: 5, dayRate: 42 }]
  };
  assert.equal(parkingTotalFromBand(band, 3), 42);
});

test("parkingTotalFromBand N+ minimum days", () => {
  const band = {
    name: "Std",
    dailyRate: 10,
    dayRate: 50,
    tiers: [
      { name: "3+ days", dailyRate: 9, dayRate: 80 },
      { name: "7+ days", dailyRate: 8, dayRate: 60 }
    ]
  };
  assert.equal(parkingTotalFromBand(band, 5), 80);
  assert.equal(parkingTotalFromBand(band, 10), 60);
});

test("computeParkingSubtotal falls back to dailyRate without ranges", () => {
  const product = { dailyRate: 12, rateBands: [], dateRanges: [] };
  const r = computeParkingSubtotal(product, new Date("2025-03-10"), new Date("2025-03-12"));
  assert.equal(r.pricingMode, "daily-fallback");
  assert.equal(r.days, 3);
  assert.equal(r.parkingSubtotal, 36);
});

test("findCloseOutMessage type 1 blocks arrival in window", () => {
  const product = {
    closeOuts: [
      {
        closeOutType: 1,
        dateFrom: new Date("2025-07-01T00:00:00.000Z"),
        dateTo: new Date("2025-07-10T23:59:59.999Z")
      }
    ]
  };
  const msg = findCloseOutMessage(product, new Date("2025-07-05"), new Date("2025-07-20"));
  assert.ok(msg);
});

test("quoteProductStay rejects unknown addon id", async () => {
  const product = {
    dailyRate: 10,
    rateBands: [],
    dateRanges: [],
    closeOuts: [],
    addons: [{ _id: "507f1f77bcf86cd799439011", name: "Wash", price: 5, active: true }]
  };
  const q = await quoteProductStay(product, {
    departureAt: "2025-01-05T00:00:00.000Z",
    returnAt: "2025-01-07T00:00:00.000Z",
    addonIds: ["deadbeefdeadbeefdeadbeef"]
  });
  assert.equal(q.blocked, true);
});
