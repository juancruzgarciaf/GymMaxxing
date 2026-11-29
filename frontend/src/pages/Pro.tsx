import { useEffect, useState } from "react";

type PlanId = "monthly" | "yearly" | "lifetime";

type Plan = {
  id: PlanId;
  name: string;
  description: string;
  badge?: string;
};

const plans: Plan[] = [
  {
    id: "monthly",
    name: "Mensual",
    description: "Facturado mensualmente",
  },
  {
    id: "yearly",
    name: "Anual",
    description: "Facturado anualmente",
  },
  {
    id: "lifetime",
    name: "Para Siempre",
    description: "Paga una sola vez",
  },
];

const planComparison = [
  {
    feature: "Ejercicios personalizados",
    common: "No incluido",
    pro: "Ejercicios ilimitados",
  },
  {
    feature: "Estadisticas avanzadas",
    common: "Resumen general",
    pro: "Graficos mensuales y comparaciones",
  },
  {
    feature: "Progreso por ejercicio",
    common: "Ultimos registros",
    pro: "Evolucion de peso, reps y volumen",
  },
  {
    feature: "Medidas corporales",
    common: "No incluido",
    pro: "Seguimiento completo",
  },
  {
    feature: "Historial de entrenamientos",
    common: "Ultimos 90 dias",
    pro: "Historial completo",
  },
  {
    feature: "Calculadora de calentamiento",
    common: "No incluido",
    pro: "Incluida",
  },
];

type ProProps = {
  onClose: () => void;
  onExplorePro: () => void;
  authToken: string;
  onAuthExpired: () => void;
};

function CheckIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="m5 12 4 4L19 6" />
    </svg>
  );
}

function Pro({ onClose, onExplorePro, authToken, onAuthExpired }: ProProps) {
  const [selectedPlanId, setSelectedPlanId] = useState<PlanId>("yearly");
  const [message, setMessage] = useState("");
  const [messageTone, setMessageTone] = useState<"error" | "success">("error");
  const [loading, setLoading] = useState(false);
  const [cancelLoading, setCancelLoading] = useState(false);
  const [cancelConfirmOpen, setCancelConfirmOpen] = useState(false);
  const [isPro, setIsPro] = useState(false);
  const [activePlan, setActivePlan] = useState<PlanId | null>(null);
  const [awaitingPayment, setAwaitingPayment] = useState(false);
  const [planPrices, setPlanPrices] = useState<{ currency: string; amounts: Record<PlanId, number> } | null>(null);

  const selectedPlan = plans.find((plan) => plan.id === selectedPlanId) ?? plans[1];

  useEffect(() => {
    let cancelled = false;
    fetch("http://localhost:3000/suscripciones/plans", { headers: { Authorization: `Bearer ${authToken}` } })
      .then(async (res) => {
        if (res.status === 401) { onAuthExpired(); throw new Error("Sesión vencida"); }
        if (!res.ok) throw new Error("No se pudieron cargar los precios");
        return res.json() as Promise<{ currency: string; plans: Record<PlanId, { amount: number }> }>;
      })
      .then((data) => { if (!cancelled) setPlanPrices({ currency: data.currency, amounts: { monthly: data.plans.monthly.amount, yearly: data.plans.yearly.amount, lifetime: data.plans.lifetime.amount } }); })
      .catch(() => { if (!cancelled) setMessage("No se pudieron cargar los precios. Volvé a abrir esta pantalla."); });
    return () => { cancelled = true; };
  }, [authToken, onAuthExpired]);

  useEffect(() => {
    let cancelled = false;
    let timer: number | undefined;
    const payment = new URLSearchParams(window.location.search).get("payment");
    const returning = awaitingPayment || payment === "success" || payment === "return" || payment === "pending";
    let attempts = 0;

    if (returning) {
      setMessageTone("success");
      setMessage("Estamos verificando tu pago. Esto puede tardar unos momentos.");
    } else if (payment === "failure") {
      setMessage("El pago no se completó. Podés volver a intentarlo.");
    }

    const loadSubscription = async () => {
      attempts += 1;
      try {
        const response = await fetch("http://localhost:3000/suscripciones/sync", {
          method: "POST",
          headers: { Authorization: `Bearer ${authToken}` },
        });
        if (response.status === 401) {
          onAuthExpired();
          return;
        }
        if (!response.ok) throw new Error("No se pudo consultar la suscripción");

        const data = (await response.json()) as {
          isPro?: boolean;
          subscription?: { plan?: PlanId } | null;
        };
        if (!cancelled) {
          setIsPro(Boolean(data.isPro));
          setActivePlan(data.subscription?.plan ?? null);
          if (data.isPro) { setMessage(""); setAwaitingPayment(false); }
        }
        if (data.isPro) return;
      } catch {
        // El checkout sigue disponible aunque falle esta consulta informativa.
      }
      if (!cancelled && returning) {
        if (attempts < 10) {
          timer = window.setTimeout(() => void loadSubscription(), 3000);
        } else {
          setMessageTone("success");
          setMessage("El pago sigue en verificación. Volvé a consultar tu plan más tarde.");
        }
      }
    };

    const refreshOnFocus = () => {
      if (!returning) return;
      window.clearTimeout(timer);
      attempts = 0;
      void loadSubscription();
    };
    window.addEventListener("focus", refreshOnFocus);
    void loadSubscription();
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      window.removeEventListener("focus", refreshOnFocus);
    };
  }, [authToken, onAuthExpired, awaitingPayment]);

  const handleGoToPayment = async (plan: Plan) => {
    const paymentWindow = window.open("about:blank", "_blank");
    setLoading(true);
    setMessage("");
    setMessageTone("error");

    try {
      const response = await fetch("http://localhost:3000/suscripciones/checkout", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ plan: plan.id }),
      });
      const data = (await response.json()) as {
        checkoutUrl?: string;
        error?: string;
      };

      if (response.status === 401) {
        paymentWindow?.close();
        onAuthExpired();
        return;
      }
      if (!response.ok || !data.checkoutUrl) {
        throw new Error(data.error || "No se pudo iniciar el pago");
      }

      if (paymentWindow) {
        paymentWindow.opener = null;
        paymentWindow.location.replace(data.checkoutUrl);
        setAwaitingPayment(true);
      } else {
        window.location.assign(data.checkoutUrl);
      }
    } catch (error) {
      paymentWindow?.close();
      setMessageTone("error");
      setMessage(error instanceof Error ? error.message : "No se pudo iniciar el pago");
    } finally {
      setLoading(false);
    }
  };

  const handleCancelSubscription = async () => {
    try {
      setCancelLoading(true);
      setMessage("");
      const response = await fetch("http://localhost:3000/suscripciones/cancel", {
        method: "POST",
        headers: { Authorization: `Bearer ${authToken}` },
      });
      const data = (await response.json()) as { error?: string };

      if (response.status === 401) {
        onAuthExpired();
        return;
      }
      if (!response.ok) {
        throw new Error(data.error || "No se pudo dar de baja el plan");
      }

      setIsPro(false);
      setActivePlan(null);
      setCancelConfirmOpen(false);
      setMessageTone("success");
      setMessage("Tu suscripcion PRO fue dada de baja correctamente.");
    } catch (error) {
      setMessageTone("error");
      setMessage(error instanceof Error ? error.message : "No se pudo dar de baja el plan");
    } finally {
      setCancelLoading(false);
    }
  };
  return (
    <main className="page-shell pro-page-shell">
      <section className="pro-hero">
        <div className="pro-hero-copy">
          <p className="eyebrow">GymMaxxing PRO</p>
          <h1>Acceso completo a GymMaxxing PRO</h1>
          <p className="subtitle">Lleva tu entrenamiento a otro nivel</p>
        </div>
        <div className="pro-mark" aria-hidden="true">
          PRO
        </div>
      </section>

      <section className="pro-layout">
        <div className="pro-benefits-panel">
          <div className="pro-section-head">
            <p className="eyebrow">Compara los planes</p>
            <h2>Plan gratuito o PRO: elige hasta donde quieres llegar</h2>
            <p>Empieza gratis y desbloquea mas control sobre tu progreso cuando lo necesites.</p>
          </div>

          <div className="pro-comparison">
            <div className="pro-comparison-head" aria-hidden="true">
              <span>Funcionalidad</span>
              <strong>Plan gratuito</strong>
              <strong className="pro-comparison-pro-title">PRO</strong>
            </div>

            {planComparison.map((item) => {
              const commonUnavailable = item.common === "No incluido";

              return (
                <article className="pro-comparison-row" key={item.feature}>
                  <h3>{item.feature}</h3>
                  <div className={`pro-comparison-value ${commonUnavailable ? "unavailable" : ""}`}>
                    <span>
                      <small>Plan gratuito</small>
                      {item.common}
                    </span>
                  </div>
                  <div className="pro-comparison-value pro-value">
                    <span className="pro-comparison-icon" aria-hidden="true">
                      <CheckIcon />
                    </span>
                    <span>
                      <small>PRO</small>
                      {item.pro}
                    </span>
                  </div>
                </article>
              );
            })}
          </div>

          <p className="pro-support-note">
            Con PRO tambien apoyas el desarrollo y las nuevas funciones de GymMaxxing.
          </p>
        </div>

        <aside className="pro-checkout-card">
          {isPro ? (
            <div className="pro-success-card" role="status">
              <span className="pro-success-icon" aria-hidden="true">
                <CheckIcon />
              </span>
              <p className="eyebrow">GymMaxxing PRO activado</p>
              <h2>Gracias por tu compra</h2>
              <p>
                Ya eres parte de PRO. Tu apoyo nos ayuda a seguir mejorando GymMaxxing y
                creando nuevas herramientas para tus entrenamientos.
              </p>
              <div className="pro-success-plan">
                <span>Tu acceso</span>
                <strong>Funciones premium habilitadas</strong>
              </div>
              <button type="button" className="btn pro-payment-button" onClick={onExplorePro}>
                Explorar funciones PRO
              </button>
              <button type="button" className="btn secondary pro-later-button" onClick={onClose}>
                Volver al inicio
              </button>
              {activePlan !== "lifetime" ? (
                <div className="pro-cancel-subscription">
                  {!cancelConfirmOpen ? (
                    <button
                      type="button"
                      className="pro-cancel-link"
                      onClick={() => {
                        setCancelConfirmOpen(true);
                        setMessage("");
                      }}
                    >
                      Dar de baja el plan PRO
                    </button>
                  ) : (
                    <div className="pro-cancel-confirm" role="alert">
                      <strong>¿Dar de baja tu suscripcion?</strong>
                      <p>Perderás el acceso a las funciones PRO y volverás al plan gratuito.</p>
                      {message ? <p className="status error">{message}</p> : null}
                      <div>
                        <button type="button" className="btn secondary" onClick={() => setCancelConfirmOpen(false)} disabled={cancelLoading}>
                          Mantener PRO
                        </button>
                        <button type="button" className="btn danger" onClick={() => void handleCancelSubscription()} disabled={cancelLoading}>
                          {cancelLoading ? "Procesando..." : "Confirmar baja"}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <p className="pro-cancel-note">El plan Para Siempre es una compra unica y no requiere cancelacion.</p>
              )}
            </div>
          ) : (
            <>
              <div className="pro-section-head">
                <p className="eyebrow">Elige tu plan</p>
                <h2>Activa tu mejor version</h2>
              </div>

              <div className="pro-plans" role="radiogroup" aria-label="Planes PRO">
                {plans.map((plan) => {
                  const isSelected = selectedPlanId === plan.id;

                  return (
                    <button
                      type="button"
                      className={`pro-plan-card ${isSelected ? "selected" : ""}`}
                      onClick={() => {
                        setSelectedPlanId(plan.id);
                        setMessage("");
                        setMessageTone("error");
                      }}
                      disabled={loading}
                      role="radio"
                      aria-checked={isSelected}
                      key={plan.id}
                    >
                      <span className="pro-plan-radio" aria-hidden="true" />
                      <span className="pro-plan-copy">
                        <span className="pro-plan-title-row">
                          <strong>{plan.name}</strong>
                          {plan.badge ? <small className="pro-plan-badge">{plan.badge}</small> : null}
                        </span>
                        <small>{plan.description}</small>
                      </span>
                      <span className="pro-plan-price">{planPrices ? `${planPrices.currency} ${planPrices.amounts[plan.id].toFixed(2)}` : "Cargando..."}</span>
                    </button>
                  );
                })}
              </div>

              {message ? (
                <p className={`status ${messageTone} pro-payment-message`} role="alert">
                  {message}
                </p>
              ) : null}

              <button
                type="button"
                className="btn pro-payment-button"
                onClick={() => handleGoToPayment(selectedPlan)}
                disabled={loading || !planPrices}
              >
                {loading ? "Preparando pago..." : `Ir a pagar - Plan ${selectedPlan.name}`}
              </button>
              <button
                type="button"
                className="btn secondary pro-later-button"
                onClick={onClose}
                disabled={loading}
              >
                Quiza mas tarde
              </button>
              <p className="pro-cancel-note">Cancela tu suscripcion en cualquier momento.</p>
            </>
          )}
        </aside>
      </section>
    </main>
  );
}

export default Pro;
