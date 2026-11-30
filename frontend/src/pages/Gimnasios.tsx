import { useEffect, useMemo, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { CircleMarker, MapContainer, Marker, Popup, TileLayer, useMap, useMapEvents } from "react-leaflet";
import { useNavigate } from "react-router-dom";
import type { Gimnasio } from "../types";
import VerifiedBadge from "../components/VerifiedBadge";
import { API_URL } from "../lib/api";
import PageHero from "../components/gm/PageHero";
import GmIcon from "../components/gm/GmIcon";
import { stagger } from "../lib/gm";

const API = API_URL;

type Position = {
  lat: number;
  lng: number;
};

// Ubicacion de respaldo (Pilar centro) si el navegador no comparte la ubicacion.
const FALLBACK_POSITION: Position = { lat: -34.4587, lng: -58.9142 };

const getLocationErrorMessage = (err: GeolocationPositionError) => {
  if (err.code === err.PERMISSION_DENIED) {
    return "No diste permiso de ubicación, así que te mostramos gimnasios en Pilar. Mové el mapa y tocá \"Buscar en esta zona\".";
  }
  if (err.code === err.TIMEOUT) {
    return "Tu ubicación tardó demasiado en llegar, así que te mostramos gimnasios en Pilar. Mové el mapa y tocá \"Buscar en esta zona\".";
  }
  return "No pudimos obtener tu ubicación, así que te mostramos gimnasios en Pilar. Mové el mapa y tocá \"Buscar en esta zona\".";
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

// Distancia en línea recta (fórmula de haversine), en kilómetros.
const distanceKm = (a: Position, b: Position) => {
  const toRad = (value: number) => (value * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(h));
};

const formatDistance = (km: number) => {
  const meters = Math.max(50, Math.round((km * 1000) / 50) * 50);
  return meters < 1000 ? `${meters} m` : `${km.toLocaleString("es-AR", { maximumFractionDigits: 1 })} km`;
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

  const [selectedGymId, setSelectedGymId] = useState<string | null>(null);

  // Ordenados por cercanía a tu ubicación (o a la de referencia si no diste permiso).
  const sortedGimnasios = useMemo(() => {
    const origin = userPosition;
    return gimnasios
      .map((gym) => ({
        gym,
        distance: origin ? distanceKm(origin, { lat: gym.latitud, lng: gym.longitud }) : null,
      }))
      .sort((a, b) =>
        a.distance != null && b.distance != null ? a.distance - b.distance : a.gym.nombre.localeCompare(b.gym.nombre),
      );
  }, [gimnasios, userPosition]);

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
      setLocationNotice("Tu navegador no permite usar la ubicación, así que te mostramos gimnasios en Pilar.");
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
    setSelectedGymId(gym.id);
    setSearchCenter({ lat: gym.latitud, lng: gym.longitud });
    setMapCenter({ lat: gym.latitud, lng: gym.longitud });

    window.setTimeout(() => {
      markerRefs.current[gym.id]?.openPopup();
    }, 250);
  };

  return (
    <main className="gm gm-gyms">
      <PageHero
        onBack={onBack}
        backLabel="Descubrir"
        eyebrow="Gimnasios"
        title="Gimnasios cerca tuyo"
        subtitle="Mové el mapa a cualquier zona y buscá de nuevo. Tocá un gimnasio para verlo en el mapa."
        actions={
          <button type="button" className="gm-btn" onClick={handleBuscarEnZona} disabled={!mapCenter || loading}>
            <GmIcon name="search" />
            {loadingGyms ? "Buscando..." : "Buscar en esta zona"}
          </button>
        }
      />

      {loadingLocation ? (
        <p className="gm-notice gm-fade" role="status">
          <GmIcon name="pin" />
          Buscando tu ubicación...
        </p>
      ) : null}
      {locationNotice ? (
        <p className="gm-notice gm-fade" role="status">
          <GmIcon name="info" />
          {locationNotice}
        </p>
      ) : null}
      {error ? (
        <p className="gm-notice error" role="alert">
          <GmIcon name="info" />
          {error}
        </p>
      ) : null}

      {userPosition ? (
        <section className="gyms-layout gm-gyms-layout">
          <div className="gyms-map-shell gm-gyms-map gm-reveal" style={stagger(3)}>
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

          <aside className="gm-gyms-list gm-reveal" style={stagger(4)}>
            <div className="gm-gyms-list-head">
              <h2>Resultados</h2>
              <span className="gm-tag accent">
                {loadingGyms ? "Buscando..." : `${gimnasios.length} ${gimnasios.length === 1 ? "gimnasio" : "gimnasios"}`}
              </span>
            </div>
            {sortedGimnasios.length === 0 && !loadingGyms ? (
              <div className="gm-empty">
                <GmIcon name="pin" />
                <strong>No hay gimnasios en esta zona</strong>
                <span>Mové el mapa y tocá "Buscar en esta zona".</span>
              </div>
            ) : null}
            <ul className={loadingGyms ? "is-loading" : ""}>
              {sortedGimnasios.map(({ gym, distance }, index) => (
                <li key={gym.id} className="gm-fade" style={stagger(index)}>
                  <button
                    type="button"
                    className={`gm-gym-row ${selectedGymId === gym.id ? "active" : ""}`}
                    onClick={() => focusGymOnMap(gym)}
                  >
                    <span className="gm-gym-initial" aria-hidden="true">
                      {getGymInitial(gym.nombre)}
                    </span>
                    <span className="gm-gym-copy">
                      <strong>{gym.nombre}</strong>
                      <small>{gym.direccion || "Sin dirección cargada"}</small>
                      {gym.perfil ? (
                        <span className="gm-gym-linked">
                          <GmIcon name="verified" />@{gym.perfil.username}
                        </span>
                      ) : null}
                    </span>
                    {distance != null ? <span className="gm-gym-distance">{formatDistance(distance)}</span> : null}
                  </button>
                </li>
              ))}
            </ul>
          </aside>
        </section>
      ) : null}
    </main>
  );
}

export default Gimnasios;
