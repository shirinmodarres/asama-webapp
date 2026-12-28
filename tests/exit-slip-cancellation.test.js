/* eslint-disable @typescript-eslint/no-require-imports */
const test = require("node:test");
const assert = require("node:assert/strict");
const { canCancelExitSlip, exitSlipStatusLabel } = require("../lib/domain/exit-slip-cancellation");

const slip = (fields = {}) => ({ status: "issued", deliveryConfirmed: false, ...fields });

test("only an issued, undelivered slip of a normal order can be cancelled", () => {
  assert.equal(canCancelExitSlip({ orderType: "normal" }, slip()), true);
  assert.equal(canCancelExitSlip({ orderType: "normal" }, slip({ status: "cancelling" })), true);
  assert.equal(canCancelExitSlip({ orderType: "normal" }, slip({ deliveryConfirmed: true })), false);
  assert.equal(canCancelExitSlip({ orderType: "normal" }, slip({ status: "cancelled" })), false);
  assert.equal(canCancelExitSlip({ orderType: "store" }, slip()), false);
  assert.equal(canCancelExitSlip({ orderType: "naja" }, slip()), false);
});

test("slip status labels", () => {
  assert.equal(exitSlipStatusLabel(slip()), "صادرشده");
  assert.equal(exitSlipStatusLabel(slip({ deliveryConfirmed: true })), "تحویل تأییدشده");
  assert.equal(exitSlipStatusLabel(slip({ status: "cancelled" })), "ابطال‌شده");
});

test("the unshipped rest can be closed only on a partly shipped, non-NAJA order", () => {
  const { canCloseOrderRemaining } = require("../lib/domain/exit-slip-cancellation");
  assert.equal(canCloseOrderRemaining({ orderType: "normal", warehouseStatus: "partialDispatch" }), true);
  assert.equal(canCloseOrderRemaining({ orderType: "store", warehouseStatus: "partialDispatch" }), true);
  assert.equal(canCloseOrderRemaining({ orderType: "naja", warehouseStatus: "partialDispatch" }), false);
  assert.equal(canCloseOrderRemaining({ orderType: "normal", warehouseStatus: "dispatchIssued" }), false);
});
