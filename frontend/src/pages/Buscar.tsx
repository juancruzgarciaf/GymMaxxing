import { useEffect, useRef, useState } from "react";
import type { SearchUser, Usuario } from "../types";
import VerifiedBadge from "../components/VerifiedBadge";
import UserAvatar from "../components/UserAvatar";
import searchEmptyBodybuilders from "../assets/search-empty-bodybuilders.png";
import { API_URL } from "../lib/api";
import PageHero from "../components/gm/PageHero";
import GmIcon from "../components/gm/GmIcon";
import { formatCount, stagger } from "../lib/gm";

type BuscarProps = {
  usuario: Usuario;
  query: string;
  resultados: SearchUser[];
  onQueryChange: (query: string) => void;
  onResultadosChange: (resultados: SearchUser[] | ((prev: SearchUser[]) => SearchUser[])) => void;
  onOpenProfile: (username: string) => void;
};

type RecentSearchUser = Pick<SearchUser, "id" | "username" | "foto_perfil_url" | "tipo_usuario">;

const API = API_URL;
const SEARCH_DEBOUNCE_MS = 250;
const MAX_RECENT_SEARCHES = 10;

const recentSearchesKey = (userId: number) => `gymmaxxing_recent_searches_v1_${userId}`;

const toRecentSearchUser = (user: RecentSearchUser): RecentSearchUser => ({
  id: user.id,
  username: user.username,
  foto_perfil_url: user.foto_perfil_url ?? null,
  tipo_usuario: user.tipo_usuario ?? "",
});

const readRecentSearches = (userId: number): RecentSearchUser[] => {
  try {
    const raw = localStorage.getItem(recentSearchesKey(userId));
    if (!raw) {
      return [];
    }

    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return [];
    }

    return parsed
      .filter(
        (item): item is RecentSearchUser =>
          typeof item === "object" &&
          item !== null &&
          typeof (item as RecentSearchUser).id === "number" &&
          typeof (item as RecentSearchUser).username === "string"
      )
      .map(toRecentSearchUser)
      .slice(0, MAX_RECENT_SEARCHES);
  } catch {
    return [];
  }
};

const writeRecentSearches = (userId: number, items: RecentSearchUser[]) => {
  try {
    if (items.length === 0) {
      localStorage.removeItem(recentSearchesKey(userId));
      return;
    }

    localStorage.setItem(recentSearchesKey(userId), JSON.stringify(items));
  } catch {
    // Si el storage no está disponible, el historial queda solo en memoria.
  }
};

type SearchUserRowProps = {
  user: RecentSearchUser & Partial<Pick<SearchUser, "followers_count" | "lo_sigo">>;
  index: number;
  onOpen: () => void;
  onRemove?: () => void;
};

function SearchUserRow({ user, index, onOpen, onRemove }: SearchUserRowProps) {
  return (
    <li className="gm-search-row gm-reveal" style={stagger(Math.min(index, 10))}>
      <button
        type="button"
        className="gm-search-row-open"
        onClick={onOpen}
        aria-label={`Ver perfil de ${user.username}`}
      >
        <UserAvatar username={user.username} photoUrl={user.foto_perfil_url} className="gm-avatar" />
        <span className="gm-search-row-copy">
          <strong className="verified-name">
            <span className="gm-trend-name-text">{user.username}</span>
            <VerifiedBadge tipoUsuario={user.tipo_usuario} />
          </strong>
          {user.followers_count != null ? (
            <small>
              {formatCount(user.followers_count)} {user.followers_count === 1 ? "seguidor" : "seguidores"}
            </small>
          ) : (
            <small>Búsqueda reciente</small>
          )}
        </span>
        {user.lo_sigo ? <span className="gm-tag ok">Lo seguís</span> : null}
        <GmIcon name="arrowRight" className="gm-search-row-arrow" />
      </button>

      {onRemove ? (
        <button
          type="button"
          className="gm-search-row-remove"
          onClick={onRemove}
          aria-label={`Quitar a ${user.username} de recientes`}
          title="Quitar de recientes"
        >
          <GmIcon name="close" />
        </button>
      ) : null}
    </li>
  );
}

type SuggestedUser = {
  id: number;
  username: string;
  tipo_usuario: string;
  foto_perfil_url: string | null;
  followers_count: number;
  viewer_follows: boolean;
  categoria: "oficial" | "coach" | "influencer" | "atleta";
};

const SUGGESTION_LABEL: Record<SuggestedUser["categoria"], string> = {
  oficial: "Oficial",
  coach: "Coach",
  influencer: "Influencer",
  atleta: "Atleta",
};

function Buscar({
  usuario,
  query,
  resultados,
  onQueryChange,
  onResultadosChange,
  onOpenProfile,
}: BuscarProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [searchedQuery, setSearchedQuery] = useState("");
  const [recentSearches, setRecentSearches] = useState<RecentSearchUser[]>(() =>
    readRecentSearches(usuario.id)
  );
  const inputRef = useRef<HTMLInputElement>(null);
  const [suggestions, setSuggestions] = useState<SuggestedUser[]>([]);

  // Sugerencias para cuando el buscador está vacío: cuentas destacadas que todavía no seguís.
  useEffect(() => {
    let cancelled = false;
    fetch(`${API}/users/atletas?viewer_id=${usuario.id}`)
      .then((res) => (res.ok ? (res.json() as Promise<SuggestedUser[]>) : []))
      .then((data) => {
        if (!cancelled && Array.isArray(data)) {
          setSuggestions(data.filter((item) => !item.viewer_follows && item.categoria !== "atleta").slice(0, 6));
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [usuario.id]);

  const cleanQuery = query.trim();
  const isSearchEmpty = cleanQuery.length === 0;
  const showNoResults =
    !isSearchEmpty && !loading && !error && searchedQuery === cleanQuery && resultados.length === 0;

  // Búsqueda en vivo: cada cambio del texto dispara una búsqueda (con un pequeño debounce)
  // y cancela la anterior para que nunca pise resultados más nuevos.
  useEffect(() => {
    if (!cleanQuery) {
      return;
    }

    const controller = new AbortController();
    const timeoutId = window.setTimeout(async () => {
      setLoading(true);
      setError("");

      try {
        const res = await fetch(
          `${API}/users/search?q=${encodeURIComponent(cleanQuery)}&viewer_id=${usuario.id}`,
          { signal: controller.signal }
        );
        const data = (await res.json()) as SearchUser[] | { error?: string };

        if (!res.ok) {
          throw new Error(
            "error" in data ? data.error || "No se pudo buscar usuarios" : "No se pudo buscar usuarios"
          );
        }

        onResultadosChange(Array.isArray(data) ? data : []);
        setSearchedQuery(cleanQuery);
      } catch (err) {
        if (controller.signal.aborted) {
          return;
        }
        setError(err instanceof Error ? err.message : "No se pudo buscar usuarios");
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }, SEARCH_DEBOUNCE_MS);

    return () => {
      window.clearTimeout(timeoutId);
      controller.abort();
    };
  }, [cleanQuery, usuario.id, onResultadosChange]);

  const handleQueryChange = (value: string) => {
    onQueryChange(value);

    if (!value.trim()) {
      onResultadosChange([]);
      setSearchedQuery("");
      setLoading(false);
      setError("");
    }
  };

  const clearQuery = () => {
    handleQueryChange("");
    inputRef.current?.focus();
  };

  const updateRecentSearches = (next: RecentSearchUser[]) => {
    setRecentSearches(next);
    writeRecentSearches(usuario.id, next);
  };

  const openUser = (user: RecentSearchUser) => {
    updateRecentSearches(
      [toRecentSearchUser(user), ...recentSearches.filter((item) => item.id !== user.id)].slice(
        0,
        MAX_RECENT_SEARCHES
      )
    );
    onOpenProfile(user.username);
  };

  const removeRecentSearch = (userId: number) => {
    updateRecentSearches(recentSearches.filter((item) => item.id !== userId));
  };

  const clearRecentSearches = () => {
    updateRecentSearches([]);
  };

  return (
    <main className="gm gm-narrow gm-find">
      <PageHero
        eyebrow="Buscar"
        title="Encontrá gente para seguir"
        subtitle="Buscá por nombre de usuario: atletas, coaches y gimnasios."
      />

      <section className="gm-find-box gm-reveal" style={stagger(3)} role="search">
        <label className="gm-search gm-find-input">
          <GmIcon name="search" />
          <input
            ref={inputRef}
            type="search"
            name="gm-search-query"
            placeholder="Buscar usuarios"
            aria-label="Buscar usuarios"
            value={query}
            onChange={(event) => handleQueryChange(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Escape" && query) {
                event.preventDefault();
                clearQuery();
              }
            }}
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="none"
            spellCheck={false}
            enterKeyHint="search"
            data-1p-ignore="true"
            data-lpignore="true"
            data-bwignore="true"
            data-form-type="other"
          />
          {loading ? <span className="gm-find-spinner" aria-hidden="true" /> : null}
          {query && !loading ? (
            <button
              type="button"
              className="gm-search-clear"
              onClick={clearQuery}
              aria-label="Borrar búsqueda"
              title="Borrar búsqueda"
            >
              <GmIcon name="close" />
            </button>
          ) : null}
        </label>
      </section>

      {error ? (
        <p className="gm-notice error" role="alert">
          <GmIcon name="info" />
          {error}
        </p>
      ) : null}

      {isSearchEmpty ? (
        <>
          {recentSearches.length > 0 ? (
            <section className="gm-surface gm-find-section gm-reveal" style={stagger(4)}>
              <div className="gm-find-section-head">
                <h2>
                  <GmIcon name="history" />
                  Recientes
                </h2>
                <button type="button" className="gm-link-btn" onClick={clearRecentSearches}>
                  Borrar todo
                </button>
              </div>
              <ul className="gm-search-list">
                {recentSearches.map((item, index) => (
                  <SearchUserRow
                    key={item.id}
                    user={item}
                    index={index}
                    onOpen={() => openUser(item)}
                    onRemove={() => removeRecentSearch(item.id)}
                  />
                ))}
              </ul>
            </section>
          ) : null}

          {suggestions.length > 0 ? (
            <section className="gm-find-section gm-reveal" style={stagger(5)}>
              <div className="gm-find-section-head">
                <h2>
                  <GmIcon name="sparkle" />
                  Sugeridos para vos
                </h2>
              </div>
              <div className="gm-suggest-grid">
                {suggestions.map((item, index) => (
                  <button
                    key={item.id}
                    type="button"
                    className="gm-suggest gm-reveal gm-lift"
                    style={stagger(index + 6)}
                    onClick={() => openUser(item)}
                  >
                    <UserAvatar username={item.username} photoUrl={item.foto_perfil_url} className="gm-avatar gm-suggest-avatar" />
                    <strong>@{item.username}</strong>
                    <small>
                      {SUGGESTION_LABEL[item.categoria]} · {formatCount(item.followers_count)} seguidores
                    </small>
                  </button>
                ))}
              </div>
            </section>
          ) : null}

          {recentSearches.length === 0 && suggestions.length === 0 ? (
            <section className="gm-find-illustration gm-fade" aria-hidden="true">
              <img src={searchEmptyBodybuilders} alt="" />
            </section>
          ) : null}
        </>
      ) : (
        <section className="gm-surface gm-find-section" aria-busy={loading}>
          <div className="gm-find-section-head">
            <h2>
              {searchedQuery === cleanQuery && !loading
                ? `${resultados.length} ${resultados.length === 1 ? "resultado" : "resultados"}`
                : "Buscando..."}
            </h2>
          </div>
          <ul className="gm-search-list">
            {resultados.map((item, index) => (
              <SearchUserRow key={item.id} user={item} index={index} onOpen={() => openUser(item)} />
            ))}
          </ul>
          {showNoResults ? (
            <div className="gm-empty">
              <GmIcon name="search" />
              <strong>No encontramos usuarios para "{cleanQuery}"</strong>
              <span>Revisá cómo está escrito o probá con una parte del nombre.</span>
            </div>
          ) : null}
        </section>
      )}
    </main>
  );
}

export default Buscar;
