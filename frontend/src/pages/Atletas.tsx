import { useEffect, useMemo, useState } from "react";
import PageHero from "../components/gm/PageHero";
import GmIcon, { type GmIconName } from "../components/gm/GmIcon";
import UserAvatar from "../components/UserAvatar";
import { API_URL } from "../lib/api";
import { formatCount, stagger } from "../lib/gm";
import type { Usuario } from "../types";

type AthleteCategory = "oficial" | "coach" | "influencer" | "atleta";

type Athlete = {
  id: number;
  username: string;
  tipo_usuario: string;
  foto_perfil_url: string | null;
  nivel_entrenamiento: string | null;
  objetivo_entrenamiento: string | null;
  nacionalidad: string | null;
  followers_count: number;
  following_count: number;
  trainings_count: number;
  routines_count: number;
  viewer_follows: boolean;
  categoria: AthleteCategory;
};

type Filter = "todos" | "influencer" | "coach" | "atleta";

type AtletasProps = {
  usuario: Usuario;
  onBack: () => void;
  onOpenProfile?: (username: string) => void;
};

const CATEGORY_INFO: Record<AthleteCategory, { label: string; icon: GmIconName }> = {
  oficial: { label: "Oficial", icon: "verified" },
  coach: { label: "Coach", icon: "medal" },
  influencer: { label: "Influencer", icon: "star" },
  atleta: { label: "Atleta", icon: "dumbbell" },
};

const FILTERS: Array<{ value: Filter; label: string }> = [
  { value: "todos", label: "Todos" },
  { value: "influencer", label: "Influencers" },
  { value: "coach", label: "Coaches" },
  { value: "atleta", label: "Comunidad" },
];

const capitalize = (value: string | null) => (value ? value.charAt(0).toUpperCase() + value.slice(1) : null);

// Los oficiales y los coaches también se muestran como destacados junto a los influencers.
const isFeatured = (athlete: Athlete) => athlete.categoria !== "atleta";

function Atletas({ usuario, onBack, onOpenProfile }: AtletasProps) {
  const [athletes, setAthletes] = useState<Athlete[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("todos");
  const [pendingFollowId, setPendingFollowId] = useState<number | null>(null);

  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      try {
        setLoading(true);
        const res = await fetch(`${API_URL}/users/atletas?viewer_id=${usuario.id}`);
        const data = (await res.json()) as Athlete[] | { error?: string };
        if (!res.ok || !Array.isArray(data)) {
          throw new Error(!Array.isArray(data) && data.error ? data.error : "No se pudieron cargar los atletas");
        }
        if (!cancelled) {
          setAthletes(data);
          setError("");
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "No se pudieron cargar los atletas");
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    void load();
    return () => {
      cancelled = true;
    };
  }, [usuario.id]);

  const visible = useMemo(() => {
    const cleanQuery = query.trim().toLowerCase();
    return athletes.filter((athlete) => {
      if (cleanQuery && !athlete.username.toLowerCase().includes(cleanQuery)) return false;
      if (filter === "todos") return true;
      if (filter === "influencer") return athlete.categoria === "influencer" || athlete.categoria === "oficial";
      return athlete.categoria === filter;
    });
  }, [athletes, filter, query]);

  const featured = filter === "atleta" ? [] : visible.filter(isFeatured);
  const community = filter === "todos" || filter === "atleta" ? visible.filter((athlete) => !isFeatured(athlete)) : [];

  const toggleFollow = async (athlete: Athlete) => {
    const following = athlete.viewer_follows;
    setPendingFollowId(athlete.id);
    // Optimista: se actualiza al toque y se revierte si falla.
    setAthletes((prev) =>
      prev.map((item) =>
        item.id === athlete.id
          ? { ...item, viewer_follows: !following, followers_count: item.followers_count + (following ? -1 : 1) }
          : item
      )
    );

    try {
      const res = await fetch(`${API_URL}/users/${athlete.id}/follow`, {
        method: following ? "DELETE" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ seguidor_id: usuario.id }),
      });
      if (!res.ok) {
        throw new Error("No se pudo actualizar el seguimiento");
      }
    } catch (err) {
      setAthletes((prev) =>
        prev.map((item) =>
          item.id === athlete.id ? { ...item, viewer_follows: following, followers_count: athlete.followers_count } : item
        )
      );
      setError(err instanceof Error ? err.message : "No se pudo actualizar el seguimiento");
    } finally {
      setPendingFollowId(null);
    }
  };

  const renderFollow = (athlete: Athlete, small = false) => (
    <button
      type="button"
      className={`gm-btn ${athlete.viewer_follows ? "ghost" : ""} ${small ? "small" : ""} gm-follow-btn`}
      onClick={(event) => {
        event.stopPropagation();
        void toggleFollow(athlete);
      }}
      disabled={pendingFollowId === athlete.id}
      aria-pressed={athlete.viewer_follows}
    >
      <GmIcon name={athlete.viewer_follows ? "check" : "userPlus"} />
      {athlete.viewer_follows ? "Siguiendo" : "Seguir"}
    </button>
  );

  return (
    <main className="gm gm-athletes">
      <PageHero
        onBack={onBack}
        backLabel="Descubrir"
        eyebrow="Atletas"
        title="Gente para seguir"
        subtitle="Influencers, coaches y atletas de la comunidad. Seguilos para ver sus entrenamientos en tu inicio."
      />

      <div className="gm-athletes-controls gm-reveal" style={stagger(3)}>
        <label className="gm-search">
          <GmIcon name="search" />
          <input
            type="search"
            placeholder="Buscar atleta por usuario"
            aria-label="Buscar atleta"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </label>
        <div className="gm-segmented" role="group" aria-label="Filtrar atletas">
          {FILTERS.map((option) => (
            <button
              key={option.value}
              type="button"
              aria-pressed={filter === option.value}
              onClick={() => setFilter(option.value)}
            >
              {option.label}
            </button>
          ))}
        </div>
      </div>

      {error ? (
        <p className="gm-notice error" role="alert">
          <GmIcon name="info" />
          {error}
        </p>
      ) : null}

      {loading ? (
        <div className="gm-athlete-grid" aria-busy="true">
          {[0, 1, 2, 3].map((index) => (
            <span key={index} className="gm-skeleton" style={{ height: 270 }} />
          ))}
        </div>
      ) : null}

      {!loading && featured.length > 0 ? (
        <section className="gm-athlete-section">
          <h2 className="gm-section-title">
            <GmIcon name="star" />
            Destacados
            <span>{featured.length}</span>
          </h2>
          <div className="gm-athlete-grid">
            {featured.map((athlete, index) => {
              const info = CATEGORY_INFO[athlete.categoria];
              return (
                <article
                  key={athlete.id}
                  className={`gm-athlete gm-reveal gm-lift cat-${athlete.categoria}`}
                  style={stagger(index + 4)}
                  role="button"
                  tabIndex={0}
                  onClick={() => onOpenProfile?.(athlete.username)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") onOpenProfile?.(athlete.username);
                  }}
                  aria-label={`Ver perfil de ${athlete.username}`}
                >
                  <span className="gm-athlete-cover" aria-hidden="true" />
                  <UserAvatar username={athlete.username} photoUrl={athlete.foto_perfil_url} className="gm-avatar gm-athlete-avatar" />
                  <span className={`gm-athlete-badge cat-${athlete.categoria}`}>
                    <GmIcon name={info.icon} />
                    {info.label}
                  </span>
                  <strong className="gm-athlete-name">@{athlete.username}</strong>
                  <small className="gm-athlete-meta">
                    {[capitalize(athlete.nivel_entrenamiento), capitalize(athlete.objetivo_entrenamiento)]
                      .filter(Boolean)
                      .join(" · ") || "Atleta de GymMaxxing"}
                  </small>
                  <dl className="gm-athlete-stats">
                    <div>
                      <dt>Seguidores</dt>
                      <dd>{formatCount(athlete.followers_count)}</dd>
                    </div>
                    <div>
                      <dt>Entrenos</dt>
                      <dd>{formatCount(athlete.trainings_count)}</dd>
                    </div>
                    <div>
                      <dt>Rutinas</dt>
                      <dd>{formatCount(athlete.routines_count)}</dd>
                    </div>
                  </dl>
                  {renderFollow(athlete)}
                </article>
              );
            })}
          </div>
        </section>
      ) : null}

      {!loading && community.length > 0 ? (
        <section className="gm-athlete-section">
          <h2 className="gm-section-title">
            <GmIcon name="users" />
            Comunidad
            <span>{community.length}</span>
          </h2>
          <div className="gm-people-grid">
            {community.map((athlete, index) => (
              <article
                key={athlete.id}
                className="gm-person gm-reveal"
                style={stagger(Math.min(index, 12) + 4)}
                role="button"
                tabIndex={0}
                onClick={() => onOpenProfile?.(athlete.username)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") onOpenProfile?.(athlete.username);
                }}
                aria-label={`Ver perfil de ${athlete.username}`}
              >
                <UserAvatar username={athlete.username} photoUrl={athlete.foto_perfil_url} className="gm-avatar" />
                <span className="gm-person-copy">
                  <strong>@{athlete.username}</strong>
                  <small>
                    {formatCount(athlete.followers_count)} seguidores · {formatCount(athlete.trainings_count)} entrenos
                  </small>
                </span>
                {renderFollow(athlete, true)}
              </article>
            ))}
          </div>
        </section>
      ) : null}

      {!loading && !error && featured.length === 0 && community.length === 0 ? (
        <div className="gm-empty">
          <GmIcon name="search" />
          <strong>{query.trim() ? `No encontramos a "${query.trim()}"` : "Todavía no hay atletas para mostrar"}</strong>
          <span>Probá con otro nombre o cambiá el filtro.</span>
        </div>
      ) : null}
    </main>
  );
}

export default Atletas;
