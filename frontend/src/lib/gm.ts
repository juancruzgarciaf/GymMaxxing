import type { CSSProperties } from "react";

// Índice para escalonar animaciones de entrada (.gm-reveal usa --i como multiplicador de demora).
export const stagger = (index: number, extra?: CSSProperties): CSSProperties =>
  ({ ["--i" as string]: index, ...extra }) as CSSProperties;

const numberFormat = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 0 });

export const formatCount = (value: number | null | undefined) => numberFormat.format(value ?? 0);

// 12.400 -> "12,4 k" para métricas grandes en espacios chicos.
export const formatCompact = (value: number | null | undefined) =>
  new Intl.NumberFormat("es-AR", { notation: "compact", maximumFractionDigits: 1 }).format(value ?? 0);

export const formatMoney = (amount: number, currency: string) => {
  try {
    return new Intl.NumberFormat("es-AR", {
      style: "currency",
      currency,
      maximumFractionDigits: amount % 1 === 0 ? 0 : 2,
    }).format(amount);
  } catch {
    return `${currency} ${amount.toFixed(2)}`;
  }
};

export const initialOf = (value: string) => value.trim().charAt(0).toUpperCase() || "?";
