import { useRef, useState } from "react";
import { isVideoMediaUrl, resolveMediaUrl } from "../lib/media";
import { API_URL } from "../lib/api";

type ExerciseMediaProps = {
  exerciseId: number;
  name: string;
  imageUrl?: string | null;
  canUpload?: boolean;
};

const API = API_URL;
const AUTH_STORAGE_KEY = "gymmaxxing_auth_v1";

const getStoredToken = () => {
  try {
    const raw = localStorage.getItem(AUTH_STORAGE_KEY);
    if (!raw) return null;
    return (JSON.parse(raw) as { token?: string }).token ?? null;
  } catch {
    return null;
  }
};

function ExerciseMedia({ exerciseId, name, imageUrl, canUpload = false }: ExerciseMediaProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [currentImage, setCurrentImage] = useState(imageUrl ?? null);
  const [uploading, setUploading] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState("");
  const resolvedImage = resolveMediaUrl(currentImage);
  const isVideo = isVideoMediaUrl(resolvedImage);

  const uploadImage = async (file: File) => {
    const token = getStoredToken();
    if (!token) {
      setError("Volvé a iniciar sesión");
      return;
    }

    try {
      setUploading(true);
      setError("");
      const formData = new FormData();
      formData.append("image", file);
      const response = await fetch(`${API}/ejercicios/${exerciseId}/image`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        body: formData,
      });
      const data = (await response.json()) as { imagen_url?: string; error?: string };
      if (!response.ok) throw new Error(data.error || "No se pudo subir la imagen");
      setCurrentImage(data.imagen_url ?? null);
    } catch (uploadError) {
      setError(uploadError instanceof Error ? uploadError.message : "No se pudo subir la imagen");
    } finally {
      setUploading(false);
    }
  };

  const deleteImage = async () => {
    const token = getStoredToken();
    if (!token) {
      setError("Volvé a iniciar sesión");
      return;
    }

    try {
      setUploading(true);
      setError("");
      const response = await fetch(`${API}/ejercicios/${exerciseId}/image`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(data.error || "No se pudo eliminar la imagen");
      setCurrentImage(null);
      setConfirmDelete(false);
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : "No se pudo eliminar la imagen");
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="exercise-media">
      {resolvedImage ? (
        isVideo ? (
          <video
            src={resolvedImage}
            className="exercise-media-image"
            aria-label={name}
            autoPlay
            loop
            muted
            playsInline
          />
        ) : (
          <img src={resolvedImage} alt={name} className="exercise-media-image" />
        )
      ) : (
        <div className="exercise-media-placeholder" aria-hidden="true">
          {name.slice(0, 1).toUpperCase()}
        </div>
      )}
      {canUpload ? (
        <>
          <button
            type="button"
            className="exercise-media-upload"
            onClick={() => inputRef.current?.click()}
            disabled={uploading}
          >
            {uploading ? "Subiendo..." : resolvedImage ? "Cambiar foto" : "Agregar foto"}
          </button>
          {resolvedImage && !confirmDelete ? (
            <button
              type="button"
              className="exercise-media-delete"
              onClick={() => setConfirmDelete(true)}
              disabled={uploading}
            >
              Eliminar foto
            </button>
          ) : null}
          {resolvedImage && confirmDelete ? (
            <div className="exercise-media-confirm">
              <button type="button" onClick={() => void deleteImage()} disabled={uploading}>
                Confirmar
              </button>
              <button type="button" onClick={() => setConfirmDelete(false)} disabled={uploading}>
                Cancelar
              </button>
            </div>
          ) : null}
          <input
            ref={inputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif,video/mp4"
            hidden
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) void uploadImage(file);
              event.currentTarget.value = "";
            }}
          />
        </>
      ) : null}
      {error ? <small className="exercise-media-error">{error}</small> : null}
    </div>
  );
}

export default ExerciseMedia;
