import { useEffect, useMemo, useState } from "react";
import type { NotificationPreferences } from "../types";
import { API_URL } from "../lib/api";
import { stagger } from "../lib/gm";
import GmIcon, { type GmIconName } from "./gm/GmIcon";

const API = API_URL;

type NotificationSettingsPanelProps = {
  authToken: string | null;
  onAuthExpired: () => void;
};

type EditablePreferences = Pick<
  NotificationPreferences,
  | "recibir_en_app"
  | "recibir_por_email"
  | "notificar_like_entrenamiento"
  | "notificar_comentario_entrenamiento"
  | "notificar_nuevo_seguidor"
>;

type EventKey = "notificar_like_entrenamiento" | "notificar_comentario_entrenamiento" | "notificar_nuevo_seguidor";

const EVENTS: Array<{ key: EventKey; icon: GmIconName; title: string; description: string }> = [
  {
    key: "notificar_like_entrenamiento",
    icon: "heart",
    title: "Likes en tus entrenamientos",
    description: "Cuando alguien banca una de tus sesiones.",
  },
  {
    key: "notificar_comentario_entrenamiento",
    icon: "comment",
    title: "Comentarios",
    description: "Cuando alguien comenta uno de tus entrenamientos.",
  },
  {
    key: "notificar_nuevo_seguidor",
    icon: "userPlus",
    title: "Nuevos seguidores",
    description: "Cuando otro usuario empieza a seguirte.",
  },
];

const toEditablePreferences = (preferences: NotificationPreferences): EditablePreferences => ({
  recibir_en_app: preferences.recibir_en_app,
  recibir_por_email: preferences.recibir_por_email,
  notificar_like_entrenamiento: preferences.notificar_like_entrenamiento,
  notificar_comentario_entrenamiento: preferences.notificar_comentario_entrenamiento,
  notificar_nuevo_seguidor: preferences.notificar_nuevo_seguidor,
});

const readError = async (res: Response, fallback: string) => {
  try {
    const data = (await res.json()) as { error?: string };
    return data.error || fallback;
  } catch {
    return fallback;
  }
};

function NotificationSettingsPanel({ authToken, onAuthExpired }: NotificationSettingsPanelProps) {
  const [preferences, setPreferences] = useState<NotificationPreferences | null>(null);
  const [draft, setDraft] = useState<EditablePreferences | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [testState, setTestState] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const [testMessage, setTestMessage] = useState("");

  useEffect(() => {
    if (!success) {
      return;
    }

    const timer = window.setTimeout(() => setSuccess(""), 2800);
    return () => window.clearTimeout(timer);
  }, [success]);

  useEffect(() => {
    if (!authToken) {
      setPreferences(null);
      setDraft(null);
      setError("No hay sesión activa.");
      setLoading(false);
      return;
    }

    let cancelled = false;

    const loadPreferences = async () => {
      try {
        setLoading(true);
        setError("");

        const res = await fetch(`${API}/notificaciones/preferences`, {
          headers: { Authorization: `Bearer ${authToken}` },
        });

        if (res.status === 401) {
          onAuthExpired();
          return;
        }

        if (!res.ok) {
          throw new Error(await readError(res, "No se pudieron cargar tus preferencias"));
        }

        const nextPreferences = (await res.json()) as NotificationPreferences;
        if (!cancelled) {
          setPreferences(nextPreferences);
          setDraft(toEditablePreferences(nextPreferences));
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "No se pudieron cargar tus preferencias");
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    void loadPreferences();

    return () => {
      cancelled = true;
    };
  }, [authToken, onAuthExpired]);

  const savedDraft = useMemo(() => (preferences ? toEditablePreferences(preferences) : null), [preferences]);
  const dirty = Boolean(
    draft &&
      savedDraft &&
      (Object.keys(draft) as Array<keyof EditablePreferences>).some((key) => draft[key] !== savedDraft[key])
  );

  const setField = (field: keyof EditablePreferences, value: boolean) => {
    setDraft((prev) => (prev ? { ...prev, [field]: value } : prev));
    setSuccess("");
  };

  const handleSave = async () => {
    if (!authToken || !draft) {
      return;
    }

    try {
      setSaving(true);
      setError("");
      setSuccess("");

      const res = await fetch(`${API}/notificaciones/preferences`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify(draft),
      });

      if (res.status === 401) {
        onAuthExpired();
        return;
      }

      if (!res.ok) {
        throw new Error(await readError(res, "No se pudieron guardar tus preferencias"));
      }

      const updatedPreferences = (await res.json()) as NotificationPreferences;
      setPreferences(updatedPreferences);
      setDraft(toEditablePreferences(updatedPreferences));
      setSuccess("Listo, guardamos tus preferencias.");
      setTestState("idle");
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudieron guardar tus preferencias");
    } finally {
      setSaving(false);
    }
  };

  const handleSendTest = async () => {
    if (!authToken) {
      return;
    }

    try {
      setTestState("sending");
      setTestMessage("");
      const res = await fetch(`${API}/notificaciones/test-email`, {
        method: "POST",
        headers: { Authorization: `Bearer ${authToken}` },
      });

      if (res.status === 401) {
        onAuthExpired();
        return;
      }

      if (!res.ok) {
        throw new Error(await readError(res, "No pudimos mandar el mail de prueba"));
      }

      setTestState("sent");
      setTestMessage(`Te mandamos un mail a ${preferences?.email ?? "tu casilla"}. Fijate también en spam.`);
    } catch (err) {
      setTestState("error");
      setTestMessage(err instanceof Error ? err.message : "No pudimos mandar el mail de prueba");
    }
  };

  if (loading) {
    return (
      <div className="gm-settings-stack" aria-busy="true">
        <div className="gm-skeleton" style={{ height: 180 }} />
        <div className="gm-skeleton" style={{ height: 240 }} />
      </div>
    );
  }

  if (!preferences || !draft) {
    return error ? (
      <p className="gm-notice error" role="alert">
        <GmIcon name="info" />
        {error}
      </p>
    ) : null;
  }

  const emailAvailable = Boolean(preferences.email_disponible);
  const anyChannelOn = draft.recibir_en_app || draft.recibir_por_email;
  const canSendTest = preferences.recibir_por_email && emailAvailable && !dirty;

  return (
    <>
      <section className="gm-surface gm-reveal" style={stagger(3)} aria-labelledby="gm-channels-title">
        <div className="gm-surface-head">
          <div>
            <h2 id="gm-channels-title">¿Por dónde te avisamos?</h2>
            <p>Podés recibir los avisos dentro de GymMaxxing, por mail o en los dos lados.</p>
          </div>
        </div>

        <div className="gm-channels">
          <label className={`gm-channel ${draft.recibir_en_app ? "on" : ""}`}>
            <span className="gm-icon-badge">
              <GmIcon name="bell" />
            </span>
            <span className="gm-channel-copy">
              <strong>En la app</strong>
              <small>Te aparecen en la campanita, con el contador de no leídas.</small>
            </span>
            <span className="gm-switch">
              <input
                type="checkbox"
                checked={draft.recibir_en_app}
                onChange={(event) => setField("recibir_en_app", event.target.checked)}
                aria-label="Recibir avisos en la app"
              />
              <span />
            </span>
          </label>

          <label className={`gm-channel ${draft.recibir_por_email ? "on" : ""} ${!emailAvailable ? "disabled" : ""}`}>
            <span className="gm-icon-badge">
              <GmIcon name="mail" />
            </span>
            <span className="gm-channel-copy">
              <strong>Por mail</strong>
              <small>
                {emailAvailable
                  ? <>Llegan a <b>{preferences.email}</b> apenas pasa algo.</>
                  : "Necesitás un mail asociado a tu cuenta para activarlo."}
              </small>
            </span>
            <span className="gm-switch">
              <input
                type="checkbox"
                checked={draft.recibir_por_email}
                disabled={!emailAvailable}
                onChange={(event) => setField("recibir_por_email", event.target.checked)}
                aria-label="Recibir avisos por mail"
              />
              <span />
            </span>
          </label>
        </div>

        {emailAvailable ? (
          <div className="gm-test-mail">
            <div>
              <strong>Probá que te llegue</strong>
              <small>
                {canSendTest
                  ? "Te mandamos un mail de prueba ahora mismo."
                  : dirty
                    ? "Guardá los cambios para poder mandar la prueba."
                    : "Activá los avisos por mail y guardá para probarlo."}
              </small>
            </div>
            <button
              type="button"
              className="gm-btn ghost small"
              onClick={() => void handleSendTest()}
              disabled={!canSendTest || testState === "sending"}
            >
              <GmIcon name={testState === "sent" ? "check" : "send"} />
              {testState === "sending" ? "Enviando..." : testState === "sent" ? "Enviado" : "Mandar prueba"}
            </button>
            {testMessage ? (
              <p className={`gm-test-mail-msg ${testState === "error" ? "error" : ""}`} role="status">
                {testMessage}
              </p>
            ) : null}
          </div>
        ) : null}
      </section>

      <section className="gm-surface gm-reveal" style={stagger(4)} aria-labelledby="gm-events-title">
        <div className="gm-surface-head">
          <div>
            <h2 id="gm-events-title">¿De qué te avisamos?</h2>
            <p>Vale para los dos canales: lo que apagues acá no te llega ni a la app ni al mail.</p>
          </div>
        </div>

        {!anyChannelOn ? (
          <p className="gm-notice" role="status">
            <GmIcon name="info" />
            Tenés los dos canales apagados, así que por ahora no te va a llegar ningún aviso.
          </p>
        ) : null}

        <div className={`gm-events ${!anyChannelOn ? "muted" : ""}`}>
          {EVENTS.map((event, index) => (
            <label key={event.key} className="gm-event" style={stagger(index)}>
              <span className="gm-event-icon">
                <GmIcon name={event.icon} />
              </span>
              <span className="gm-event-copy">
                <strong>{event.title}</strong>
                <small>{event.description}</small>
              </span>
              <span className="gm-switch">
                <input
                  type="checkbox"
                  checked={draft[event.key]}
                  disabled={!anyChannelOn}
                  onChange={(changeEvent) => setField(event.key, changeEvent.target.checked)}
                  aria-label={event.title}
                />
                <span />
              </span>
            </label>
          ))}
        </div>
      </section>

      {error ? (
        <p className="gm-notice error" role="alert">
          <GmIcon name="info" />
          {error}
        </p>
      ) : null}

      {dirty || success ? (
        <div className={`gm-savebar ${success && !dirty ? "done" : ""}`} role="region" aria-label="Guardar cambios">
          {success && !dirty ? (
            <span className="gm-savebar-text">
              <GmIcon name="check" />
              {success}
            </span>
          ) : (
            <>
              <span className="gm-savebar-text">Tenés cambios sin guardar</span>
              <button
                type="button"
                className="gm-btn ghost small"
                onClick={() => savedDraft && setDraft(savedDraft)}
                disabled={saving}
              >
                Descartar
              </button>
              <button type="button" className="gm-btn small" onClick={() => void handleSave()} disabled={saving}>
                {saving ? "Guardando..." : "Guardar cambios"}
              </button>
            </>
          )}
        </div>
      ) : null}
    </>
  );
}

export default NotificationSettingsPanel;
