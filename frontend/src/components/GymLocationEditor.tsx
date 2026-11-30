import { useEffect, useState } from "react";
import { CircleMarker, MapContainer, TileLayer, useMapEvents } from "react-leaflet";
import "leaflet/dist/leaflet.css";
import { API_URL } from "../lib/api";

type Location = { latitud: number; longitud: number };

function PickLocation({ onPick }: { onPick: (location: Location) => void }) {
  useMapEvents({ click: (event) => onPick({ latitud: event.latlng.lat, longitud: event.latlng.lng }) });
  return null;
}

export default function GymLocationEditor({ token }: { token: string }) {
  const [location, setLocation] = useState<Location | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState(false);

  useEffect(() => {
    let active = true;
    fetch(`${API_URL}/gimnasios/mi-ubicacion`, { headers: { Authorization: `Bearer ${token}` } })
      .then(async (response) => {
        if (!response.ok) throw new Error("No se pudo cargar la ubicación");
        return response.json() as Promise<Location | null>;
      })
      .then((value) => { if (active) setLocation(value); })
      .catch(() => { if (active) { setError(true); setMessage("No se pudo cargar la ubicación. Volvé a abrir el editor."); } })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [token]);

  const save = async () => {
    if (!location) return;
    setSaving(true);
    setMessage("");
    try {
      const response = await fetch(`${API_URL}/gimnasios/mi-ubicacion`, {
        method: "PUT",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify(location),
      });
      if (!response.ok) throw new Error("No se pudo guardar la ubicación");
      setError(false);
      setMessage("Ubicación guardada. Ya aparece en el mapa de gimnasios.");
    } catch {
      setError(true);
      setMessage("No se pudo guardar la ubicación. Intentá nuevamente.");
    } finally { setSaving(false); }
  };

  if (loading) return <p>Buscando ubicación...</p>;
  if (error && !location) return <p role="alert">{message}</p>;
  const center: [number, number] = location ? [location.latitud, location.longitud] : [-34.4587, -58.9142];
  return (
    <div>
      <p>Elegí la ubicación de tu gimnasio haciendo clic en el mapa.</p>
      <MapContainer center={center} zoom={14} style={{ height: 300, width: "100%" }} scrollWheelZoom>
        <TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
        <PickLocation onPick={(value) => { setLocation(value); setMessage(""); setError(false); }} />
        {location && <CircleMarker center={[location.latitud, location.longitud]} radius={9} />}
      </MapContainer>
      <button type="button" className="btn secondary" onClick={() => void save()} disabled={!location || saving}>
        {saving ? "Guardando..." : "Guardar ubicación"}
      </button>
      {message && <p role="status" className={error ? "status error" : "status"}>{message}</p>}
    </div>
  );
}
