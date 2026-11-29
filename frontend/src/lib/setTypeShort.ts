// En celular la columna "Set" muestra solo el numero de serie (o una letra para los otros tipos),
// como en Hevy. El select queda invisible encima, asi que al tocarlo se abre el selector del telefono.
const SET_TYPE_SHORT_LABELS: Record<string, string> = {
  warmup: "W",
  dropset: "D",
  failure: "F",
};

export const setTypeShortLabel = (tipo: string, numeroSerie: number) =>
  tipo === "serie" ? String(numeroSerie) : SET_TYPE_SHORT_LABELS[tipo] ?? "-";
