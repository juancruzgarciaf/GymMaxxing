import type {
  EntrenamientoResumen,
  RoutineExerciseDetailed,
  RoutineSummary,
  SerieSesionDetalle,
  TrainingSeed,
  TrainingSetType,
} from "../types";
import { limitDescription, limitTitle } from "./textLimits";
import { API_URL } from "./api";

const API = API_URL;
const AUTH_STORAGE_KEY = "gymmaxxing_auth_v1";

// Crear rutinas y agregarles ejercicios exige estar logueado (el backend toma el creador del token).
const authJsonHeaders = (): Record<string, string> => {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  try {
    const raw = localStorage.getItem(AUTH_STORAGE_KEY);
    const token = raw ? (JSON.parse(raw) as { token?: string }).token : null;
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
  } catch {
    // Sin token el backend responde 401 y se muestra el error.
  }
  return headers;
};
const RUTINA_PREFS_KEY = "gymmaxxing_rutina_series_v1";
export const ROUTINE_LIBRARY_UPDATED_EVENT = "gymmaxxing:routine-library-updated";

export type RoutineLibraryUpdatedDetail = {
  userId: number;
  routineId: number;
};

type PersistedRutinaEjercicio = {
  id_ejercicio: number;
  nota?: string;
  descansoSegundos: number;
  series: Array<{
    kg: string;
    reps: string;
    tipo: TrainingSetType;
  }>;
};

type RoutineMetricSummary = {
  save_count: number;
  copy_count: number;
};

type RoutineLikeSummary = {
  likes_count: number;
  viewer_liked: boolean;
};

const parseError = async (res: Response, fallback: string) => {
  try {
    const data = (await res.json()) as { error?: string };
    return data.error || fallback;
  } catch {
    return fallback;
  }
};

const isTrainingSetType = (value: string | null | undefined): value is TrainingSetType =>
  value === "warmup" || value === "serie" || value === "dropset" || value === "failure";

const readRutinaPrefs = () => {
  try {
    const raw = localStorage.getItem(RUTINA_PREFS_KEY);
    if (!raw) {
      return {} as Record<string, PersistedRutinaEjercicio[]>;
    }
    return JSON.parse(raw) as Record<string, PersistedRutinaEjercicio[]>;
  } catch {
    return {} as Record<string, PersistedRutinaEjercicio[]>;
  }
};

const writeRutinaPrefs = (next: Record<string, PersistedRutinaEjercicio[]>) => {
  localStorage.setItem(RUTINA_PREFS_KEY, JSON.stringify(next));
};

const savePersistedRutinaEjercicios = (
  idRutina: number,
  ejercicios: PersistedRutinaEjercicio[],
) => {
  const all = readRutinaPrefs();
  all[String(idRutina)] = ejercicios;
  writeRutinaPrefs(all);
};

// Series (kg, reps, tipo) que el creador de una rutina guardó en este navegador.
export const readPersistedRoutineExercises = (routineId: number): PersistedRutinaEjercicio[] => {
  const persisted = readRutinaPrefs()[String(routineId)];
  return Array.isArray(persisted) ? persisted : [];
};

// Empareja cada ejercicio de una rutina (ordenados por "orden") con lo guardado en este navegador.
// Si un ejercicio aparece dos veces, cada aparición toma su propio registro, en orden.
export const matchPersistedByOrder = <
  T extends { id_ejercicio: number },
  P extends { id_ejercicio: number },
>(
  items: T[],
  persisted: P[],
): Array<P | undefined> => {
  const usados = new Set<number>();
  return items.map((item) => {
    const index = persisted.findIndex(
      (candidato, candidatoIndex) =>
        !usados.has(candidatoIndex) && candidato?.id_ejercicio === item.id_ejercicio,
    );
    if (index < 0) {
      return undefined;
    }
    usados.add(index);
    return persisted[index];
  });
};

const notifyRoutineLibraryUpdated = (detail: RoutineLibraryUpdatedDetail) => {
  window.dispatchEvent(
    new CustomEvent<RoutineLibraryUpdatedDetail>(ROUTINE_LIBRARY_UPDATED_EVENT, {
      detail,
    }),
  );
};

export const createRoutineShareUrl = (routineId: number) => {
  const url = new URL(window.location.href);
  url.search = "";
  url.hash = "";
  url.searchParams.set("sharedRoutineId", String(routineId));
  return url.toString();
};

export const getSourceRoutineIdFromSeed = (seed: TrainingSeed) =>
  seed.sourceRoutineId ?? (seed.origin === "rutina" ? seed.sourceId : null);

export const recordRoutineSave = async (routineId: number, userId: number) => {
  const res = await fetch(`${API}/rutinas/${routineId}/metricas/guardar`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ usuario_id: userId }),
  });

  if (!res.ok) {
    throw new Error(await parseError(res, "No se pudo registrar el guardado de la rutina"));
  }

  return (await res.json()) as RoutineMetricSummary;
};

export const recordRoutineCopy = async (routineId: number, userId: number) => {
  const res = await fetch(`${API}/rutinas/${routineId}/metricas/copiar`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ usuario_id: userId }),
  });

  if (!res.ok) {
    throw new Error(await parseError(res, "No se pudo registrar la copia de la rutina"));
  }

  return (await res.json()) as RoutineMetricSummary;
};

export const toggleRoutineLike = async (routineId: number, userId: number, liked: boolean) => {
  const res = await fetch(`${API}/rutinas/${routineId}/like`, {
    method: liked ? "DELETE" : "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ usuario_id: userId }),
  });

  if (!res.ok) {
    throw new Error(await parseError(res, "No se pudo actualizar el like de la rutina"));
  }

  return (await res.json()) as RoutineLikeSummary;
};

export const fetchRoutineSummary = async (routineId: number, viewerId?: number) => {
  const params = new URLSearchParams();
  if (viewerId != null) {
    params.set("viewer_id", String(viewerId));
  }
  const query = params.toString();
  const res = await fetch(`${API}/rutinas/${routineId}${query ? `?${query}` : ""}`);
  if (!res.ok) {
    throw new Error(await parseError(res, "No se pudo cargar la rutina"));
  }
  return (await res.json()) as RoutineSummary;
};

export const fetchRoutineExercises = async (routineId: number) => {
  const res = await fetch(`${API}/rutinas/${routineId}/ejercicios`);
  if (!res.ok) {
    throw new Error(await parseError(res, "No se pudieron cargar los ejercicios de la rutina"));
  }
  return (await res.json()) as RoutineExerciseDetailed[];
};

export const buildTrainingSeedFromRoutine = (
  routine: RoutineSummary,
  exercises: RoutineExerciseDetailed[],
): TrainingSeed => ({
  origin: "rutina",
  sourceId: routine.id_rutina,
  sourceRoutineId: routine.id_rutina,
  title: routine.nombre,
  description: routine.descripcion,
  durationMinutes: routine.duracion_estimada,
  exercises: exercises
    .slice()
    .sort((a, b) => a.orden - b.orden)
    .map((exercise) => ({
      id_ejercicio: exercise.id_ejercicio,
      nombre: exercise.nombre,
      grupo_muscular: exercise.grupo_muscular,
      tipo_disciplina: exercise.tipo_disciplina,
      imagen_url: exercise.imagen_url ?? null,
      descansoSegundos: Math.max(0, exercise.descanso ?? 0),
      series: Array.from({ length: Math.max(1, exercise.series) }, () => ({
        kg: "",
        reps: String(exercise.repeticiones || ""),
        tipo: "serie" as const,
      })),
    })),
});

export const fetchRoutineSeed = async (routineId: number) => {
  const [routine, exercises] = await Promise.all([
    fetchRoutineSummary(routineId),
    fetchRoutineExercises(routineId),
  ]);

  return {
    routine,
    exercises,
    seed: buildTrainingSeedFromRoutine(routine, exercises),
  };
};

export const fetchSessionSeed = async (training: EntrenamientoResumen): Promise<TrainingSeed> => {
  const res = await fetch(`${API}/entrenamientos/sesion/${training.id_sesion}/series`);
  if (!res.ok) {
    throw new Error(await parseError(res, "No se pudo cargar el detalle del entrenamiento"));
  }

  const series = (await res.json()) as SerieSesionDetalle[];
  const grouped = new Map<
    number,
    {
      id_ejercicio: number;
      nombre: string;
      grupo_muscular: string;
      tipo_disciplina: string;
      imagen_url: string | null;
      nota: string | null;
      orden_ejercicio: number;
      descansoSegundos: number;
      series: SerieSesionDetalle[];
    }
  >();

  series.forEach((serie) => {
    const existing = grouped.get(serie.ejercicio_id);
    if (existing) {
      existing.series.push(serie);
      if (!existing.nota && serie.nota_ejercicio) {
        existing.nota = serie.nota_ejercicio;
      }
      return;
    }

    grouped.set(serie.ejercicio_id, {
      id_ejercicio: serie.ejercicio_id,
      nombre: serie.nombre,
      grupo_muscular: serie.grupo_muscular || "Sin grupo",
      tipo_disciplina: serie.tipo_disciplina || "Sin disciplina",
      imagen_url: serie.imagen_url ?? null,
      nota: serie.nota_ejercicio ?? null,
      orden_ejercicio: serie.orden_ejercicio ?? 9999,
      descansoSegundos: Math.max(0, serie.descanso ?? 0),
      series: [serie],
    });
  });

  const durationMinutes =
    training.duracion_segundos == null
      ? null
      : Math.max(1, Math.round(training.duracion_segundos / 60));

  return {
    origin: "sesion",
    sourceId: training.id_sesion,
    sourceRoutineId: training.rutina_id,
    title: training.titulo,
    description: training.descripcion,
    durationMinutes,
    exercises: Array.from(grouped.values())
      .sort((a, b) => {
        if (a.orden_ejercicio !== b.orden_ejercicio) {
          return a.orden_ejercicio - b.orden_ejercicio;
        }
        return a.nombre.localeCompare(b.nombre);
      })
      .map((exercise) => ({
        id_ejercicio: exercise.id_ejercicio,
        nombre: exercise.nombre,
        grupo_muscular: exercise.grupo_muscular,
        tipo_disciplina: exercise.tipo_disciplina,
        imagen_url: exercise.imagen_url,
        nota: exercise.nota ?? undefined,
        descansoSegundos: exercise.descansoSegundos,
        series: exercise.series
          .slice()
          .sort((a, b) => a.orden - b.orden)
          .map((serie) => ({
            kg: serie.peso == null ? "" : String(serie.peso),
            reps: String(serie.repeticiones),
            km: serie.distancia_km == null ? "" : String(serie.distancia_km),
            tiempoSegundos: serie.tiempo_segundos ?? 0,
            tipo: isTrainingSetType(serie.tipo_serie) ? serie.tipo_serie : "serie",
          })),
      })),
  };
};

export const saveTrainingSeedAsRoutine = async (
  seed: TrainingSeed,
  userId: number,
  options?: {
    name?: string;
    description?: string | null;
    folderId?: number | null;
  },
) => {
  const name = limitTitle(options?.name?.trim() || seed.title || `Rutina ${seed.sourceId}`);
  const descripcion =
    options?.description !== undefined
      ? options.description == null
        ? null
        : limitDescription(options.description)
      : seed.description == null
        ? null
        : limitDescription(seed.description);
  const folderId = options?.folderId ?? null;

  const createRes = await fetch(`${API}/rutinas`, {
    method: "POST",
    headers: authJsonHeaders(),
    body: JSON.stringify({
      nombre: name,
      descripcion,
      duracion_estimada: seed.durationMinutes,
      creador_id: userId,
      id_carpeta: folderId,
    }),
  });

  if (!createRes.ok) {
    throw new Error(await parseError(createRes, "No se pudo crear la rutina"));
  }

  const routine = (await createRes.json()) as RoutineSummary;

  for (let index = 0; index < seed.exercises.length; index += 1) {
    const exercise = seed.exercises[index];
    const reps = Number(exercise.series.find((serie) => serie.reps.trim())?.reps ?? "10");

    const addRes = await fetch(`${API}/rutinas/ejercicios`, {
      method: "POST",
      headers: authJsonHeaders(),
      body: JSON.stringify({
        id_rutina: routine.id_rutina,
        id_ejercicio: exercise.id_ejercicio,
        series: Math.max(1, exercise.series.length),
        repeticiones: Number.isNaN(reps) ? 10 : Math.max(1, reps),
        descanso: Math.max(0, exercise.descansoSegundos),
        orden: index + 1,
      }),
    });

    if (!addRes.ok) {
      throw new Error(await parseError(addRes, "No se pudo agregar ejercicio a la rutina"));
    }
  }

  savePersistedRutinaEjercicios(
    routine.id_rutina,
    seed.exercises.map((exercise) => ({
      id_ejercicio: exercise.id_ejercicio,
      descansoSegundos: Math.max(0, exercise.descansoSegundos),
      series: exercise.series.map((serie) => ({
        kg: serie.kg,
        reps: serie.reps,
        km: serie.km,
        tiempoSegundos: serie.tiempoSegundos,
        tipo: serie.tipo,
      })),
    })),
  );

  notifyRoutineLibraryUpdated({
    userId,
    routineId: routine.id_rutina,
  });

  const sourceRoutineId = getSourceRoutineIdFromSeed(seed);
  if (sourceRoutineId != null) {
    try {
      await recordRoutineSave(sourceRoutineId, userId);
    } catch (error) {
      console.error("No se pudo registrar el guardado de rutina", error);
    }
  }

  return routine;
};
