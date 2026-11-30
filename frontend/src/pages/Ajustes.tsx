import NotificationSettingsPanel from "../components/NotificationSettingsPanel";
import PageHero from "../components/gm/PageHero";
import GmIcon from "../components/gm/GmIcon";
import UserAvatar from "../components/UserAvatar";
import { stagger } from "../lib/gm";
import type { Usuario } from "../types";

type AjustesProps = {
  usuario: Usuario;
  authToken: string | null;
  themeMode: "dark" | "light";
  onToggleTheme: () => void;
  onOpenProfile: () => void;
  onAuthExpired: () => void;
};

const ROLE_LABELS: Record<string, string> = {
  usuario: "Atleta",
  entrenador: "Entrenador",
  gimnasio: "Gimnasio",
};

function Ajustes({ usuario, authToken, themeMode, onToggleTheme, onOpenProfile, onAuthExpired }: AjustesProps) {
  const roleLabel = ROLE_LABELS[(usuario.tipo_usuario ?? "").toLowerCase()] ?? "Atleta";

  return (
    <main className="gm gm-narrow gm-settings">
      <PageHero
        eyebrow="Tu cuenta"
        title="Configuración"
        subtitle="Elegí cómo y cuándo te avisamos, y cómo se ve GymMaxxing."
      />

      <section className="gm-surface gm-account gm-reveal" style={stagger(2)}>
        <UserAvatar username={usuario.username} photoUrl={usuario.foto_perfil_url} className="gm-avatar gm-account-avatar" />
        <div className="gm-account-copy">
          <strong>@{usuario.username}</strong>
          <span>{usuario.email}</span>
          <div className="gm-account-tags">
            <span className="gm-tag accent">{roleLabel}</span>
            {usuario.pro_plan ? (
              <span className="gm-tag gold">
                <GmIcon name="crown" />
                PRO
              </span>
            ) : null}
          </div>
        </div>
        <button type="button" className="gm-btn ghost small" onClick={onOpenProfile}>
          Ver perfil
          <GmIcon name="arrowRight" />
        </button>
      </section>

      <NotificationSettingsPanel authToken={authToken} onAuthExpired={onAuthExpired} />

      <section className="gm-surface gm-reveal" style={stagger(5)} aria-labelledby="gm-theme-title">
        <div className="gm-surface-head">
          <div>
            <h2 id="gm-theme-title">Apariencia</h2>
            <p>Se guarda en este dispositivo.</p>
          </div>
        </div>
        <div className="gm-theme-options" role="radiogroup" aria-label="Tema">
          {(["light", "dark"] as const).map((mode) => (
            <button
              key={mode}
              type="button"
              role="radio"
              aria-checked={themeMode === mode}
              className={`gm-theme-option ${mode} ${themeMode === mode ? "selected" : ""}`}
              onClick={() => {
                if (themeMode !== mode) onToggleTheme();
              }}
            >
              <span className="gm-theme-preview" aria-hidden="true">
                <span />
                <span />
                <span />
              </span>
              <span className="gm-theme-label">
                <GmIcon name={mode === "light" ? "sun" : "moon"} />
                {mode === "light" ? "Claro" : "Oscuro"}
              </span>
              <span className="gm-theme-check" aria-hidden="true">
                <GmIcon name="check" />
              </span>
            </button>
          ))}
        </div>
      </section>
    </main>
  );
}

export default Ajustes;
