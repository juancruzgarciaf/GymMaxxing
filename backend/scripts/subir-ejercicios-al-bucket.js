/*
  Sube al bucket de Railway las imágenes de ejercicios que están en el repo
  (backend/uploads/exercises).

  En local el backend las sirve desde esa carpeta, pero en el deploy (Vercel) no hay
  carpeta: lo que no está en disco se busca en el bucket. Hay que correrlo UNA vez antes
  del deploy (y de nuevo si se agregan imágenes de ejercicios al repo).

  Uso (desde la carpeta backend, con las variables BUCKET_* completas en el .env):
    node scripts/subir-ejercicios-al-bucket.js            -> simulación: muestra qué subiría
    node scripts/subir-ejercicios-al-bucket.js --apply    -> sube las que faltan

  Las que ya están en el bucket se saltean, así que se puede correr más de una vez.
*/
require("dotenv/config");
const fs = require("fs");
const path = require("path");
const { S3Client, HeadObjectCommand, PutObjectCommand } = require("@aws-sdk/client-s3");

const apply = process.argv.includes("--apply");
const folder = path.resolve(__dirname, "../uploads/exercises");

const required = ["BUCKET_NAME", "BUCKET_ENDPOINT", "BUCKET_ACCESS_KEY_ID", "BUCKET_SECRET_ACCESS_KEY"];
const missing = required.filter((key) => !process.env[key]?.trim());
if (missing.length) {
  console.error(`Faltan en el .env: ${missing.join(", ")}`);
  process.exit(1);
}

const bucket = process.env.BUCKET_NAME.trim();
const client = new S3Client({
  endpoint: process.env.BUCKET_ENDPOINT.trim(),
  region: process.env.BUCKET_REGION?.trim() || "auto",
  credentials: {
    accessKeyId: process.env.BUCKET_ACCESS_KEY_ID.trim(),
    secretAccessKey: process.env.BUCKET_SECRET_ACCESS_KEY.trim(),
  },
  forcePathStyle: process.env.BUCKET_URL_STYLE?.trim() === "path",
});

const contentTypes = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".mp4": "video/mp4",
  ".webm": "video/webm",
};

const existsInBucket = async (key) => {
  try {
    await client.send(new HeadObjectCommand({ Bucket: bucket, Key: key }));
    return true;
  } catch (error) {
    if (error?.$metadata?.httpStatusCode === 404 || error?.name === "NotFound") return false;
    throw error;
  }
};

(async () => {
  const files = fs
    .readdirSync(folder)
    .filter((name) => /^[A-Za-z0-9._-]+$/.test(name) && contentTypes[path.extname(name).toLowerCase()]);

  let uploaded = 0;
  let skipped = 0;
  for (const name of files) {
    const key = `exercises/${name}`;
    if (await existsInBucket(key)) {
      skipped += 1;
      continue;
    }
    if (!apply) {
      console.log(`subiría ${key}`);
      uploaded += 1;
      continue;
    }
    await client.send(
      new PutObjectCommand({
        Bucket: bucket,
        Key: key,
        Body: fs.readFileSync(path.join(folder, name)),
        ContentType: contentTypes[path.extname(name).toLowerCase()],
      }),
    );
    console.log(`subida ${key}`);
    uploaded += 1;
  }

  console.log(
    `${apply ? "Subidas" : "Por subir"}: ${uploaded} · ya estaban en el bucket: ${skipped} · total: ${files.length}`,
  );
  if (!apply && uploaded) console.log("Para subirlas de verdad: node scripts/subir-ejercicios-al-bucket.js --apply");
})().catch((error) => {
  console.error("ERROR:", error.message);
  process.exit(1);
});
