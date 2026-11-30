import { useEffect, useMemo, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { CircleMarker, MapContainer, Marker, Popup, TileLayer, useMap, useMapEvents } from "react-leaflet";
import { useNavigate } from "react-router-dom";
import type { Gimnasio } from "../types";
import VerifiedBadge from "../components/VerifiedBadge";
import { API_URL } from "../lib/api";

const API = API_URL;

type Position = {
  lat: number;
  lng: number;
};

// Ubicacion de respaldo (Pilar centro) si el navegador no comparte la ubicacion.
const FALLBACK_POSITION: Position = { lat: -34.4587, lng: -58.9142 };

const getLocationErrorMessage = (err: GeolocationPositionError) => {
  if (err.code === err.PERMISSION_DENIED) {
    return "No diste permiso de ubicacion, asi que te mostramos gimnasios en Pilar. Move el mapa y toca \"Buscar en esta zona\".";
  }
  if (err.code === err.TIMEOUT) {
    return "Tu ubicacion tardo demasiado en llegar, asi que te mostramos gimnasios en Pilar. Move el mapa y toca \"Buscar en esta zona\".";
  }
  return "No pudimos obtener tu ubicacion, asi que te mostramos gimnasios en Pilar. Move el mapa y toca \"Buscar en esta zona\".";
};

type MapCenterTrackerProps = {
  onCenterChange: (position: Position) => void;
};

function MapCenterTracker({ onCenterChange }: MapCenterTrackerProps) {
  const map = useMapEvents({
    moveend: () => {
      const center = map.getCenter();
      onCenterChange({ lat: center.lat, lng: center.lng });
    },
  });

  return null;
}

function MapRecenter({ position }: { position: Position }) {
  const map = useMap();

  useEffect(() => {
    map.setView([position.lat, position.lng], map.getZoom());
  }, [map, position.lat, position.lng]);

  return null;
}

const parseError = async (res: Response, fallback: string) => {
  try {
    const data = (await res.json()) as { error?: string };
    return data.error || fallback;
  } catch {
    return fallback;
  }
};

const getGymInitial = (name: string) => name.trim().charAt(0).toUpperCase() || "G";

const createGymIcon = (name: string) =>
  L.divIcon({
    className: "gym-avatar-marker",
    html: `<span>${getGymInitial(name)}</span>`,
    iconSize: [40, 40],
    iconAnchor: [20, 20],
    popupAnchor: [0, -22],
  });

type GimnasiosProps = {
  onBack?: () => void;
};

function Gimnasios({ onBack }: GimnasiosProps) {
  const navigate = useNavigate();
  const markerRefs = useRef<Record<string, L.Marker | null>>({});
  const [userPosition, setUserPosition] = useState<Position | null>(null);
  const [searchCenter, setSearchCenter] = useState<Position | null>(null);
  const [mapCenter, setMapCenter] = useState<Position | null>(null);
  const [gimnasios, setGimnasios] = useState<Gimnasio[]>([]);
  const [loadingLocation, setLoadingLocation] = useState(true);
  const [loadingGyms, setLoadingGyms] = useState(false);
  const [error, setError] = useState("");
  const [locationNotice, setLocationNotice] = useState("");

  const loading = loadingLocation || loadingGyms;

  const sortedGimnasios = useMemo(
    () => gimnasios.slice().sort((a, b) => a.nombre.localeCompare(b.nombre)),
    [gimnasios],
  );

  const buscarGimnasios = async (position: Position) => {
    try {
      setLoadingGyms(true);
      setError("");

      const params = new URLSearchParams({
        lat: String(position.lat),
        lng: String(position.lng),
      });
      const res = await fetch(`${API}/gimnasios/cercanos?${params.toString()}`);

      if (!res.ok) {
        throw new Error(await parseError(res, "No se pudieron cargar gimnasios cercanos"));
      }

      const data = (await res.json()) as Gimnasio[];
      setGimnasios(Array.isArray(data) ? data : []);
      setSearchCenter(position);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudieron cargar gimnasios cercanos");
      setGimnasios([]);
    } finally {
      setLoadingGyms(false);
    }
  };

  useEffect(() => {
    const startAt = (position: Position) => {
      setUserPosition(position);
      setMapCenter(position);
      setLoadingLocation(false);
      void buscarGimnasios(position);
    };

    if (!navigator.geolocation) {
      setLocationNotice("Tu navegador no permite usar geolocalizacion, asi que te mostramos gimnasios en Pilar.");
      startAt(FALLBACK_POSITION);
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (position) => {
        setLocationNotice("");
        startAt({
          lat: position.coords.latitude,
          lng: position.coords.longitude,
        });
      },
      (err) => {
        console.warn("Geolocalizacion fallo:", err.code, err.message);
        setLocationNotice(getLocationErrorMessage(err));
        startAt(FALLBACK_POSITION);
      },
      {
        enableHighAccuracy: false,
        timeout: 10000,
        maximumAge: 5 * 60 * 1000,
      },
    );
  }, []);

  const handleBuscarEnZona = () => {
    if (!mapCenter) {
      return;
    }

    void buscarGimnasios(mapCenter);
  };

  const openGymProfile = (gym: Gimnasio) => {
    if (!gym.perfil?.username) {
      return;
    }

    navigate(`/perfil/${encodeURIComponent(gym.perfil.username)}`);
  };

  const focusGymOnMap = (gym: Gimnasio) => {
    setSearchCenter({ lat: gym.latitud, lng: gym.longitud });
    setMapCenter({ lat: gym.latitud, lng: gym.longitud });

    window.setTimeout(() => {
      markerRefs.current[gym.id]?.openPopup();
    }, 250);
  };

  return (
    <main className="page-shell gyms-page">
      <section className="page-hero compact discover-branch-hero">
        {onBack ? (
          <button type="button" className="btn secondary" onClick={onBack}>
            Volver
          </button>
        ) : null}
        <div className="gyms-title-row">
          <div>
            <h1>Gimnasios cercanos</h1>
            <p className="subtitle">Encuentra gimnasios cerca de tu ubicacion actual.</p>
          </div>
          <div className="gyms-actions">
            <button
              type="button"
              className="btn"
              onClick={handleBuscarEnZona}
              disabled={!mapCenter || loading}
            >
              {loadingGyms ? "Buscando..." : "Buscar en esta zona"}
            </button>
          </div>
        </div>
      </section>

      {loadingLocation ? <div className="status">Buscando gimnasios cercanos...</div> : null}
      {locationNotice ? <div className="status">{locationNotice}</div> : null}
      {error ? <div className="status error">{error}</div> : null}

      {userPosition ? (
        <section className="gyms-layout">
          <div className="gyms-map-shell">
            <MapContainer
              center={[userPosition.lat, userPosition.lng]}
              zoom={14}
              className="gyms-map"
              scrollWheelZoom
            >
              <MapRecenter position={searchCenter ?? userPosition} />
              <MapCenterTracker onCenterChange={setMapCenter} />
              <TileLayer
                attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
                url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
              />
              <CircleMarker
                center={[userPosition.lat, userPosition.lng]}
                radius={9}
                pathOptions={{ color: "#7ed6a1", fillColor: "#7ed6a1", fillOpacity: 0.9 }}
              >
                <Popup>{locationNotice ? "Ubicacion de referencia (Pilar)" : "Tu ubicacion"}</Popup>
              </CircleMarker>
              {gimnasios.map((gym) => (
                <Marker
                  key={gym.id}
                  position={[gym.latitud, gym.longitud]}
                  icon={createGymIcon(gym.nombre)}
                  ref={(marker) => {
                    markerRefs.current[gym.id] = marker;
                  }}
                >
                  <Popup>
                    <div className="gym-popup">
                      <strong>{gym.nombre}</strong>
                      {gym.direccion ? <span>{gym.direccion}</span> : null}
                      <small className="verified-name">
                        {gym.perfil ? `@${gym.perfil.username}` : "Sin perfil vinculado"}
                        <VerifiedBadge tipoUsuario={gym.perfil?.tipoUsuario} />
                      </small>
                      <button
                        type="button"
                        className="btn compact"
                        onClick={() => openGymProfile(gym)}
                        disabled={!gym.perfil}
                      >
                        {gym.perfil ? "Ver gimnasio" : "Sin perfil"}
                      </button>
                    </div>
                  </Popup>
                </Marker>
              ))}
            </MapContainer>
          </div>

          <aside className="box gyms-list">
            <div className="gyms-list-head">
              <h2>Resultados</h2>
              <span>{loadingGyms ? "Buscando..." : `${gimnasios.length} gimnasio(s)`}</span>
            </div>
            {sortedGimnasios.length === 0 && !loadingGyms ? (
              <p className="helper-text">No hay gimnasios para mostrar en esta zona.</p>
            ) : null}
            {sortedGimnasios.map((gym) => (
              <button
                key={gym.id}
                type="button"
                className="gym-list-item"
                onClick={() => focusGymOnMap(gym)}
              >
                <div>
                  <strong>{gym.nombre}</strong>
                  <span>{gym.direccion || "Sin direccion disponible"}</span>
                </div>
                <small>Local</small>
              </button>
            ))}
          </aside>
        </section>
      ) : null}
    </main>
  );
}

export default Gimnasios;
