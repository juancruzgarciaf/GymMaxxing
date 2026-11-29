const { test } = require("node:test");
const assert = require("node:assert/strict");
require("ts-node/register/transpile-only");

const calls = [];
const subscription = { id_suscripcion: 1, plan: "monthly", estado: "pending", moneda: "ARS", monto: 100 };
let pendingSubscription = null;
const pool = { query: async (sql, params) => {
  calls.push({ sql, params });
  if (sql.includes("usuario_id = $1 AND estado = 'pending'")) return { rows: pendingSubscription ? [pendingSubscription] : [] };
  return sql.includes("external_reference =") ? { rows: [subscription] } : { rows: [], rowCount: 1 };
} };
require.cache[require.resolve("../src/db.ts")] = { exports: { pool } };
process.env.MP_ACCESS_TOKEN = "test-only";
const service = require("../src/services/subscription.service");

test("authorization alone stays pending and preserves a concurrent activation", async () => {
  calls.length = 0;
  global.fetch = async () => ({ ok: true, json: async () => ({
    external_reference: "ref", status: "authorized", auto_recurring: { currency_id: "ARS", transaction_amount: 100 },
  }) });
  await service.processPreapprovalNotification("preapproval", "event", {});
  const update = calls.at(-1);
  assert.equal(update.params[0], "pending");
  assert.equal(update.params[5], true);
  assert.match(update.sql, /estado = 'active'/);
});

test("reconciliation checks only the current user and verifies the invoice before activation", async () => {
  calls.length = 0;
  pendingSubscription = { ...subscription, mp_preapproval_id: "preapproval" };
  global.fetch = async (url) => ({ ok: true, json: async () => {
    const path = String(url);
    if (path.includes("authorized_payments/search")) return { results: [{ id: 8, payment: { status: "approved" } }] };
    if (path.includes("authorized_payments/")) return { preapproval_id: "preapproval", currency_id: "ARS", transaction_amount: 100, payment: { id: 2, status: "approved" } };
    return { external_reference: "ref", status: "authorized" };
  } });
  await service.reconcileUserSubscription(42);
  assert.deepEqual(calls[0].params, [42]);
  assert.ok(calls.some((call) => call.sql.includes("estado = 'active'")));
  pendingSubscription = null;
});

test("only an approved recurring payment with matching currency and amount activates", async () => {
  let status = "rejected";
  let amount = 100;
  global.fetch = async (url) => ({ ok: true, json: async () => String(url).includes("authorized_payments")
    ? { preapproval_id: "preapproval", currency_id: "ARS", transaction_amount: amount, payment: { id: 2, status } }
    : { external_reference: "ref", status: "authorized" } });
  calls.length = 0;
  await service.processAuthorizedPaymentNotification("invoice", "event", {});
  assert.equal(calls.length, 0);
  status = "approved";
  amount = 99;
  await service.processAuthorizedPaymentNotification("invoice", "event", {});
  assert.equal(calls.length, 1);
  calls.length = 0;
  amount = 100;
  await service.processAuthorizedPaymentNotification("invoice", "event", {});
  assert.match(calls.at(-1).sql, /estado = 'active'/);
});
