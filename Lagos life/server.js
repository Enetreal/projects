const http = require("http");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const PORT = Number(process.env.PORT) || 3000;
const ROOT = __dirname;
const DATA_DIR = path.join(ROOT, "data");
const ACCOUNTS_FILE = path.join(DATA_DIR, "accounts.json");
const SAVES_FILE = path.join(DATA_DIR, "saves.json");
const CHAT_FILE = path.join(DATA_DIR, "chat.json");
const sessions = new Map();
const mimeTypes = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".md": "text/plain; charset=utf-8"
};

function ensureDataFiles() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(ACCOUNTS_FILE)) fs.writeFileSync(ACCOUNTS_FILE, "{}\n");
  if (!fs.existsSync(SAVES_FILE)) fs.writeFileSync(SAVES_FILE, "{}\n");
  if (!fs.existsSync(CHAT_FILE)) fs.writeFileSync(CHAT_FILE, "[]\n");
}
function readJson(file) {
  try { return JSON.parse(fs.readFileSync(file, "utf8")); } catch { return {}; }
}
function writeJson(file, value) {
  const temporary = `${file}.tmp`;
  fs.writeFileSync(temporary, `${JSON.stringify(value, null, 2)}\n`);
  fs.renameSync(temporary, file);
}
function sendJson(response, status, value) {
  response.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
  response.end(JSON.stringify(value));
}
function readBody(request) {
  return new Promise((resolve, reject) => {
    let body = "";
    request.on("data", chunk => {
      body += chunk;
      if (body.length > 1024 * 1024) request.destroy(new Error("Request body too large"));
    });
    request.on("end", () => {
      try { resolve(body ? JSON.parse(body) : {}); } catch { reject(new Error("Invalid JSON")); }
    });
    request.on("error", reject);
  });
}
function publicAccount(account) {
  return { name: account.name, email: account.email, ageVerified: account.ageVerified };
}
function getSession(request) {
  const header = request.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  return sessions.get(token) || null;
}
function requireFields(value, fields) {
  return fields.every(field => typeof value[field] === "string" && value[field].trim());
}
async function handleApi(request, response, url) {
  const accounts = readJson(ACCOUNTS_FILE);
  const saves = readJson(SAVES_FILE);
  const chat = readJson(CHAT_FILE);

  if (request.method === "GET" && url.pathname === "/api/health") {
    sendJson(response, 200, { ok: true, service: "lagos-life-api" });
    return true;
  }
  if (request.method === "POST" && url.pathname === "/api/register") {
    try {
      const body = await readBody(request);
      const email = String(body.email || "").trim().toLowerCase();
      if (!requireFields(body, ["name", "passwordHash", "salt"]) || !email || !body.ageVerified) {
        sendJson(response, 400, { error: "Name, email, password and age verification are required." });
        return true;
      }
      if (accounts[email]) { sendJson(response, 409, { error: "An account with that email already exists." }); return true; }
      accounts[email] = { name: body.name.trim(), email, passwordHash: body.passwordHash, salt: body.salt, ageVerified: true, createdAt: Date.now() };
      writeJson(ACCOUNTS_FILE, accounts);
      sendJson(response, 201, { account: publicAccount(accounts[email]) });
    } catch (error) { sendJson(response, 400, { error: error.message }); }
    return true;
  }
  if (request.method === "POST" && url.pathname === "/api/login") {
    try {
      const body = await readBody(request);
      const email = String(body.email || "").trim().toLowerCase();
      const account = accounts[email];
      if (!account || account.passwordHash !== body.passwordHash) { sendJson(response, 401, { error: "Email or password is incorrect." }); return true; }
      const token = crypto.randomBytes(32).toString("hex");
      sessions.set(token, email);
      sendJson(response, 200, { token, account: publicAccount(account) });
    } catch (error) { sendJson(response, 400, { error: error.message }); }
    return true;
  }
  if (url.pathname === "/api/save") {
    const email = getSession(request);
    if (!email) { sendJson(response, 401, { error: "Login required." }); return true; }
    if (request.method === "GET") {
      sendJson(response, 200, { save: saves[email] || null });
      return true;
    }
    if (request.method === "PUT") {
      try {
        const body = await readBody(request);
        if (!body || typeof body !== "object" || !body.state) { sendJson(response, 400, { error: "A game state is required." }); return true; }
        saves[email] = { state: body.state, savedAt: Date.now() };
        writeJson(SAVES_FILE, saves);
        sendJson(response, 200, { savedAt: saves[email].savedAt });
      } catch (error) { sendJson(response, 400, { error: error.message }); }
      return true;
    }
  }
  if (url.pathname === "/api/chat") {
    const email = getSession(request);
    if (!email) { sendJson(response, 401, { error: "Login required." }); return true; }
    const messages = Array.isArray(chat) ? chat : [];
    if (request.method === "GET") {
      sendJson(response, 200, { messages: messages.slice(-100) });
      return true;
    }
    if (request.method === "POST") {
      try {
        const body = await readBody(request);
        const text = typeof body.text === "string" ? body.text.trim().slice(0, 500) : "";
        if (!text) { sendJson(response, 400, { error: "Message cannot be empty." }); return true; }
        const account = accounts[email];
        const message = { id: crypto.randomBytes(8).toString("hex"), name: account ? account.name : "Resident", email, text, createdAt: Date.now() };
        messages.push(message);
        writeJson(CHAT_FILE, messages.slice(-200));
        sendJson(response, 201, { message });
      } catch (error) { sendJson(response, 400, { error: error.message }); }
      return true;
    }
  }
  sendJson(response, 404, { error: "API route not found." });
  return true;
}
function serveStatic(request, response, url) {
  let requested = decodeURIComponent(url.pathname === "/" ? "/index.html" : url.pathname);
  const file = path.resolve(ROOT, `.${requested}`);
  if (!file.startsWith(`${ROOT}${path.sep}`) || file.startsWith(DATA_DIR)) { response.writeHead(403); response.end("Forbidden"); return; }
  fs.stat(file, (error, stats) => {
    if (error || !stats.isFile()) { response.writeHead(404); response.end("Not found"); return; }
    response.writeHead(200, { "Content-Type": mimeTypes[path.extname(file).toLowerCase()] || "application/octet-stream" });
    fs.createReadStream(file).pipe(response);
  });
}

ensureDataFiles();
const server = http.createServer(async (request, response) => {
  const url = new URL(request.url, `http://${request.headers.host || "localhost"}`);
  if (url.pathname.startsWith("/api/")) { await handleApi(request, response, url); return; }
  serveStatic(request, response, url);
});
server.listen(PORT, () => console.log(`Lagos Life running at http://localhost:${PORT}`));
