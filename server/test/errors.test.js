import { test } from "node:test";
import assert from "node:assert/strict";
import { errorHandler } from "../src/middleware/errorHandler.js";
import { AppError, clientMessage } from "../src/utils/AppError.js";

const run = (err) => {
  const res = {
    headersSent: false,
    statusCode: 0,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    }
  };
  const originalError = console.error;
  console.error = () => {};
  try {
    errorHandler(err, { method: "GET", path: "/x" }, res, () => {});
  } finally {
    console.error = originalError;
  }
  return res;
};

test("server errors reach the client only as a generic message", () => {
  const res = run(new Error("ER_NO_SUCH_TABLE: Table 'booking.tbl_x' doesn't exist"));
  assert.equal(res.statusCode, 500);
  assert.doesNotMatch(res.body.message, /ER_|tbl_|Table/);
});

test("client errors keep their message", () => {
  const res = run(new AppError("Booking not found", 404));
  assert.equal(res.statusCode, 404);
  assert.equal(res.body.message, "Booking not found");
});

test("clientMessage only passes through deliberate 4xx messages", () => {
  assert.equal(clientMessage(new AppError("Code already exists", 409), "fallback"), "Code already exists");
  assert.equal(clientMessage(new AppError("boom", 500), "fallback"), "fallback");
  assert.equal(clientMessage(new Error("ER_DUP_ENTRY ..."), "fallback"), "fallback");
});
