import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate, useNavigationType } from "react-router-dom";
import type { DiscoverRoutineSummary, EntrenamientoResumen, Usuario } from "../types";
import VerifiedBadge from "../components/VerifiedBadge";
import UserAvatar from "../components/UserAvatar";
import GmIcon, { type GmIconName } from "../components/gm/GmIcon";
import { formatCompact, formatCount, stagger } from "../lib/gm";
import { API_URL } from "../lib/api";

type TrendUser = Usuario & {
  followers_count: number;
  following_count: number;
  trainings_count: number;
  viewer_follows: boolean;
};

type TrendsResponse = {
  rutinas_mas_copiadas: DiscoverRoutineSummary[];
  rutinas_mas_guardadas: DiscoverRoutineSummary[];
  usuarios_mas_seguidos: TrendUser[];
  entrenamientos_mas_likeados: EntrenamientoResumen[];
  entrenamientos_mas_comentados: EntrenamientoResumen[];
  entrenamientos_mayor_volumen: EntrenamientoResumen[];
};

type TrendKind = keyof TrendsResponse;
type TrendItem = DiscoverRoutineSummary | TrendUser | EntrenamientoResumen;

type TrendConfig = {
  key: TrendKind;
  // Segmento de la URL: /descubrir/tendencias/<slug>
  slug: string;
  title: string;
  short: string;
  subtitle: string;
  empty: string;
  icon: GmIconName;
  unit: string;
};

type TendenciasProps = {
  usuario: Usuario;
  onOpenProfile?: (username: string) => void;
  onOpenTraining?: (training: EntrenamientoResumen) => void;
  onOpenRoutine?: (routineId: number) => void;
};

const API = API_URL;
const TRENDS_BASE_PATH = "/descubrir/tendencias";
const SCROLL_STORAGE_PREFIX = "gymmaxxing_trends_scroll:";

const TREND_CONFIGS: TrendConfig[] = [
  {
    key: "rutinas_mas_copiadas",
    slug: "rutinas-mas-usadas",
    title: "Top 10 rutinas más usadas",
    short: "Rutinas más usadas",
    subtitle: "Las rutinas que más gente copió para entrenar.",
    icon: "copy",
    unit: "copias",
    empty: "Todavía no hay rutinas copiadas.",
  },
  {
    key: "rutinas_mas_guardadas",
    slug: "rutinas-mas-guardadas",
    title: "Top 10 rutinas más guardadas",
    short: "Rutinas más guardadas",
    subtitle: "Las rutinas que más usuarios guardaron en su biblioteca.",
    icon: "bookmark",
    unit: "guardados",
    empty: "Todavía no hay rutinas guardadas.",
  },
  {
    key: "usuarios_mas_seguidos",
    slug: "usuarios-mas-seguidos",
    title: "Top 10 usuarios más seguidos",
    short: "Más seguidos",
    subtitle: "Los perfiles que más comunidad están juntando.",
    icon: "users",
    unit: "seguidores",
    empty: "Todavía no hay seguidores suficientes.",
  },
  {
    key: "entrenamientos_mas_likeados",
    slug: "entrenamientos-mas-bancados",
    title: "Top 10 entrenamientos más bancados",
    short: "Más bancados",
    subtitle: "Sesiones finalizadas con más likes.",
    icon: "heart",
    unit: "likes",
    empty: "Todavía no hay entrenamientos con likes.",
  },
  {
    key: "entrenamientos_mas_comentados",
    slug: "entrenamientos-mas-hablados",
    title: "Top 10 entrenamientos más hablados",
    short: "Más hablados",
    subtitle: "Las sesiones que más conversación generaron.",
    icon: "comment",
    unit: "comentarios",
    empty: "Todavía no hay entrenamientos comentados.",
  },
  {
    key: "entrenamientos_mayor_volumen",
    slug: "mayor-volumen",
    title: "Top 10 mayor volumen levantado",
    short: "Mayor volumen",
    subtitle: "Sesiones ordenadas por kilos × repeticiones totales.",
    icon: "dumbbell",
    unit: "kg levantados",
    empty: "Todavía no hay volumen registrado.",
  },
];

// Ultimos rankings cargados. Al volver desde un perfil, rutina o entrenamiento se muestran al
// instante (y se refrescan en segundo plano), asi el scroll puede volver a donde estaba.
let trendsCache: { viewerId: number; data: TrendsResponse } | null = null;

const getTrendConfigFromPath = (pathname: string) => {
  const slug = pathname.split("/")[3];
  return slug ? TREND_CONFIGS.find((config) => config.slug === slug) ?? null : null;
};

const isRoutine = (item: TrendItem): item is DiscoverRoutineSummary =>
  "id_rutina" in item;

const isTrendUser = (item: TrendItem): item is TrendUser =>
  "followers_count" in item && "tipo_usuario" in item && !("id_sesion" in item);

const getMetricValue = (kind: TrendKind, item: TrendItem) => {
  if (isRoutine(item)) {
    return kind === "rutinas_mas_copiadas" ? item.copy_count ?? 0 : item.save_count ?? 0;
  }

  if (isTrendUser(item)) {
    return item.followers_count ?? 0;
  }

  if (kind === "entrenamientos_mas_likeados") {
    return item.likes_count ?? 0;
  }

  if (kind === "entrenamientos_mas_comentados") {
    return item.comments_count ?? 0;
  }

  return Number(item.volumen_total ?? 0);
};

const formatMetric = (kind: TrendKind, value: number) =>
  kind === "entrenamientos_mayor_volumen" && value >= 10000 ? formatCompact(value) : formatCount(value);

const getAvatar = (item: TrendItem) => {
  if (isRoutine(item)) {
    return { username: item.creador_username, photo: item.creador_foto_perfil_url ?? null };
  }

  return { username: item.username, photo: item.foto_perfil_url ?? null };
};

const getTitle = (item: TrendItem) => {
  if (isRoutine(item)) {
    return item.nombre;
  }

  if (isTrendUser(item)) {
    return item.username;
  }

  return item.titulo;
};

const getSubtitle = (item: TrendItem) => {
  if (isRoutine(item)) {
    return `de ${item.creador_username} · ${item.total_ejercicios} ejercicios`;
  }

  if (isTrendUser(item)) {
    return `${item.trainings_count} entrenamientos · ${item.following_count} seguidos`;
  }

  return `de ${item.username} · ${item.total_series} series · ${item.total_ejercicios} ejercicios`;
};

const getItemKey = (item: TrendItem) =>
  isRoutine(item)
    ? `routine-${item.id_rutina}`
    : isTrendUser(item)
      ? `user-${item.id}`
      : `training-${item.id_sesion}`;

const getOpenLabel = (item: TrendItem) => {
  if (isRoutine(item)) {
    return `Ver rutina ${item.nombre}`;
  }

  if (isTrendUser(item)) {
    return `Ver perfil de ${item.username}`;
  }

  return `Ver entrenamiento ${item.titulo}`;
};

function Tendencias({ usuario, onOpenProfile, onOpenTraining, onOpenRoutine }: TendenciasProps) {
  const location = useLocation();
  const navigate = useNavigate();
  const navigationType = useNavigationType();
  const cachedTrends = trendsCache?.viewerId === usuario.id ? trendsCache.data : null;
  const [trends, setTrends] = useState<TrendsResponse | null>(cachedTrends);
  const [loading, setLoading] = useState(cachedTrends == null);
  const [error, setError] = useState("");
  const scrollRestoredRef = useRef(false);
  const panelRef = useRef<HTMLElement>(null);
  const scrollToPanelRef = useRef(false);

  // La categoria elegida vive en la URL (/descubrir/tendencias/<categoria>), asi "Volver" y el
  // boton atras del navegador regresan exactamente al ranking que se estaba mirando.
  const selectedConfig = getTrendConfigFromPath(location.pathname);
  const selectedTrend = selectedConfig?.key ?? null;
  const scrollStorageKey = `${SCROLL_STORAGE_PREFIX}${location.key}`;

  useEffect(() => {
    let cancelled = false;

    const loadTrends = async () => {
      try {
        const res = await fetch(`${API}/users/trends?viewer_id=${usuario.id}`);
        const data = (await res.json()) as TrendsResponse | { error?: string };

        if (!res.ok) {
          throw new Error("error" in data ? data.error || "No se pudieron cargar tendencias" : "No se pudieron cargar tendencias");
        }

        trendsCache = { viewerId: usuario.id, data: data as TrendsResponse };
        if (!cancelled) {
          setTrends(data as TrendsResponse);
          setError("");
        }
      } catch (err) {
        // Si ya habia datos en pantalla, un fallo del refresco en segundo plano no los tapa.
        if (!cancelled && trendsCache?.viewerId !== usuario.id) {
          setError(err instanceof Error ? err.message : "No se pudieron cargar tendencias");
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    void loadTrends();

    return () => {
      cancelled = true;
    };
  }, [usuario.id]);

  // Guardamos el scroll de esta entrada del historial mientras el usuario se mueve por la lista.
  useEffect(() => {
    let frame = 0;

    const saveScroll = () => {
      window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(() => {
        try {
          sessionStorage.setItem(scrollStorageKey, String(Math.round(window.scrollY)));
        } catch {
          // sessionStorage no disponible: simplemente no se restaura el scroll.
        }
      });
    };

    window.addEventListener("scroll", saveScroll, { passive: true });
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener("scroll", saveScroll);
    };
  }, [scrollStorageKey]);

  // Al volver con atras (navegacion POP), restauramos el scroll una vez que la lista esta dibujada.
  useEffect(() => {
    if (scrollRestoredRef.current || navigationType !== "POP" || !trends) {
      return;
    }

    scrollRestoredRef.current = true;

    let savedScroll = 0;
    try {
      savedScroll = Number(sessionStorage.getItem(scrollStorageKey) ?? "0");
    } catch {
      savedScroll = 0;
    }

    if (Number.isFinite(savedScroll) && savedScroll > 0) {
      window.requestAnimationFrame(() => {
        window.scrollTo({ top: savedScroll });
      });
    }
  }, [navigationType, scrollStorageKey, trends]);

  const selectTrend = (config: TrendConfig) => {
    if (config.key === selectedTrend) {
      return;
    }

    // replace: cambiar de categoria no agrega entradas al historial ni recarga nada.
    scrollToPanelRef.current = true;
    navigate(`${TRENDS_BASE_PATH}/${config.slug}`, { replace: true });
  };

  // En celular el ranking queda abajo de todas las categorias: al elegir una, bajamos hasta el
  // ranking para que se vea el cambio (si ya esta a la vista, no se mueve nada).
  useEffect(() => {
    if (!scrollToPanelRef.current || !selectedTrend) {
      return;
    }

    scrollToPanelRef.current = false;
    const panel = panelRef.current;
    if (!panel) {
      return;
    }

    if (panel.getBoundingClientRect().top > window.innerHeight * 0.75) {
      panel.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, [selectedTrend]);

  const openItem = (item: TrendItem) => {
    if (isRoutine(item)) {
      onOpenRoutine?.(item.id_rutina);
      return;
    }

    if (isTrendUser(item)) {
      onOpenProfile?.(item.username);
      return;
    }

    onOpenTraining?.(item);
  };

  const canOpenItem = (item: TrendItem) =>
    isRoutine(item) ? Boolean(onOpenRoutine) : isTrendUser(item) ? Boolean(onOpenProfile) : Boolean(onOpenTraining);

  const selectedItems = selectedTrend == null ? [] : trends?.[selectedTrend] ?? [];

  const renderName = (item: TrendItem) => {
    const tipo = isTrendUser(item) ? item.tipo_usuario : isRoutine(item) ? item.creador_tipo_usuario : item.tipo_usuario;
    return (
      <>
        <span className="gm-trend-name-text">{getTitle(item)}</span>
        {isTrendUser(item) ? <VerifiedBadge tipoUsuario={tipo} /> : null}
      </>
    );
  };

  const renderSelected = (config: TrendConfig) => {
    if (selectedItems.length === 0) {
      return (
        <div className="gm-empty gm-reveal">
          <GmIcon name={config.icon} />
          <strong>{config.empty}</strong>
          <span>Cuando haya más actividad, este top se llena solo.</span>
        </div>
      );
    }

    const allItems: TrendItem[] = selectedItems;
    const podium = allItems.slice(0, 3).map((item, index) => ({ item, rank: index + 1 }));
    const rest = allItems.slice(3);
    const topValue = Math.max(1, getMetricValue(config.key, allItems[0]));
    // Orden visual del podio: 2° · 1° · 3°
    const podiumOrder = podium.length === 3 ? [podium[1], podium[0], podium[2]] : podium;

    return (
      <>
        <ol className={`gm-podium count-${podium.length}`} aria-label="Podio">
          {podiumOrder.map(({ item, rank }) => {
            const avatar = getAvatar(item);
            const clickable = canOpenItem(item);
            const value = getMetricValue(config.key, item);
            return (
              <li key={getItemKey(item)} className={`gm-podium-spot rank-${rank}`} style={stagger(rank === 1 ? 0 : rank)}>
                <button
                  type="button"
                  className="gm-podium-tile"
                  onClick={() => openItem(item)}
                  disabled={!clickable}
                  aria-label={`${rank}° puesto. ${getOpenLabel(item)}`}
                >
                  <span className="gm-podium-medal" aria-hidden="true">
                    {rank === 1 ? <GmIcon name="crown" /> : rank}
                  </span>
                  <UserAvatar username={avatar.username} photoUrl={avatar.photo} className="gm-avatar gm-podium-avatar" />
                  <strong className="gm-podium-name verified-name">{renderName(item)}</strong>
                  <small className="gm-podium-sub">{getSubtitle(item)}</small>
                  <span className="gm-podium-metric">
                    <b>{formatMetric(config.key, value)}</b>
                    <small>{config.unit}</small>
                  </span>
                </button>
                <span className="gm-podium-step" aria-hidden="true">
                  {rank}
                </span>
              </li>
            );
          })}
        </ol>

        {rest.length > 0 ? (
          <ol className="gm-trend-rows" start={4}>
            {rest.map((item, index) => {
              const rank = index + 4;
              const avatar = getAvatar(item);
              const clickable = canOpenItem(item);
              const value = getMetricValue(config.key, item);
              const pct = Math.max(4, Math.round((value / topValue) * 100));
              return (
                <li key={getItemKey(item)} className="gm-trend-row gm-reveal" style={stagger(index + 3)}>
                  <button
                    type="button"
                    className="gm-trend-row-hit"
                    onClick={() => openItem(item)}
                    disabled={!clickable}
                    aria-label={getOpenLabel(item)}
                  >
                    <span className="gm-trend-rank">{rank}</span>
                    <UserAvatar username={avatar.username} photoUrl={avatar.photo} className="gm-avatar" />
                    <span className="gm-trend-copy">
                      <strong className="verified-name">{renderName(item)}</strong>
                      <small>{getSubtitle(item)}</small>
                    </span>
                    <span className="gm-trend-bar" aria-hidden="true">
                      <i style={stagger(index + 3, { width: `${pct}%` })} />
                    </span>
                    <span className="gm-trend-value">
                      <b>{formatMetric(config.key, value)}</b>
                      <small>{config.unit}</small>
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>
        ) : null}
      </>
    );
  };

  return (
    <>
      <nav className="gm-trend-tabs" aria-label="Rankings de tendencias">
        {TREND_CONFIGS.map((config, index) => (
          <button
            key={config.key}
            type="button"
            className={`gm-trend-tab gm-reveal ${selectedTrend === config.key ? "active" : ""}`}
            style={stagger(index + 2)}
            onClick={() => selectTrend(config)}
            aria-pressed={selectedTrend === config.key}
          >
            <span className="gm-trend-tab-icon">
              <GmIcon name={config.icon} />
            </span>
            <span className="gm-trend-tab-label">{config.short}</span>
          </button>
        ))}
      </nav>

      {loading ? (
        <div className="gm-trend-loading" aria-busy="true">
          {[0, 1, 2].map((index) => (
            <span key={index} className="gm-skeleton" />
          ))}
        </div>
      ) : null}
      {error ? (
        <p className="gm-notice error" role="alert">
          <GmIcon name="info" />
          {error}
        </p>
      ) : null}

      {!loading && !error && selectedConfig ? (
        <section className="gm-surface gm-trend-panel gm-fade" ref={panelRef} key={selectedConfig.key}>
          <div className="gm-surface-head">
            <div>
              <h2>{selectedConfig.title}</h2>
              <p>{selectedConfig.subtitle}</p>
            </div>
            <span className="gm-tag accent">
              <GmIcon name={selectedConfig.icon} />
              {selectedItems.length} en el ranking
            </span>
          </div>
          {renderSelected(selectedConfig)}
        </section>
      ) : null}

      {!loading && !error && !selectedConfig && trends ? (
        <section className="gm-trend-overview" aria-label="Resumen de tendencias">
          {TREND_CONFIGS.map((config, index) => {
            const items = trends[config.key] ?? [];
            const topValue = Math.max(1, items[0] ? getMetricValue(config.key, items[0]) : 1);
            return (
              <article key={config.key} className="gm-trend-preview gm-reveal gm-lift" style={stagger(index + 4)}>
                <header>
                  <span className="gm-icon-badge">
                    <GmIcon name={config.icon} />
                  </span>
                  <div>
                    <h3>{config.short}</h3>
                    <small>{config.subtitle}</small>
                  </div>
                </header>
                {items.length === 0 ? (
                  <p className="gm-trend-preview-empty">{config.empty}</p>
                ) : (
                  <ol>
                    {items.slice(0, 3).map((item, itemIndex) => {
                      const avatar = getAvatar(item);
                      const value = getMetricValue(config.key, item);
                      return (
                        <li key={getItemKey(item)}>
                          <span className={`gm-mini-rank r${itemIndex + 1}`}>{itemIndex + 1}</span>
                          <UserAvatar username={avatar.username} photoUrl={avatar.photo} className="gm-avatar gm-mini-avatar" />
                          <span className="gm-mini-name">{getTitle(item)}</span>
                          <span className="gm-mini-bar" aria-hidden="true">
                            <i style={stagger(index + itemIndex + 4, { width: `${Math.max(6, Math.round((value / topValue) * 100))}%` })} />
                          </span>
                          <b>{formatMetric(config.key, value)}</b>
                        </li>
                      );
                    })}
                  </ol>
                )}
                <button type="button" className="gm-trend-preview-cta" onClick={() => selectTrend(config)}>
                  Ver el top 10
                  <GmIcon name="arrowRight" />
                </button>
              </article>
            );
          })}
        </section>
      ) : null}
    </>
  );
}

export default Tendencias;
