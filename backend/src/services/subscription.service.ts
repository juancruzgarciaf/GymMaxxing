import crypto from "crypto";
import { pool } from "../db";

export type SubscriptionPlanId = "monthly" | "yearly" | "lifetime";

type MercadoPagoResponse = {
  id?: string | number;
  init_point?: string;
  sandbox_init_point?: string;
  status?: string;
  external_reference?: string;
  currency_id?: string;
  transaction_amount?: number | string;
  preapproval_id?: string;
  payment?: { id?: number; status?: string };
  results?: Array<{ id?: number | string; status?: string; payment?: { status?: string } }>;
  next_payment_date?: string;
  auto_recurring?: {
    currency_id?: string;
    transaction_amount?: number;
  };
};

type SubscriptionRow = {
  id_suscripcion: number;
  usuario_id: number;
  plan: SubscriptionPlanId;
  estado: string;
  external_reference: string;
  mp_preapproval_id: string | null;
  mp_preference_id: string | null;
  mp_payment_id: string | null;
  moneda: string;
  monto: string | number;
  fecha_inicio: string | null;
  fecha_fin: string | null;
  fecha_cancelacion: string | null;
};

const API_URL = "https://api.mercadopago.com";

const amountFromEnv = (key: string, fallback: number) => {
  const value = Number(process.env[key] ?? fallback);
  if (!Number.isFinite(value) || value <= 0) {
    throw new Error(`${key} debe ser un monto mayor a cero`);
  }
  return value;
};

export const getPlans = () => ({
  monthly: {
    id: "monthly" as const,
    name: "Mensual",
    amount: amountFromEnv("MP_MONTHLY_PRICE", 2.99),
    frequency: 1,
  },
  yearly: {
    id: "yearly" as const,
    name: "Anual",
    amount: amountFromEnv("MP_YEARLY_PRICE", 23.99),
    frequency: 12,
  },
  lifetime: {
    id: "lifetime" as const,
    name: "Para Siempre",
    amount: amountFromEnv("MP_LIFETIME_PRICE", 74.99),
    frequency: null,
  },
});

const getAccessToken = () => {
  const accessToken = process.env.MP_ACCESS_TOKEN?.trim();
  if (!accessToken) {
    throw new Error("Falta configurar MP_ACCESS_TOKEN en backend/.env");
  }
  return accessToken;
};

const getPayerEmail = (userEmail: string) => {
  const testMode = process.env.MP_TEST_MODE?.trim().toLowerCase() === "true";
  if (!testMode) {
    return userEmail;
  }

  const testPayerEmail = process.env.MP_TEST_PAYER_EMAIL?.trim();
  if (!testPayerEmail) {
    throw new Error(
      "Falta configurar MP_TEST_PAYER_EMAIL con el email del comprador de prueba",
    );
  }

  return testPayerEmail;
};

const mercadoPagoRequest = async (
  path: string,
  options: { method?: "GET" | "POST" | "PUT"; body?: unknown } = {},
) => {
  const response = await fetch(`${API_URL}${path}`, {
    method: options.method ?? "GET",
    headers: {
      Authorization: `Bearer ${getAccessToken()}`,
      "Content-Type": "application/json",
      ...((options.method === "POST" || options.method === "PUT")
        ? { "X-Idempotency-Key": crypto.randomUUID() }
        : {}),
    },
    ...(options.body === undefined ? {} : { body: JSON.stringify(options.body) }),
  });

  const data = (await response.json()) as MercadoPagoResponse & {
    message?: string;
    error?: string;
  };

  if (!response.ok) {
    console.log("MP ERROR STATUS:", response.status);
    console.log("MP ERROR DATA:", JSON.stringify(data, null, 2));
  
    throw new Error(data.message || data.error || "Mercado Pago rechazo la solicitud");
  }

  return data;
};

const optionalNotificationUrl = () => {
  const url = process.env.MP_WEBHOOK_URL?.trim();
  return url ? { notification_url: url } : {};
};

const serializeSubscription = (row?: SubscriptionRow) => {
  if (!row) {
    return {
      isPro: false,
      subscription: null,
    };
  }

  return {
    isPro: row.estado === "active",
    subscription: {
      id: row.id_suscripcion,
      plan: row.plan,
      status: row.estado,
      currency: row.moneda,
      amount: Number(row.monto),
      startsAt: row.fecha_inicio,
      endsAt: row.fecha_fin,
      cancelledAt: row.fecha_cancelacion,
    },
  };
};

export const getUserSubscription = async (userId: number) => {
  const result = await pool.query<SubscriptionRow>(
    `SELECT *
     FROM suscripcion
     WHERE usuario_id = $1
     ORDER BY
       CASE estado WHEN 'active' THEN 0 WHEN 'pending' THEN 1 ELSE 2 END,
       fecha_creacion DESC
     LIMIT 1`,
    [userId],
  );

  return serializeSubscription(result.rows[0]);
};

export const isUserPro = async (userId: number) => {
  const result = await pool.query(
    `SELECT 1
     FROM suscripcion
     WHERE usuario_id = $1
       AND estado = 'active'
       AND (plan = 'lifetime' OR fecha_fin IS NULL OR fecha_fin > NOW())
     LIMIT 1`,
    [userId],
  );

  return result.rowCount === 1;
};

export const createCheckout = async (
  user: { id: number; email: string },
  planId: SubscriptionPlanId,
) => {
  if (process.env.MP_TEST_MODE?.trim().toLowerCase() !== "true") {
    throw new Error("Mercado Pago requiere MP_TEST_MODE=true y credenciales de prueba");
  }
  const plans = getPlans();
  const plan = plans[planId];
  const currency = (process.env.MP_CURRENCY || "USD").trim().toUpperCase();
  const frontendUrl = (process.env.FRONTEND_URL || "http://localhost:5173").replace(/\/$/, "");
  const externalReference = `gymmaxxing-pro-${user.id}-${crypto.randomUUID()}`;
  const payerEmail = getPayerEmail(user.email);

  if (await isUserPro(user.id)) {
    throw new Error("El usuario ya tiene GymMaxxing PRO activo");
  }

  const inserted = await pool.query<{ id_suscripcion: number }>(
    `INSERT INTO suscripcion
       (usuario_id, plan, estado, external_reference, moneda, monto)
     VALUES ($1, $2, 'pending', $3, $4, $5)
     RETURNING id_suscripcion`,
    [user.id, plan.id, externalReference, currency, plan.amount],
  );
  const subscriptionId = inserted.rows[0]?.id_suscripcion;

  if (!subscriptionId) {
    throw new Error("No se pudo registrar el intento de suscripcion");
  }

  try {
    if (plan.id === "lifetime") {
      const preference = await mercadoPagoRequest("/checkout/preferences", {
        method: "POST",
        body: {
          items: [
            {
              id: "gymmaxxing-pro-lifetime",
              title: "GymMaxxing PRO - Para Siempre",
              quantity: 1,
              currency_id: currency,
              unit_price: plan.amount,
            },
          ],
          payer: { email: payerEmail },
          external_reference: externalReference,
          metadata: {
            gymmaxxing_subscription_id: subscriptionId,
            gymmaxxing_user_id: user.id,
            plan: plan.id,
          },
          back_urls: {
            success: `${frontendUrl}/pro?payment=success`,
            pending: `${frontendUrl}/pro?payment=pending`,
            failure: `${frontendUrl}/pro?payment=failure`,
          },
          auto_return: "approved",
          ...optionalNotificationUrl(),
        },
      });

      await pool.query(
        `UPDATE suscripcion
         SET mp_preference_id = $1, fecha_actualizacion = NOW()
         WHERE id_suscripcion = $2`,
        [String(preference.id), subscriptionId],
      );

      return {
        checkoutUrl: preference.sandbox_init_point || preference.init_point,
        subscriptionId,
      };
    }

    const preapproval = await mercadoPagoRequest("/preapproval", {
      method: "POST",
      body: {
        reason: `GymMaxxing PRO - Plan ${plan.name}`,
        external_reference: externalReference,
        payer_email: payerEmail,
        auto_recurring: {
          frequency: plan.frequency,
          frequency_type: "months",
          transaction_amount: plan.amount,
          currency_id: currency,
        },
        back_url: `${frontendUrl}/pro?payment=return`,
        status: "pending",
        ...optionalNotificationUrl(),
      },
    });

    await pool.query(
      `UPDATE suscripcion
       SET mp_preapproval_id = $1, fecha_actualizacion = NOW()
       WHERE id_suscripcion = $2`,
      [String(preapproval.id), subscriptionId],
    );

    return {
      checkoutUrl: preapproval.init_point,
      subscriptionId,
    };
  } catch (error) {
    await pool.query(
      `UPDATE suscripcion
       SET estado = 'payment_failed', fecha_actualizacion = NOW()
       WHERE id_suscripcion = $1`,
      [subscriptionId],
    );
    throw error;
  }
};

const findByExternalReference = async (externalReference: string) => {
  const result = await pool.query<SubscriptionRow>(
    "SELECT * FROM suscripcion WHERE external_reference = $1 LIMIT 1",
    [externalReference],
  );
  return result.rows[0];
};

export const processPaymentNotification = async (
  resourceId: string,
  eventKey: string,
  payload: unknown,
) => {
  const payment = await mercadoPagoRequest(`/v1/payments/${encodeURIComponent(resourceId)}`);
  if (!payment.external_reference) {
    return;
  }

  const subscription = await findByExternalReference(payment.external_reference);
  if (!subscription || subscription.plan !== "lifetime") {
    return;
  }

  const expectedAmount = Number(subscription.monto);
  const amountMatches = Math.abs(Number(payment.transaction_amount) - expectedAmount) < 0.01;
  const currencyMatches = payment.currency_id === subscription.moneda;
  const nextStatus =
    payment.status === "approved" && amountMatches && currencyMatches
      ? "active"
      : payment.status === "pending" || payment.status === "in_process"
        ? "pending"
        : "payment_failed";

  await pool.query(
    `WITH evento AS (
       INSERT INTO evento_pago (clave_evento, tipo, recurso_id, payload)
       VALUES ($4, 'payment', $2, $5::jsonb)
       ON CONFLICT (clave_evento) DO NOTHING
       RETURNING 1
     )
     UPDATE suscripcion
     SET estado = $1::varchar,
         mp_payment_id = $2,
         fecha_inicio = CASE WHEN $1::varchar = 'active' THEN COALESCE(fecha_inicio, NOW()) ELSE fecha_inicio END,
         fecha_fin = NULL,
         fecha_actualizacion = NOW()
     WHERE id_suscripcion = $3 AND EXISTS (SELECT 1 FROM evento)`,
    [nextStatus, resourceId, subscription.id_suscripcion, eventKey, JSON.stringify(payload)],
  );
};

export const processPreapprovalNotification = async (
  resourceId: string,
  eventKey: string,
  payload: unknown,
) => {
  const preapproval = await mercadoPagoRequest(`/preapproval/${encodeURIComponent(resourceId)}`);
  if (!preapproval.external_reference) {
    return;
  }

  const subscription = await findByExternalReference(preapproval.external_reference);
  if (!subscription || subscription.plan === "lifetime") {
    return;
  }

  const amountMatches =
    Math.abs(Number(preapproval.auto_recurring?.transaction_amount) - Number(subscription.monto)) < 0.01;
  const currencyMatches = preapproval.auto_recurring?.currency_id === subscription.moneda;
  const statuses: Record<string, string> = {
    authorized: "pending",
    paused: "paused",
    cancelled: "cancelled",
    canceled: "cancelled",
    pending: "pending",
  };
  const nextStatus =
    amountMatches && currencyMatches
      ? statuses[preapproval.status || ""] || "payment_failed"
      : "payment_failed";

  await pool.query(
    `WITH evento AS (
       INSERT INTO evento_pago (clave_evento, tipo, recurso_id, payload)
       VALUES ($4, 'subscription_preapproval', $2, $5::jsonb)
       ON CONFLICT (clave_evento) DO NOTHING
       RETURNING 1
     )
     UPDATE suscripcion
     SET estado = CASE WHEN $1::varchar = 'pending' AND $6::boolean AND estado = 'active'
                       THEN estado ELSE $1::varchar END,
         mp_preapproval_id = $2,
         fecha_inicio = CASE WHEN $1::varchar = 'active' THEN COALESCE(fecha_inicio, NOW()) ELSE fecha_inicio END,
         fecha_fin = NULL,
         fecha_cancelacion = CASE WHEN $1::varchar = 'cancelled' THEN NOW() ELSE fecha_cancelacion END,
         fecha_actualizacion = NOW()
     WHERE id_suscripcion = $3 AND EXISTS (SELECT 1 FROM evento)`,
    [
      nextStatus,
      resourceId,
      subscription.id_suscripcion,
      eventKey,
      JSON.stringify(payload),
      preapproval.status === "authorized",
    ],
  );
};

export const processAuthorizedPaymentNotification = async (resourceId: string, eventKey: string, payload: unknown) => {
  const invoice = await mercadoPagoRequest(`/authorized_payments/${encodeURIComponent(resourceId)}`);
  if (!invoice.preapproval_id || invoice.payment?.status !== "approved") return;
  const preapproval = await mercadoPagoRequest(`/preapproval/${encodeURIComponent(invoice.preapproval_id)}`);
  if (!preapproval.external_reference || preapproval.status !== "authorized") return;
  const subscription = await findByExternalReference(preapproval.external_reference);
  if (!subscription || subscription.plan === "lifetime" ||
      invoice.currency_id !== subscription.moneda ||
      Math.abs(Number(invoice.transaction_amount) - Number(subscription.monto)) >= 0.01 ||
      !Number.isFinite(Number(invoice.transaction_amount))) return;
  await pool.query(
    `WITH evento AS (
       INSERT INTO evento_pago (clave_evento, tipo, recurso_id, payload)
       VALUES ($3, 'subscription_authorized_payment', $2, $4::jsonb)
       ON CONFLICT (clave_evento) DO NOTHING RETURNING 1
     )
     UPDATE suscripcion SET estado = 'active', mp_preapproval_id = $5,
       mp_payment_id = $6, fecha_inicio = COALESCE(fecha_inicio, NOW()),
       fecha_actualizacion = NOW()
     WHERE id_suscripcion = $1 AND estado NOT IN ('cancelled', 'paused')
       AND EXISTS (SELECT 1 FROM evento)`,
    [subscription.id_suscripcion, resourceId, eventKey, JSON.stringify(payload), invoice.preapproval_id, String(invoice.payment.id ?? "")],
  );
};

export const reconcileUserSubscription = async (userId: number) => {
  const result = await pool.query<SubscriptionRow>(
    `SELECT * FROM suscripcion
     WHERE usuario_id = $1 AND estado = 'pending'
       AND (mp_preapproval_id IS NOT NULL OR mp_preference_id IS NOT NULL)
     ORDER BY fecha_creacion DESC LIMIT 10`,
    [userId],
  );
  let failed = false;
  for (const subscription of result.rows) {
    try {
      if (subscription.plan === "lifetime") {
        const payments = await mercadoPagoRequest(
          `/v1/payments/search?external_reference=${encodeURIComponent(subscription.external_reference)}&sort=date_created&criteria=desc`,
        );
        const approved = payments.results?.find((payment) => payment.status === "approved" && payment.id != null);
        if (approved?.id != null) {
          const id = String(approved.id);
          await processPaymentNotification(id, `reconciliation:payment:${id}`, { source: "reconciliation" });
        }
      } else if (subscription.mp_preapproval_id) {
        const invoices = await mercadoPagoRequest(
          `/authorized_payments/search?preapproval_id=${encodeURIComponent(subscription.mp_preapproval_id)}`,
        );
        const approved = invoices.results?.find((invoice) => invoice.payment?.status === "approved" && invoice.id != null);
        if (approved?.id != null) {
          const id = String(approved.id);
          await processAuthorizedPaymentNotification(id, `reconciliation:${id}`, { source: "reconciliation" });
        }
      }
      if (await isUserPro(userId)) return getUserSubscription(userId);
    } catch (error) {
      console.error(
        `ERROR RECONCILIANDO suscripcion ${subscription.id_suscripcion} (${subscription.plan}):`,
        error,
      );
      failed = true;
    }
  }
  if (failed) throw new Error("No se pudieron verificar todos los intentos pendientes");
  return getUserSubscription(userId);
};

export const cancelUserSubscription = async (userId: number) => {
  const result = await pool.query<SubscriptionRow>(
    `SELECT *
     FROM suscripcion
     WHERE usuario_id = $1 AND estado = 'active'
     ORDER BY fecha_creacion DESC
     LIMIT 1`,
    [userId],
  );
  const subscription = result.rows[0];

  if (!subscription) {
    throw new Error("No hay una suscripcion activa");
  }
  if (subscription.plan === "lifetime") {
    throw new Error("El plan Para Siempre no es una suscripcion recurrente");
  }
  if (!subscription.mp_preapproval_id) {
    throw new Error("La suscripcion no tiene un identificador de Mercado Pago");
  }

  await mercadoPagoRequest(
    `/preapproval/${encodeURIComponent(subscription.mp_preapproval_id)}`,
    { method: "PUT", body: { status: "cancelled" } },
  );

  await pool.query(
    `UPDATE suscripcion
     SET estado = 'cancelled', fecha_cancelacion = NOW(), fecha_actualizacion = NOW()
     WHERE id_suscripcion = $1`,
    [subscription.id_suscripcion],
  );

  return getUserSubscription(userId);
};
