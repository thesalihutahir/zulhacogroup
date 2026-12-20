import { test } from "node:test";
import assert from "node:assert/strict";
import { filterOrders, boardColumns, boardDivision, orderListRow } from "../lib/core/orders-list.js";

const rows = [
  { ref: "ZG-1", name: "Kano Traders", status: "in_production", division: "prints" },
  { ref: "ZG-2", name: "Amina", status: "completed", division: "apparel" },
];

test("finished orders are hidden unless asked for; search by order or customer", () => {
  assert.deepEqual(filterOrders(rows).map((r) => r.ref), ["ZG-1"]);
  assert.deepEqual(filterOrders(rows, { showDone: true, q: "amina" }).map((r) => r.ref), ["ZG-2"]);
  assert.deepEqual(filterOrders(rows, { showDone: true, division: "apparel" }).map((r) => r.ref), ["ZG-2"]);
});

test("board: the division's workflow then On hold; first division present by default", () => {
  const cols = boardColumns("prints").map((c) => c.id);
  assert.equal(cols[2], "proof_sent");
  assert.equal(cols.at(-1), "on_hold");
  assert.equal(boardColumns("aid")[0].id, "confirmed"); // core flow
  assert.equal(boardDivision(rows, ""), "prints");
  assert.equal(boardDivision(rows, "apparel"), "apparel");
  assert.equal(orderListRow({ id: "o", customer: { name: "X" } }).dueDate, "");
});
