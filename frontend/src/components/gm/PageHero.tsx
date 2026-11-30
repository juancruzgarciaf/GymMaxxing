import type { ReactNode } from "react";
import GmIcon from "./GmIcon";
import { stagger } from "../../lib/gm";

type PageHeroProps = {
  eyebrow?: string;
  title: ReactNode;
  subtitle?: ReactNode;
  onBack?: () => void;
  backLabel?: string;
  actions?: ReactNode;
  children?: ReactNode;
};

// Encabezado común de las pantallas rediseñadas: volver + eyebrow + título + bajada + acciones.
function PageHero({ eyebrow, title, subtitle, onBack, backLabel = "Volver", actions, children }: PageHeroProps) {
  return (
    <header className="gm-hero">
      {onBack ? (
        <button type="button" className="gm-back gm-reveal" onClick={onBack}>
          <GmIcon name="back" />
          {backLabel}
        </button>
      ) : null}
      <div className="gm-hero-top">
        <div className="gm-hero-copy">
          {eyebrow ? (
            <span className="gm-eyebrow gm-reveal" style={stagger(0)}>
              {eyebrow}
            </span>
          ) : null}
          <h1 className="gm-reveal" style={stagger(1)}>
            {title}
          </h1>
          {subtitle ? (
            <p className="gm-hero-sub gm-reveal" style={stagger(2)}>
              {subtitle}
            </p>
          ) : null}
        </div>
        {actions ? (
          <div className="gm-hero-actions gm-reveal" style={stagger(3)}>
            {actions}
          </div>
        ) : null}
      </div>
      {children}
    </header>
  );
}

export default PageHero;
