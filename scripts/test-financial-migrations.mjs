import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import postgres from "postgres";

const connectionString = process.env.FINANCIAL_TEST_DATABASE_URL;
if (!connectionString)
  throw new Error(
    "Set FINANCIAL_TEST_DATABASE_URL to a disposable local PostgreSQL database ending in _test.",
  );
const parsedUrl = new URL(connectionString);
const allowedHosts = new Set(["localhost", "127.0.0.1", "::1"]);
const databaseName = decodeURIComponent(parsedUrl.pathname.replace(/^\//, ""));
if (!allowedHosts.has(parsedUrl.hostname) || !databaseName.endsWith("_test")) {
  throw new Error(
    "Refusing to run: the test database must be loopback-only and its name must end in _test.",
  );
}

const root = new URL("../", import.meta.url).pathname;
const migrationFiles = [
  "20261203080000_create_financial_obligations.sql",
  "20261203082500_enforce_financial_obligation_order_model.sql",
  "20261203082600_create_customer_payment_entries.sql",
  "20261203091400_enforce_customer_payment_reversal_balance.sql",
  "20261203092300_create_customer_payment_allocations.sql",
  "20261203100000_add_financial_transaction_operations.sql",
];
const migrations = await Promise.all(
  migrationFiles.map((file) => readFile(`${root}supabase/migrations/${file}`, "utf8")),
);
const admin = postgres(connectionString, { max: 1, idle_timeout: 5 });
const sessionA = postgres(connectionString, { max: 1, idle_timeout: 5 });
const sessionB = postgres(connectionString, { max: 1, idle_timeout: 5 });
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const storeA = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
const storeB = "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb";
const ownerA = "10000000-0000-0000-0000-000000000001";
const ownerB = "20000000-0000-0000-0000-000000000002";
const actor = "30000000-0000-0000-0000-000000000003";
const customerA = "a1000000-0000-0000-0000-000000000001";
const customerB = "b1000000-0000-0000-0000-000000000001";
const order = (n) => `a2000000-0000-0000-0000-${String(n).padStart(12, "0")}`;
const installment = (n) => `c1000000-0000-0000-0000-${String(n).padStart(12, "0")}`;
const obligation = (n) => `d1000000-0000-0000-0000-${String(n).padStart(12, "0")}`;
const obligationStoreB = "d2000000-0000-0000-0000-000000000101";
const timestamp = "2026-12-02T12:00:00-03:00";

async function asOwner(client, ownerId, action) {
  return client.begin(async (tx) => {
    await tx.unsafe("SET LOCAL ROLE authenticated");
    await tx`SELECT set_config('request.jwt.claim.sub', ${ownerId}, true)`;
    return action(tx);
  });
}

async function asRole(client, role, action) {
  return client.begin(async (tx) => {
    await tx.unsafe(`SET LOCAL ROLE ${role}`);
    return action(tx);
  });
}

async function receipt(
  client,
  ownerId,
  storeId,
  customerId,
  amount,
  key,
  allocations = [],
  method = "pix",
) {
  const result = await asOwner(
    client,
    ownerId,
    (tx) => tx`
    SELECT public.record_customer_payment_receipt(
      ${storeId}::uuid, ${customerId}::uuid, ${amount}::numeric,
      ${timestamp}::timestamptz, ${method}::text, ${key}::text,
      ${allocations}::jsonb, 'manual confirmation'::text
    ) AS result
  `,
  );
  return result[0].result;
}

async function allocate(client, ownerId, storeId, paymentId, allocations, key) {
  const result = await asOwner(
    client,
    ownerId,
    (tx) => tx`
    SELECT public.allocate_customer_payment_receipt(
      ${storeId}::uuid, ${paymentId}::uuid, ${allocations}::jsonb, ${key}::text
    ) AS result
  `,
  );
  return result[0].result;
}

async function reverseAllocation(client, ownerId, storeId, allocationId, amount, key) {
  const result = await asOwner(
    client,
    ownerId,
    (tx) => tx`
    SELECT public.reverse_customer_payment_allocation(
      ${storeId}::uuid, ${allocationId}::uuid, ${amount}::numeric, ${key}::text
    ) AS result
  `,
  );
  return result[0].result;
}

async function reverseReceipt(
  client,
  ownerId,
  storeId,
  paymentId,
  amount,
  key,
  allocationReversals = [],
) {
  const result = await asOwner(
    client,
    ownerId,
    (tx) => tx`
    SELECT public.reverse_customer_payment_receipt(
      ${storeId}::uuid, ${paymentId}::uuid, ${amount}::numeric,
      ${timestamp}::timestamptz, ${key}::text,
      ${allocationReversals}::jsonb, 'manual reversal'::text
    ) AS result
  `,
  );
  return result[0].result;
}

async function ownerTransaction(client, ownerId, callback) {
  return client.begin(async (tx) => {
    await tx.unsafe("SET LOCAL ROLE authenticated");
    await tx`SELECT set_config('request.jwt.claim.sub', ${ownerId}, true)`;
    return callback(tx);
  });
}

try {
  // Test-only database reset. The URL guard above prevents remote/non-test use.
  await admin.unsafe(`
    DROP SCHEMA IF EXISTS auth CASCADE;
    DROP SCHEMA public CASCADE;
    CREATE SCHEMA public;
    CREATE SCHEMA auth;
    DO $$ BEGIN
      IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname='anon') THEN CREATE ROLE anon; END IF;
      IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname='authenticated') THEN CREATE ROLE authenticated; END IF;
      IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname='service_role') THEN CREATE ROLE service_role BYPASSRLS; END IF;
    END $$;
    ALTER ROLE service_role BYPASSRLS;
    CREATE TABLE auth.users(id uuid PRIMARY KEY);
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
      SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
    $$;
    CREATE TABLE public.stores(id uuid PRIMARY KEY, owner_id uuid NOT NULL);
    CREATE TABLE public.customers(id uuid PRIMARY KEY, store_id uuid NOT NULL, UNIQUE(store_id, id));
    CREATE TABLE public.orders(
      id uuid PRIMARY KEY, store_id uuid NOT NULL, customer_id uuid,
      UNIQUE(store_id, id), UNIQUE(store_id, id, customer_id)
    );
    CREATE TABLE public.installments(
      id uuid PRIMARY KEY, store_id uuid NOT NULL, order_id uuid NOT NULL, customer_id uuid NOT NULL,
      UNIQUE(store_id, order_id, id), UNIQUE(store_id, order_id, customer_id, id)
    );
    GRANT USAGE ON SCHEMA public TO authenticated;
    GRANT SELECT ON public.stores TO authenticated;
  `);

  await admin`INSERT INTO auth.users(id) VALUES (${ownerA}), (${ownerB}), (${actor})`;
  await admin`INSERT INTO public.stores(id, owner_id) VALUES (${storeA}, ${ownerA}), (${storeB}, ${ownerB})`;
  await admin`INSERT INTO public.customers(id, store_id) VALUES (${customerA}, ${storeA}), (${customerB}, ${storeB})`;
  await admin`INSERT INTO public.orders(id, store_id, customer_id) VALUES
    (${order(1)}, ${storeA}, ${customerA}), (${order(2)}, ${storeA}, ${customerA}),
    (${order(3)}, ${storeA}, ${customerA}), (${order(4)}, ${storeA}, ${customerA}),
    (${order(5)}, ${storeA}, ${customerA}), (${order(6)}, ${storeA}, ${customerA}),
    (${order(7)}, ${storeA}, ${customerA}), (${order(8)}, ${storeA}, ${customerA}),
    (${order(101)}, ${storeB}, ${customerB})`;
  await admin`INSERT INTO public.installments(id, store_id, order_id, customer_id) VALUES
    (${installment(1)}, ${storeA}, ${order(1)}, ${customerA}),
    (${installment(5)}, ${storeA}, ${order(5)}, ${customerA}),
    (${installment(6)}, ${storeA}, ${order(6)}, ${customerA}),
    (${installment(7)}, ${storeA}, ${order(7)}, ${customerA}),
    (${installment(8)}, ${storeA}, ${order(8)}, ${customerA})`;

  for (let i = 0; i < migrationFiles.length; i++) {
    await admin.unsafe(migrations[i]);
    console.log(`PASS migration order: ${migrationFiles[i]}`);
  }

  await admin`INSERT INTO public.financial_obligations(id, store_id, customer_id, order_id, installment_id, amount, due_date)
    VALUES (${obligation(1)}, ${storeA}, ${customerA}, ${order(1)}, NULL, 100, DATE '2026-12-03'),
           (${obligation(2)}, ${storeA}, ${customerA}, ${order(2)}, NULL, 100, DATE '2026-12-03'),
           (${obligation(3)}, ${storeA}, ${customerA}, ${order(3)}, NULL, 100, DATE '2026-12-03'),
           (${obligation(4)}, ${storeA}, ${customerA}, ${order(4)}, NULL, 100, DATE '2026-12-03'),
           (${obligation(5)}, ${storeA}, ${customerA}, ${order(5)}, ${installment(5)}, 100, DATE '2026-12-03'),
           ('d2000000-0000-0000-0000-000000000101', ${storeB}, ${customerB}, ${order(101)}, NULL, 100, DATE '2026-12-03')`;

  // 1A constraints: both directions of mixed cash/installment are denied.
  await assert.rejects(
    admin`INSERT INTO public.financial_obligations(store_id, customer_id, order_id, installment_id, amount, due_date)
      VALUES (${storeA}, ${customerA}, ${order(1)}, ${installment(1)}, 10, DATE '2026-12-03')`,
    /cannot mix cash and installment/i,
  );
  await assert.rejects(
    admin`INSERT INTO public.financial_obligations(store_id, customer_id, order_id, installment_id, amount, due_date)
      VALUES (${storeA}, ${customerA}, ${order(5)}, NULL, 10, DATE '2026-12-03')`,
    /cannot mix cash and installment/i,
  );
  console.log("PASS 1A: mistura cash/installment negada nos dois sentidos.");

  // Opposite modalities contend on the same order discriminator. The first
  // insert keeps its transaction open while an independent session attempts
  // the incompatible model; the second must wait and then be rejected.
  let releaseModelInsert;
  let modelReadySignal;
  const modelReady = new Promise((resolve) => {
    modelReadySignal = resolve;
  });
  const modelGate = new Promise((resolve) => {
    releaseModelInsert = resolve;
  });
  const firstCashModel = sessionA.begin(async (tx) => {
    await tx`INSERT INTO public.financial_obligations
      (store_id,customer_id,order_id,installment_id,amount,due_date)
      VALUES (${storeA},${customerA},${order(7)},NULL,10,DATE '2026-12-03')`;
    modelReadySignal();
    await modelGate;
  });
  await modelReady;
  let mixedModelSettled = false;
  const competingInstallmentModel = sessionB`
    INSERT INTO public.financial_obligations
      (store_id,customer_id,order_id,installment_id,amount,due_date)
    VALUES (${storeA},${customerA},${order(7)},${installment(7)},10,DATE '2026-12-03')
  `.then(
    (value) => {
      mixedModelSettled = true;
      return value;
    },
    (error) => {
      mixedModelSettled = true;
      throw error;
    },
  );
  await wait(200);
  assert.equal(
    mixedModelSettled,
    false,
    "mixed model waits for the competing order discriminator insert",
  );
  releaseModelInsert();
  await firstCashModel;
  await assert.rejects(competingInstallmentModel, /cannot mix cash and installment/i);
  await admin`INSERT INTO public.financial_obligations
    (store_id,customer_id,order_id,installment_id,amount,due_date)
    VALUES (${storeA},${customerA},${order(8)},${installment(8)},10,DATE '2026-12-03')`;
  await assert.rejects(
    admin`INSERT INTO public.financial_obligations
    (store_id,customer_id,order_id,installment_id,amount,due_date)
    VALUES (${storeA},${customerA},${order(8)},NULL,10,DATE '2026-12-03')`,
    /cannot mix cash and installment/i,
  );
  console.log(
    "PASS 1A concorrência: modalidades incompatíveis serializadas em duas sessões; cada pedido independente mantém seu modelo.",
  );

  // 1D receipt: one real owner-entered receipt split across obligations, then
  // an idempotent retry and an exact-payload mismatch.
  const r1 = await receipt(sessionA, ownerA, storeA, customerA, 100, "receipt-1", [
    { obligation_id: obligation(1), amount: 40 },
    { obligation_id: obligation(2), amount: 30 },
  ]);
  assert.equal(r1.duplicate, false);
  assert.equal(r1.allocation_ids.length, 2);
  const r1Retry = await receipt(sessionA, ownerA, storeA, customerA, 100, " receipt-1 ", [
    { obligation_id: obligation(2), amount: 30 },
    { obligation_id: obligation(1), amount: 40 },
  ]);
  assert.equal(r1Retry.duplicate, true);
  assert.equal(r1Retry.payment_entry_id, r1.payment_entry_id);
  assert.deepEqual(r1Retry.allocation_ids, r1.allocation_ids);
  await assert.rejects(
    receipt(sessionA, ownerA, storeA, customerA, 101, "receipt-1", []),
    /idempotency key.*different/i,
  );
  console.log(
    "PASS 1D: recebimento real distribuído, chave normalizada e retry idempotente sem duplicar eventos.",
  );

  // Partial receipts cover one obligation over time; a receipt can be allocated later.
  const r2 = await receipt(sessionA, ownerA, storeA, customerA, 60, "receipt-2", [
    { obligation_id: obligation(1), amount: 60 },
  ]);
  const r3 = await receipt(sessionA, ownerA, storeA, customerA, 70, "receipt-3");
  const a3 = await allocate(
    sessionA,
    ownerA,
    storeA,
    r3.payment_entry_id,
    [{ obligation_id: obligation(2), amount: 70 }],
    "allocate-3",
  );
  assert.equal(a3.allocation_ids.length, 1);
  const r4 = await receipt(sessionA, ownerA, storeA, customerA, 50, "receipt-4");
  await assert.rejects(
    allocate(
      sessionA,
      ownerA,
      storeA,
      r4.payment_entry_id,
      [{ obligation_id: obligationStoreB, amount: 1 }],
      "cross-customer-obligation",
    ),
    /same store and customer|receipt customer and store/i,
  );
  console.log(
    "PASS 1D/1C: recebimentos parciais, distribuição posterior e validação de cliente/loja.",
  );

  // The payment reversal must fail atomically until enough related allocation
  // value is reversed. The successful reversal appends both event types.
  await assert.rejects(
    reverseReceipt(sessionA, ownerA, storeA, r1.payment_entry_id, 50, "bad-reversal", []),
    /reverse related allocations first|unallocated receipt balance/i,
  );
  const reversal = await reverseReceipt(
    sessionA,
    ownerA,
    storeA,
    r1.payment_entry_id,
    50,
    "receipt-reversal-1",
    [{ allocation_id: r1.allocation_ids[0], amount: 20 }],
  );
  assert.equal(reversal.duplicate, false);
  assert.equal(reversal.allocation_reversal_ids.length, 1);
  const reversalRetry = await reverseReceipt(
    sessionA,
    ownerA,
    storeA,
    r1.payment_entry_id,
    50,
    "receipt-reversal-1",
    [{ allocation_id: r1.allocation_ids[0], amount: 20 }],
  );
  assert.equal(reversalRetry.duplicate, true);
  assert.equal(reversalRetry.payment_reversal_id, reversal.payment_reversal_id);
  await assert.rejects(
    reverseReceipt(sessionA, ownerA, storeA, r2.payment_entry_id, 0.01, "reverse-excess", []),
    /reversal amount exceeds|unallocated receipt balance/i,
  );
  console.log(
    "PASS 1B/1C/1D: estorno compensatório, limite parcial, rejeição de excesso e atomicidade.",
  );

  // Standalone allocation correction is idempotent and append-only.
  const standaloneReversal = await reverseAllocation(
    sessionA,
    ownerA,
    storeA,
    a3.allocation_ids[0],
    10,
    "allocation-reversal-1",
  );
  const standaloneRetry = await reverseAllocation(
    sessionA,
    ownerA,
    storeA,
    a3.allocation_ids[0],
    10,
    "allocation-reversal-1",
  );
  assert.equal(standaloneReversal.duplicate, false);
  assert.equal(standaloneRetry.duplicate, true);
  assert.equal(standaloneRetry.allocation_reversal_id, standaloneReversal.allocation_reversal_id);

  // A cross-store owner cannot use another store's API; customers/obligations
  // remain scoped by composite references.
  await assert.rejects(
    receipt(sessionA, ownerB, storeA, customerA, 10, "wrong-owner", []),
    /not the owner/i,
  );
  const rStoreB = await receipt(sessionA, ownerB, storeB, customerB, 20, "receipt-store-b");
  await assert.rejects(
    allocate(
      sessionA,
      ownerB,
      storeB,
      rStoreB.payment_entry_id,
      [{ obligation_id: obligation(4), amount: 1 }],
      "cross-store-obligation",
    ),
    /same store and customer|receipt customer and store/i,
  );

  // RLS owner isolation and absence of direct SQL write grants, including the
  // service role. RPC EXECUTE is available only to authenticated owners.
  const ownerARead = await asOwner(
    sessionA,
    ownerA,
    (tx) => tx`SELECT id FROM public.customer_payment_entries`,
  );
  const ownerBRead = await asOwner(
    sessionA,
    ownerB,
    (tx) => tx`SELECT id FROM public.customer_payment_entries`,
  );
  assert(ownerARead.length > 0);
  assert.equal(ownerBRead.length, 1, "store B owner sees only its one receipt");
  await assert.rejects(
    asOwner(
      sessionA,
      ownerA,
      (tx) => tx`INSERT INTO public.customer_payment_entries
    (store_id,customer_id,entry_type,amount,effective_at,recorded_by,payment_method)
    VALUES (${storeA},${customerA},'receipt',1,${timestamp}::timestamptz,${ownerA},'pix')`,
    ),
    /permission denied/i,
  );
  await assert.rejects(
    asRole(
      sessionA,
      "service_role",
      (tx) => tx`INSERT INTO public.customer_payment_entries
    (store_id,customer_id,entry_type,amount,effective_at,recorded_by,payment_method)
    VALUES (${storeA},${customerA},'receipt',1,${timestamp}::timestamptz,${actor},'pix')`,
    ),
    /permission denied/i,
  );
  await assert.rejects(
    asRole(
      sessionA,
      "service_role",
      (tx) => tx`SELECT public.record_customer_payment_receipt(
    ${storeA},${customerA},1,${timestamp}::timestamptz,'pix','service-key','[]'::jsonb,NULL)`,
    ),
    /permission denied/i,
  );
  console.log(
    "PASS segurança: RLS por proprietário, sem escrita direta para authenticated/service_role e RPC somente authenticated.",
  );

  // Ledger immutability is enforced by database triggers even for the local DB owner.
  await assert.rejects(
    admin`UPDATE public.customer_payment_entries SET amount=amount WHERE id=${r1.payment_entry_id}`,
    /immutable/i,
  );
  await assert.rejects(
    admin`DELETE FROM public.customer_payment_allocations WHERE id=${r1.allocation_ids[0]}`,
    /immutable/i,
  );
  await assert.rejects(
    admin`UPDATE public.financial_operation_idempotency SET result_payload='{}'::jsonb WHERE store_id=${storeA} AND idempotency_key='receipt-1'`,
    /immutable/i,
  );
  console.log(
    "PASS imutabilidade: payment ledger, allocation ledger e registros de idempotência não podem ser alterados/apagados.",
  );

  // Two independent PostgreSQL sessions: a duplicate operation waits for the
  // first commit and receives the original result without duplicating entries.
  let signalReady;
  let releaseFirst;
  const ready = new Promise((resolve) => {
    signalReady = resolve;
  });
  const gate = new Promise((resolve) => {
    releaseFirst = resolve;
  });
  const firstDuplicate = sessionA.begin(async (tx) => {
    await tx.unsafe("SET LOCAL ROLE authenticated");
    await tx`SELECT set_config('request.jwt.claim.sub', ${ownerA}, true)`;
    const result = await tx`SELECT public.record_customer_payment_receipt(
      ${storeA},${customerA},25,${timestamp}::timestamptz,'cash','race-idempotency','[]'::jsonb,'manual confirmation') AS result`;
    signalReady(result[0].result);
    await gate;
  });
  const firstValue = await ready;
  let duplicateDone = false;
  const secondDuplicate = receipt(
    sessionB,
    ownerA,
    storeA,
    customerA,
    25,
    "race-idempotency",
    [],
    "cash",
  ).then((value) => {
    duplicateDone = true;
    return value;
  });
  await wait(200);
  assert.equal(
    duplicateDone,
    false,
    "second identical operation waits on the advisory transaction lock",
  );
  releaseFirst();
  await firstDuplicate;
  const secondValue = await secondDuplicate;
  assert.equal(secondValue.duplicate, true);
  assert.equal(secondValue.payment_entry_id, firstValue.payment_entry_id);
  console.log(
    "PASS concorrência: operações idênticas em duas sessões criaram um único recebimento.",
  );

  // Two concurrent partial reversals whose sum exceeds the receipt amount.
  const reversalRaceReceipt = await receipt(
    sessionA,
    ownerA,
    storeA,
    customerA,
    100,
    "race-reversal-receipt",
  );
  let releaseReceiptReversal;
  let receiptReversalReadySignal;
  const receiptReversalReady = new Promise((resolve) => {
    receiptReversalReadySignal = resolve;
  });
  const receiptReversalGate = new Promise((resolve) => {
    releaseReceiptReversal = resolve;
  });
  const firstReceiptReversal = ownerTransaction(sessionA, ownerA, async (tx) => {
    const result = await tx`SELECT public.reverse_customer_payment_receipt(
      ${storeA}, ${reversalRaceReceipt.payment_entry_id}, 70, ${timestamp}::timestamptz,
      'race-reversal-a', '[]'::jsonb, 'manual reversal') AS result`;
    receiptReversalReadySignal();
    await receiptReversalGate;
    return result[0].result;
  });
  await receiptReversalReady;
  let competingReceiptReversalSettled = false;
  const competingReceiptReversal = reverseReceipt(
    sessionB,
    ownerA,
    storeA,
    reversalRaceReceipt.payment_entry_id,
    70,
    "race-reversal-b",
  ).then(
    (value) => {
      competingReceiptReversalSettled = true;
      return value;
    },
    (error) => {
      competingReceiptReversalSettled = true;
      throw error;
    },
  );
  await wait(200);
  assert.equal(
    competingReceiptReversalSettled,
    false,
    "second reversal waits on the shared reversal-balance row",
  );
  releaseReceiptReversal();
  await firstReceiptReversal;
  await assert.rejects(
    competingReceiptReversal,
    /reversal amount exceeds|unallocated receipt balance/i,
  );
  console.log(
    "PASS 1B concorrência: duas reversões de R$ 70 sobre R$ 100 foram serializadas; a excedente foi rejeitada.",
  );

  // Two independent sessions compete for one obligation. The second waits and
  // then fails at the counter; the ledger and all counters remain consistent.
  const raceReceiptA = await receipt(
    sessionA,
    ownerA,
    storeA,
    customerA,
    100,
    "race-alloc-receipt-a",
  );
  const raceReceiptB = await receipt(
    sessionA,
    ownerA,
    storeA,
    customerA,
    100,
    "race-alloc-receipt-b",
  );
  let releaseAllocation;
  let allocationReadySignal;
  const allocationReady = new Promise((resolve) => {
    allocationReadySignal = resolve;
  });
  const allocationGate = new Promise((resolve) => {
    releaseAllocation = resolve;
  });
  const firstAllocation = sessionA.begin(async (tx) => {
    await tx.unsafe("SET LOCAL ROLE authenticated");
    await tx`SELECT set_config('request.jwt.claim.sub', ${ownerA}, true)`;
    const allocations = [{ obligation_id: obligation(3), amount: 70 }];
    const result = await tx`SELECT public.allocate_customer_payment_receipt(
      ${storeA}, ${raceReceiptA.payment_entry_id}, ${allocations}::jsonb, 'race-alloc-a') AS result`;
    allocationReadySignal();
    await allocationGate;
    return result;
  });
  await allocationReady;
  let overAllocationSettled = false;
  const competingAllocation = allocate(
    sessionB,
    ownerA,
    storeA,
    raceReceiptB.payment_entry_id,
    [{ obligation_id: obligation(3), amount: 40 }],
    "race-alloc-b",
  ).then(
    (value) => {
      overAllocationSettled = true;
      return value;
    },
    (error) => {
      overAllocationSettled = true;
      throw error;
    },
  );
  await wait(200);
  assert.equal(
    overAllocationSettled,
    false,
    "competing allocation waits on the shared obligation counter",
  );
  releaseAllocation();
  await firstAllocation;
  await assert.rejects(competingAllocation, /obligation balance/i);
  console.log(
    "PASS concorrência: duas sessões tentaram alocar R$ 70 + R$ 40 numa obrigação de R$ 100; excesso rejeitado.",
  );

  // A concurrent allocation reversal and receipt reversal use the same
  // receipt->obligation lock order. Both valid operations commit without deadlock.
  const mixedReceipt = await receipt(
    sessionA,
    ownerA,
    storeA,
    customerA,
    100,
    "race-mixed-receipt",
    [{ obligation_id: obligation(5), amount: 100 }],
  );
  let releaseMixed;
  let mixedReadySignal;
  const mixedReady = new Promise((resolve) => {
    mixedReadySignal = resolve;
  });
  const mixedGate = new Promise((resolve) => {
    releaseMixed = resolve;
  });
  const allocReversalId = mixedReceipt.allocation_ids[0];
  const firstAllocationReversal = ownerTransaction(sessionA, ownerA, async (tx) => {
    const result = await tx`SELECT public.reverse_customer_payment_allocation(
      ${storeA},${allocReversalId},30,'race-mixed-allocation-reversal')`;
    mixedReadySignal();
    await mixedGate;
    return result;
  });
  await mixedReady;
  let paymentReversalDone = false;
  const paymentReversal = reverseReceipt(
    sessionB,
    ownerA,
    storeA,
    mixedReceipt.payment_entry_id,
    30,
    "race-mixed-payment-reversal",
  ).then((value) => {
    paymentReversalDone = true;
    return value;
  });
  await wait(200);
  assert.equal(
    paymentReversalDone,
    false,
    "payment reversal waits on the receipt counter held by allocation reversal",
  );
  releaseMixed();
  await firstAllocationReversal;
  const mixedResult = await paymentReversal;
  assert.equal(mixedResult.duplicate, false);
  console.log(
    "PASS concorrência: reversão de alocação R$ 30 e reversão do recebimento R$ 30 aguardaram e foram confirmadas sem deadlock.",
  );

  // Reconcile all helper counters against their immutable ledgers.
  const mismatches = await admin.unsafe(`
    WITH receipt_expected AS (
      SELECT receipt.id,
        COALESCE((SELECT sum(reversal.amount) FROM public.customer_payment_entries reversal
          WHERE reversal.entry_type='reversal' AND reversal.reverses_entry_id=receipt.id),0)::numeric(12,2) AS reversed,
        COALESCE((SELECT sum(CASE WHEN event.entry_type='allocation' THEN event.amount ELSE -event.amount END)
          FROM public.customer_payment_allocations event WHERE event.payment_entry_id=receipt.id),0)::numeric(12,2) AS allocated
      FROM public.customer_payment_entries receipt WHERE receipt.entry_type='receipt'
    ), obligation_expected AS (
      SELECT obligation.id,
        COALESCE((SELECT sum(CASE WHEN event.entry_type='allocation' THEN event.amount ELSE -event.amount END)
          FROM public.customer_payment_allocations event WHERE event.financial_obligation_id=obligation.id),0)::numeric(12,2) AS allocated
      FROM public.financial_obligations obligation
    ), original_allocation_expected AS (
      SELECT event.id,
        COALESCE((SELECT sum(reversal.amount) FROM public.customer_payment_allocations reversal
          WHERE reversal.entry_type='reversal' AND reversal.reverses_allocation_id=event.id),0)::numeric(12,2) AS reversed
      FROM public.customer_payment_allocations event WHERE event.entry_type='allocation'
    )
    SELECT 'receipt' AS category, expected.id::text FROM receipt_expected expected
      JOIN public.customer_payment_allocation_receipt_balances balance ON balance.payment_entry_id=expected.id
      WHERE balance.reversed_amount<>expected.reversed OR balance.net_allocated_amount<>expected.allocated
    UNION ALL
    SELECT 'obligation', expected.id::text FROM obligation_expected expected
      JOIN public.financial_obligation_allocation_balances balance ON balance.financial_obligation_id=expected.id
      WHERE balance.net_allocated_amount<>expected.allocated
    UNION ALL
    SELECT 'allocation', expected.id::text FROM original_allocation_expected expected
      JOIN public.customer_payment_allocation_entry_balances balance ON balance.allocation_entry_id=expected.id
      WHERE balance.reversed_amount<>expected.reversed
  `);
  assert.equal(mismatches.length, 0, `counter/ledger mismatch: ${JSON.stringify(mismatches)}`);
  console.log(
    "PASS reconciliação: contadores auxiliares iguais aos ledgers após sucessos, rejeições e concorrência.",
  );
} finally {
  await Promise.allSettled([admin.end(), sessionA.end(), sessionB.end()]);
}
