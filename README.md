# GymMaxxing

Red social de entrenamiento: registrás tus rutinas y entrenamientos, seguís tu progreso y ves lo que entrenan otros atletas, entrenadores y gimnasios.

Proyecto de **Laboratorio I** (Ingeniería Informática, Universidad Austral).

<img width="1560" height="750" alt="GymMaxxing" src="https://github.com/user-attachments/assets/25d0483c-be2c-44e6-9a0a-171702d46fad" />

---

## Funcionalidades

### Cuentas y perfiles
- Registro y login con email y contraseña, o con **Google**.
- Tres tipos de usuario: **usuario**, **entrenador** y **gimnasio**. Los gimnasios no registran entrenamientos; tienen perfil, ubicación y publican rutinas.
- Perfil con foto, datos personales, seguidores/seguidos, calendario de entrenamientos y buscador dentro del historial.

### Rutinas
- Crear, editar y borrar rutinas, organizarlas en **carpetas** y elegir si se muestran en Descubrir.
- **8 rutinas oficiales** (PPL, Upper/Lower, Full Body, por músculo) y un catálogo de ejercicios con video.
- Guardar o copiar rutinas de otros usuarios, darles like y compartirlas por link.
- **Generar una rutina con IA (Gemini)** a partir de un pedido en texto, objetivo y días por semana. El borrador se revisa antes de guardarlo.

### Entrenamiento
- Empezar un entrenamiento desde una rutina o libre, cargar series (normales, calentamiento, drop set, cardio con tiempo) y ver las series de la vez anterior.
- Al terminar: foto, descripción, récords personales y opción de guardarlo también como rutina.
- Cada entrenamiento se publica en el feed, con likes y comentarios.

### Social y descubrimiento
- **Feed** con los entrenamientos de la gente que seguís y sugerencias de a quién seguir.
- **Descubrir**: tendencias, rutinas destacadas, atletas y **gimnasios cercanos en un mapa**.
- **Buscar** usuarios, rutinas y entrenamientos.
- **Notificaciones** en la app y por **mail** (likes, comentarios y nuevos seguidores), configurables desde Ajustes.

### Gimnasios en el mapa
- Mapa con **Leaflet + OpenStreetMap**. Se ordenan por distancia a tu ubicación.
- La cuenta de un gimnasio puede **cambiar su ubicación** desde el perfil marcando el punto en el mapa, y el cambio se ve en el mapa de todos.

### Música (Spotify + Apple Music)
- **Playlist de Spotify**: se pega el link y el backend usa el [oEmbed oficial de Spotify](https://developer.spotify.com/documentation/embeds/reference/oembed) para traer título y portada. Al tocarla se abre en Spotify.
- **Canción**: se elige de las **tendencias de Argentina** (RSS de Apple Music) o con el **buscador** (iTunes Search API). Al tocarla se abre en Apple Music.
- Una **rutina** puede tener una playlist asociada, que se precarga en cada entrenamiento que arranca desde ella.
- No hace falta vincular ninguna cuenta.

### GymMaxxing PRO (Mercado Pago)
Tres planes: **Mensual**, **Anual** (suscripciones de Mercado Pago) y **Para Siempre** (pago único). La activación llega por webhook.

| Función | Común | PRO |
|---|---|---|
| Ejercicios personalizados (con foto) | ✗ | ✓ |
| Estadísticas avanzadas (evolución semanal, distribución muscular) | ✗ | ✓ |
| Progreso por ejercicio | ✗ | ✓ |
| Medidas corporales | ✗ | ✓ |
| Calculadora de calentamiento | ✗ | ✓ |

### GymBroxx
Mascota de la app que aparece con tips y atajos según la hora y lo que estés haciendo.

---

## Tecnologías

| Capa | Stack |
|---|---|
| Frontend | React 19, TypeScript, Vite, React Router, Leaflet / react-leaflet, Google OAuth |
| Backend | Node.js, Express 5, TypeScript, `pg` |
| Base de datos | PostgreSQL (Railway) |
| Archivos | Bucket S3 compatible de Railway (fotos de perfil, entrenamientos y ejercicios) |
| Integraciones | Mercado Pago, Google Gemini, Spotify oEmbed, Apple Music RSS / iTunes Search, Gmail (Nodemailer) |
| Deploy | Vercel (frontend y backend como dos proyectos) |

---

## Arquitectura

```
GymMaxxing/
├── backend/
│   ├── src/
│   │   ├── routes/        # definición de endpoints por recurso
│   │   ├── controllers/   # leen el request y arman la respuesta
│   │   ├── services/      # lógica de negocio y queries a la base
│   │   ├── middleware/    # login, PRO, dueño de la rutina, subida de archivos
│   │   ├── utils/         # tokens, storage (bucket o disco), límites de texto
│   │   ├── db.ts          # pool de PostgreSQL
│   │   └── index.ts       # app de Express (exportada para Vercel)
│   ├── sql/               # esquema base, migraciones y seeds + setup_db.sh
│   ├── scripts/           # seeds de actividad, chequeo de integraciones, subida al bucket
│   └── tests/
└── frontend/
    └── src/
        ├── pages/         # pantallas (Home, Rutinas, Entrenamiento, Descubrir, Perfil, Pro, Ajustes...)
        ├── components/    # componentes reutilizables (posts, mapa, música, PRO, GymBroxx...)
        └── lib/           # cliente de la API y helpers
```

El backend separa **rutas → controladores → servicios**. La autenticación usa un token firmado con `AUTH_TOKEN_SECRET`; las rutas protegidas pasan por `requireAuth` y las funciones PRO además por `requirePro`.

---

## Cómo levantar el proyecto

Requisitos: **Node 20+** y **PostgreSQL 14+** con `psql` en el PATH.

```bash
# 1. Backend
cd backend
cp .env.example .env        # completar como mínimo DB_* y AUTH_TOKEN_SECRET
npm install

# 2. Base de datos: la crea si no existe y aplica todos los SQL en orden
bash sql/setup_db.sh        # --reset para borrarla y crearla de cero

# 3. Levantar el backend (http://localhost:3000)
npm run dev

# 4. Frontend (otra terminal, http://localhost:5173)
cd ../frontend
cp .env.example .env
npm install
npm run dev
```

La base queda con el usuario `admin@gmail.com` / `admin123`, las rutinas oficiales, los ejercicios con video y los gimnasios de Pilar.

`sql/setup_db.sh` es idempotente: se puede volver a correr sobre una base existente para aplicar migraciones nuevas. Si agregan un `.sql`, súmenlo a la lista `FILES` del script (avisa si encuentra uno que no está en la lista).

Para cargar actividad de prueba (seguidores, entrenamientos, likes) están los scripts `backend/scripts/seed-*.js`.

### Variables de entorno

**Backend** (`backend/.env`, ver `.env.example` para el detalle):

| Variable | Para qué |
|---|---|
| `DB_USER`, `DB_HOST`, `DB_NAME`, `DB_PASSWORD`, `DB_PORT` | Conexión a PostgreSQL |
| `AUTH_TOKEN_SECRET` | Firma de los tokens de sesión |
| `GOOGLE_CLIENT_ID` | Login con Google |
| `GEMINI_API_KEY`, `GEMINI_MODEL` | Rutinas generadas con IA |
| `MAIL_ENABLED`, `MAIL_USER`, `MAIL_PASS` | Mails de notificaciones (Gmail con contraseña de aplicación) |
| `MP_ACCESS_TOKEN`, `MP_WEBHOOK_SECRET`, `MP_WEBHOOK_URL`, `MP_TEST_MODE`, `MP_TEST_PAYER_EMAIL` | Mercado Pago |
| `MP_CURRENCY`, `MP_MONTHLY_PRICE`, `MP_YEARLY_PRICE`, `MP_LIFETIME_PRICE` | Moneda y precios de los planes |
| `FRONTEND_URL` | Adónde vuelve Mercado Pago después de pagar |
| `BUCKET_*` | Bucket de fotos. Si quedan vacías, las fotos se guardan en `backend/uploads` |
| `MUSIC_COUNTRY` | País de las tendencias y la búsqueda de canciones (por defecto `ar`) |

**Frontend** (`frontend/.env`): `VITE_API_URL` (por defecto `http://localhost:3000`) y `VITE_GOOGLE_CLIENT_ID`.

Para probar Gemini y los mails antes de deployar: `npm run check:integraciones -- tu_mail@gmail.com` desde `backend/`.

---

## API

Todas las rutas salvo login, registro y el webhook de Mercado Pago piden token.

| Prefijo | Qué maneja |
|---|---|
| `/auth` | `register`, `login`, `google` |
| `/users` | perfiles, foto, seguir/dejar de seguir, seguidores, feed, sugerencias, búsqueda, tendencias, atletas |
| `/rutinas` | CRUD de rutinas y sus ejercicios, carpetas, descubrir, likes, guardar/copiar, playlist |
| `/rutinas/generar` | borrador de rutina con Gemini |
| `/entrenamientos` | iniciar, cargar series, finalizar/abandonar, editar, foto, música, likes, comentarios |
| `/ejercicios` | catálogo y ejercicios personalizados (PRO) |
| `/gimnasios` | gimnasios cercanos y ubicación del propio gimnasio |
| `/notificaciones` | listado, marcar como leídas, preferencias, mail de prueba |
| `/suscripciones` | planes, checkout, cancelar, estado, estadísticas y medidas PRO, webhook de Mercado Pago |
| `/musica` | tendencias, búsqueda de canciones y preview de playlists de Spotify |

---

## Tests

```bash
cd backend
node --test tests/subscription-webhooks.test.js
```

Cubren el procesamiento de los webhooks de Mercado Pago (activación de suscripciones y del pago único).

---

## Deploy (Vercel)

Se deployan dos proyectos de Vercel desde este mismo repo; la base de datos y el bucket de fotos están en Railway.

| Proyecto | Root Directory | Variables de entorno |
|---|---|---|
| Backend | `backend` | Las mismas del `backend/.env`. `FRONTEND_URL` = URL del frontend y `MP_WEBHOOK_URL` = URL del backend + `/suscripciones/webhook/mercadopago`. |
| Frontend | `frontend` | `VITE_API_URL` = URL del backend y `VITE_GOOGLE_CLIENT_ID`. |

- El backend corre como función de Vercel: `src/index.ts` exporta la app y solo escucha un puerto cuando no está en Vercel.
- En Vercel no hay disco: las fotos van al bucket (`BUCKET_*`). Las imágenes de ejercicios del repo se suben una vez con `node scripts/subir-ejercicios-al-bucket.js --apply`.
- Usar siempre los dominios de producción (`*.vercel.app` fijos), no los de preview, para Mercado Pago y Google.
- Las funciones de Vercel aceptan hasta 4.5 MB por request: una foto más pesada falla al subirse.
- Después de cambiar variables en Vercel hay que hacer **Redeploy** para que las tome.
