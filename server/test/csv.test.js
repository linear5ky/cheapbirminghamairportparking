import { test } from "node:test";
import assert from "node:assert/strict";
import { escapeCsvCell, rowsToCsv } from "../src/utils/csv.js";

test("escapeCsvCell quotes special characters", () => {
  assert.equal(escapeCsvCell('say "hello"'), '"say ""hello"""');
  assert.equal(escapeCsvCell("a,b"), '"a,b"');
});

test("rowsToCsv joins rows", () => {
  const csv = rowsToCsv([
    ["a", "b"],
    [1, 2]
  ]);
  assert.equal(csv, "a,b\r\n1,2");
});
