import { useEffect, useState } from "react";
import { API_URL } from "../lib/api";
import GmIcon, { type GmIconName } from "../components/gm/GmIcon";
import { formatMoney, stagger } from "../lib/gm";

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
    description: "Se cobra todos los meses",
  },
  {
    id: "yearly",
    name: "Anual",
    description: "Un pago al año",
  },
  {
    id: "lifetime",
    name: "Para Siempre",
    description: "Pagás una vez y listo",
  },
];

const planComparison: Array<{ feature: string; common: string; pro: string; icon: GmIconName }> = [
  {
    icon: "dumbbell",
    feature: "Ejercicios personalizados",
    common: "No incluido",
    pro: "Creá todos los ejercicios propios que quieras.",
  },
  {
    icon: "chart",
    feature: "Estadísticas avanzadas",
    common: "Resumen general",
    pro: "Gráficos mensuales y comparaciones entre meses.",
  },
  {
    icon: "trend",
    feature: "Progreso por ejercicio",
    common: "Últimos registros",
    pro: "Evolución de peso, repeticiones y volumen de cada ejercicio.",
  },
  {
    icon: "ruler",
    feature: "Medidas corporales",
    common: "No incluido",
    pro: "Registrá peso y medidas, y mirá cómo cambian.",
  },
  {
    icon: "history",
    feature: "Historial de entrenamientos",
    common: "Últimos 90 días",
    pro: "Todos tus entrenamientos, sin límite de fecha.",
  },
  {
    icon: "thermo",
    feature: "Calculadora de calentamiento",
    common: "No incluido",
    pro: "Calculá las series de aproximación antes de tu serie fuerte.",
  },
];

type ProProps = {
  onClose: () => void;
  onExplorePro: () => void;
  authToken: string;
  onAuthExpired: () => void;
};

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
    fetch(`${API_URL}/suscripciones/plans`, { headers: { Authorization: `Bearer ${authToken}` } })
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
        const response = await fetch(`${API_URL}/suscripciones/sync`, {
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
      const response = await fetch(`${API_URL}/suscripciones/checkout`, {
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
      const response = await fetch(`${API_URL}/suscripciones/cancel`, {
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
  const monthlyAmount = planPrices?.amounts.monthly ?? null;
  const yearlySaving =
    planPrices && monthlyAmount
      ? Math.round((1 - planPrices.amounts.yearly / (monthlyAmount * 12)) * 100)
      : 0;
  const priceNote = (planId: PlanId) => {
    if (!planPrices) return "";
    if (planId === "monthly") return "por mes";
    if (planId === "yearly") {
      const perMonth = planPrices.amounts.yearly / 12;
      return `${formatMoney(perMonth >= 100 ? Math.round(perMonth) : perMonth, planPrices.currency)} por mes`;
    }
    return "pago único";
  };

  return (
    <main className="gm gm-pro">
      <section className="gm-pro-hero">
        <div className="gm-pro-hero-glow" aria-hidden="true" />
        <div className="gm-pro-hero-copy">
          <span className="gm-eyebrow gm-reveal">GymMaxxing PRO</span>
          <h1 className="gm-reveal" style={stagger(1)}>
            {isPro ? "Ya sos PRO. A romperla." : "Entrená con datos, no a ojo."}
          </h1>
          <p className="gm-reveal" style={stagger(2)}>
            Estadísticas avanzadas, progreso por ejercicio, medidas corporales y tu historial completo.
            Todo lo que necesitás para saber si estás mejorando de verdad.
          </p>
          <div className="gm-pro-hero-pills gm-reveal" style={stagger(3)}>
            <span>
              <GmIcon name="shield" /> Pago seguro con Mercado Pago
            </span>
            <span>
              <GmIcon name="bolt" /> Se activa al instante
            </span>
          </div>
        </div>
        <div className="gm-pro-visual" aria-hidden="true">
          <div className="gm-pro-badge">
            <GmIcon name="crown" />
            <strong>PRO</strong>
          </div>
          <div className="gm-pro-float one">
            <small>Volumen semanal</small>
            <strong>+12%</strong>
            <span className="gm-pro-bars">
              {[38, 52, 44, 66, 58, 82].map((height, index) => (
                <i key={index} style={stagger(index, { height: `${height}%` })} />
              ))}
            </span>
          </div>
          <div className="gm-pro-float two">
            <GmIcon name="medal" />
            <span>
              <small>Nuevo récord</small>
              <strong>Press banca 100 kg</strong>
            </span>
          </div>
        </div>
      </section>

      <section className="gm-pro-layout">
        <div className="gm-pro-features">
          <div className="gm-surface-head gm-reveal" style={stagger(2)}>
            <div>
              <h2>{isPro ? "Lo que ya tenés con PRO" : "Qué te suma PRO"}</h2>
              <p>
                {isPro
                  ? "Todo esto está habilitado en tu cuenta. Lo encontrás en tu perfil."
                  : "Arrancás gratis y desbloqueás más control sobre tu progreso cuando lo necesitás."}
              </p>
            </div>
          </div>
          <div className="gm-pro-feature-grid">
            {planComparison.map((item, index) => {
              const commonUnavailable = item.common === "No incluido";
              return (
                <article className="gm-pro-feature gm-reveal gm-lift" style={stagger(index + 3)} key={item.feature}>
                  <span className="gm-icon-badge">
                    <GmIcon name={item.icon} />
                  </span>
                  <h3>{item.feature}</h3>
                  <p>{item.pro}</p>
                  <small className={commonUnavailable ? "locked" : ""}>
                    <GmIcon name={commonUnavailable ? "lock" : "check"} />
                    Gratis: {commonUnavailable ? "no incluido" : item.common.toLowerCase()}
                  </small>
                </article>
              );
            })}
          </div>
          <p className="gm-pro-support gm-reveal" style={stagger(10)}>
            <GmIcon name="heart" />
            Con PRO también bancás el desarrollo de nuevas funciones de GymMaxxing.
          </p>
        </div>

        <aside className="gm-pro-checkout gm-reveal" style={stagger(4)}>
          {isPro ? (
            <div className="gm-pro-active" role="status">
              <span className="gm-pro-active-check" aria-hidden="true">
                <GmIcon name="check" />
              </span>
              <span className="gm-eyebrow">PRO activado</span>
              <h2>¡Gracias por sumarte!</h2>
              <p>
                Ya tenés todas las funciones premium habilitadas
                {activePlan ? ` con el plan ${plans.find((plan) => plan.id === activePlan)?.name ?? ""}` : ""}.
              </p>
              <button type="button" className="gm-btn block shine" onClick={onExplorePro}>
                Explorar funciones PRO
                <GmIcon name="arrowRight" />
              </button>
              <button type="button" className="gm-btn ghost block" onClick={onClose}>
                Volver al inicio
              </button>
              {activePlan !== "lifetime" ? (
                <div className="gm-pro-cancel">
                  {!cancelConfirmOpen ? (
                    <button
                      type="button"
                      className="gm-pro-cancel-link"
                      onClick={() => {
                        setCancelConfirmOpen(true);
                        setMessage("");
                      }}
                    >
                      Dar de baja el plan PRO
                    </button>
                  ) : (
                    <div className="gm-pro-cancel-confirm" role="alert">
                      <strong>¿Dar de baja tu suscripción?</strong>
                      <p>Perdés el acceso a las funciones PRO y volvés al plan gratuito.</p>
                      {message ? <p className="gm-pro-message error">{message}</p> : null}
                      <div>
                        <button
                          type="button"
                          className="gm-btn ghost small"
                          onClick={() => setCancelConfirmOpen(false)}
                          disabled={cancelLoading}
                        >
                          Mantener PRO
                        </button>
                        <button
                          type="button"
                          className="gm-btn danger small"
                          onClick={() => void handleCancelSubscription()}
                          disabled={cancelLoading}
                        >
                          {cancelLoading ? "Procesando..." : "Confirmar baja"}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <p className="gm-pro-note">El plan Para Siempre es una compra única: no hay nada que cancelar.</p>
              )}
            </div>
          ) : (
            <>
              <div className="gm-pro-checkout-head">
                <h2>Elegí tu plan</h2>
                <p>Podés cambiarlo o cancelarlo cuando quieras.</p>
              </div>

              <div className="gm-pro-plans" role="radiogroup" aria-label="Planes PRO">
                {plans.map((plan) => {
                  const isSelected = selectedPlanId === plan.id;
                  return (
                    <button
                      type="button"
                      className={`gm-pro-plan ${isSelected ? "selected" : ""}`}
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
                      <span className="gm-pro-radio" aria-hidden="true" />
                      <span className="gm-pro-plan-copy">
                        <span className="gm-pro-plan-name">
                          <strong>{plan.name}</strong>
                          {plan.id === "yearly" && yearlySaving > 0 ? (
                            <small className="gm-tag ok">Ahorrás {yearlySaving}%</small>
                          ) : null}
                        </span>
                        <small>{plan.description}</small>
                      </span>
                      <span className="gm-pro-price">
                        {planPrices ? (
                          <>
                            <strong>{formatMoney(planPrices.amounts[plan.id], planPrices.currency)}</strong>
                            <small>{priceNote(plan.id)}</small>
                          </>
                        ) : (
                          <span className="gm-skeleton gm-pro-price-skeleton" />
                        )}
                      </span>
                    </button>
                  );
                })}
              </div>

              {message ? (
                <p className={`gm-pro-message ${messageTone}`} role="alert">
                  {message}
                </p>
              ) : null}

              <button
                type="button"
                className="gm-btn block shine gm-pro-pay"
                onClick={() => handleGoToPayment(selectedPlan)}
                disabled={loading || !planPrices}
              >
                {loading ? "Preparando el pago..." : `Continuar con el plan ${selectedPlan.name}`}
                {!loading ? <GmIcon name="arrowRight" /> : null}
              </button>
              <button type="button" className="gm-btn ghost block" onClick={onClose} disabled={loading}>
                Quizás más tarde
              </button>
              <p className="gm-pro-note">
                <GmIcon name="lock" />
                Pagás en Mercado Pago, en una pestaña aparte.
              </p>
            </>
          )}
        </aside>
      </section>
    </main>
  );
}

export default Pro;
