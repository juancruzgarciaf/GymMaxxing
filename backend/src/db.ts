import "dotenv/config";
import { Pool } from "pg";
import { attachDatabasePool } from "@vercel/functions";

// Las fechas se guardan en columnas TIMESTAMP (sin zona horaria) con NOW().
// Si Node y Postgres usan zonas distintas (por ejemplo, la base de Railway corre en UTC
// y la compu en Argentina), node-postgres lee esas fechas corridas 3 horas y, por ejemplo,
// el inicio de un entrenamiento queda "en el futuro" y el cronómetro se queda en 00:00.
// Por eso fijamos la misma zona horaria en Node y en cada conexión a la base.
export const APP_TIMEZONE = process.env.APP_TIMEZONE?.trim() || "America/Argentina/Buenos_Aires";
process.env.TZ = APP_TIMEZONE;

const getEnv = (key: string) => {
  const value = process.env[key];

  if (!value) {
    throw new Error(`Falta configurar ${key} en backend/.env`);
  }

  return value;
};

const dbPort = Number(getEnv("DB_PORT"));

if (Number.isNaN(dbPort)) {
  throw new Error("DB_PORT debe ser un numero valido en backend/.env");
}

const isVercel = Boolean(process.env.VERCEL);

export const pool = new Pool({
  user: getEnv("DB_USER"),
  host: getEnv("DB_HOST"),
  database: getEnv("DB_NAME"),
  password: getEnv("DB_PASSWORD"),
  port: dbPort,
  options: `-c timezone=${APP_TIMEZONE}`,
  // Por defecto pg cierra las conexiones que quedan 10 s sin uso. Con la base en Railway
  // abrir una conexion nueva (TCP + TLS + login) cuesta bastante, y eso hacia que la
  // primera carga despues de un rato quieto fuera lenta. En local las mantenemos vivas mas tiempo.
  // En Vercel hay muchas instancias a la vez y cada una tiene su pool: si cada una guarda
  // conexiones abiertas, Postgres se queda sin lugar ("too many clients already"). Ahi usamos
  // pocas conexiones por instancia y las cerramos rapido.
  max: isVercel ? 3 : 10,
  idleTimeoutMillis: isVercel ? 5 * 1000 : 5 * 60 * 1000,
  keepAlive: true,
});

// En Vercel, cierra las conexiones inactivas antes de que la funcion se suspenda.
if (isVercel) {
  attachDatabasePool(pool);
}

// Si Railway corta una conexion inactiva, que no se caiga el proceso: el pool la descarta
// y abre otra en la proxima consulta.
pool.on("error", (error) => {
  console.error("Conexion inactiva a la base cerrada:", error.message);
});
