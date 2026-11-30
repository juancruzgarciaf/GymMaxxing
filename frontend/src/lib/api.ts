// URL del backend. En local queda en http://localhost:3000; en el deploy se define
// VITE_API_URL en las variables de entorno del proyecto de Vercel del frontend.
export const API_URL = (import.meta.env.VITE_API_URL || "http://localhost:3000").replace(/\/$/, "");
