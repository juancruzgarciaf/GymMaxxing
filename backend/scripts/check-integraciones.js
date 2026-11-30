/*
 * Prueba la clave de Gemini y la configuracion de mail con las variables del .env.
 *
 *   node scripts/check-integraciones.js                 -> prueba Gemini y la conexion SMTP
 *   node scripts/check-integraciones.js vos@gmail.com   -> ademas manda un mail de prueba
 *
 * Usa las mismas reglas que el backend, asi que si aca da OK, en Vercel tambien
 * (siempre que las variables esten cargadas igual alla).
 */
require("dotenv").config();
const { GoogleGenAI } = require("@google/genai");
const nodemailer = require("nodemailer");

const read = (...keys) => {
  for (const key of keys) {
    const value = process.env[key] && process.env[key].trim();
    if (value && !value.toLowerCase().startsWith("tu_")) return value;
  }
  return null;
};

const ok = (msg) => console.log(`  OK    ${msg}`);
const fail = (msg) => console.log(`  FALLA ${msg}`);

async function checkGemini() {
  console.log("\nGemini");
  const apiKey = read("GEMINI_API_KEY");
  const model = read("GEMINI_MODEL") || "gemini-2.5-flash";
  if (!apiKey) {
    fail("GEMINI_API_KEY no esta cargada (o tiene el valor de ejemplo).");
    return false;
  }
  try {
    const ai = new GoogleGenAI({ apiKey });
    const res = await ai.models.generateContent({
      model,
      contents: "Responde solo con la palabra OK.",
    });
    ok(`clave valida, modelo ${model} respondio: ${String(res.text || "").trim().slice(0, 40)}`);
    return true;
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    if (msg.includes("API_KEY_INVALID") || msg.includes("API key not valid")) {
      fail("la clave no es valida. Genera una nueva en https://aistudio.google.com/apikey");
    } else if (msg.includes("429") || msg.includes("RESOURCE_EXHAUSTED")) {
      fail("la clave anda pero se agoto la cuota gratuita. Proba en un rato o con otra clave.");
    } else {
      fail(msg.slice(0, 300));
    }
    return false;
  }
}

async function checkMail(destinatario) {
  console.log("\nMail");
  const enabled = ["1", "true", "yes"].includes((process.env.MAIL_ENABLED || "").trim().toLowerCase());
  const user = read("MAIL_USER", "SMTP_USER", "GMAIL_USER");
  const pass = read("MAIL_PASS", "SMTP_PASS", "GMAIL_APP_PASSWORD");
  const isGmail = Boolean(user && /@(gmail|googlemail)\.com$/i.test(user));
  const host = read("MAIL_HOST", "SMTP_HOST") || (isGmail ? "smtp.gmail.com" : null);
  const port = Number(read("MAIL_PORT", "SMTP_PORT") || (isGmail ? 587 : NaN));
  const secure = ["1", "true", "yes"].includes((read("MAIL_SECURE", "SMTP_SECURE") || "").toLowerCase());
  const fromEnv = read("MAIL_FROM");
  const from = fromEnv && !/\.local>?$/i.test(fromEnv) ? fromEnv : user ? `GymMaxxing <${user}>` : null;

  if (!enabled) fail("MAIL_ENABLED no esta en true: el backend no va a mandar mails.");
  if (!user || !pass || !host || !Number.isInteger(port)) {
    fail("faltan MAIL_USER y/o MAIL_PASS (la contrasena de aplicacion de Google).");
    return false;
  }

  const transporter = nodemailer.createTransport({ host, port, secure, auth: { user, pass } });
  try {
    await transporter.verify();
    ok(`login SMTP correcto en ${host}:${port} como ${user}`);
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    if (msg.includes("535") || msg.toLowerCase().includes("username and password not accepted")) {
      fail("Google rechazo el usuario/contrasena. Tiene que ser una contrasena de aplicacion (16 letras), no la contrasena normal.");
    } else {
      fail(msg.slice(0, 300));
    }
    return false;
  }

  if (destinatario) {
    try {
      const info = await transporter.sendMail({
        from,
        to: destinatario,
        subject: "GymMaxxing | Prueba de mail",
        text: "Si te llego esto, los mails de GymMaxxing funcionan.",
        html: "<h2>GymMaxxing</h2><p>Si te llego esto, los mails de GymMaxxing funcionan.</p>",
      });
      ok(`mail de prueba enviado a ${destinatario} (id ${info.messageId})`);
    } catch (error) {
      fail(`no se pudo enviar: ${error instanceof Error ? error.message : error}`);
      return false;
    }
  }
  return enabled;
}

(async () => {
  const geminiOk = await checkGemini();
  const mailOk = await checkMail(process.argv[2]);
  console.log(`\nResultado: Gemini ${geminiOk ? "OK" : "FALLA"} | Mail ${mailOk ? "OK" : "FALLA"}\n`);
  process.exit(geminiOk && mailOk ? 0 : 1);
})();
