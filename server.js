const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");

const ROOT = __dirname;
const PORT = Number(process.env.PORT) || 3000;
const DATA_DIR = process.env.DATA_DIR || path.join(ROOT, ".data");
const STATE_FILE = path.join(DATA_DIR, "state.json");
const ADMIN_TOKEN = process.env.CANTCHA_ADMIN_TOKEN || "";
const MAX_VIDEO_BYTES = 80 * 1024 * 1024;
const TYPES = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mp4": "video/mp4",
};

fs.mkdirSync(DATA_DIR, { recursive: true });

function normalize(value) {
  return String(value || "").trim().toLocaleLowerCase("en-US").replace(/[^a-z]/g, "");
}

function freshState() {
  const initialAnswer = normalize(process.env.INITIAL_ANSWER);
  return {
    challenge: initialAnswer ? {
      id: "original",
      answer: initialAnswer,
      video: path.join(ROOT, "clip.mp4"),
      createdAt: new Date().toISOString(),
      note: "Original challenge",
    } : null,
    queue: [],
    players: [],
    winner: null,
    previousWinner: null,
  };
}

function loadState() {
  try {
    const parsed = JSON.parse(fs.readFileSync(STATE_FILE, "utf8"));
    if (parsed?.challenge?.id && parsed?.challenge?.answer && parsed?.challenge?.video) {
      parsed.queue = Array.isArray(parsed.queue) ? parsed.queue : [];
      parsed.players = Array.isArray(parsed.players) ? parsed.players : [];
      parsed.previousWinner ||= null;
      return parsed;
    }
  } catch {}
  return freshState();
}

let state = loadState();
let saving = Promise.resolve();

function saveState() {
  const snapshot = JSON.stringify(state, null, 2);
  const temp = `${STATE_FILE}.${process.pid}.tmp`;
  saving = saving.then(async () => {
    await fs.promises.writeFile(temp, snapshot, { mode: 0o600 });
    await fs.promises.rename(temp, STATE_FILE);
  }).catch((error) => console.error("Could not save state:", error));
  return saving;
}

function sendJson(res, status, body, extra = {}) {
  const data = JSON.stringify(body);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(data),
    "Cache-Control": "no-store",
    ...extra,
  });
  res.end(data);
}

function readJson(req, limit = 16 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > limit) {
        reject(Object.assign(new Error("Request too large"), { status: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      try { resolve(JSON.parse(Buffer.concat(chunks).toString("utf8"))); }
      catch { reject(Object.assign(new Error("Invalid JSON"), { status: 400 })); }
    });
    req.on("error", reject);
  });
}

function validPlayerId(value) {
  return typeof value === "string" && /^[a-zA-Z0-9_-]{12,80}$/.test(value);
}

function registerPlayer(playerId) {
  if (!validPlayerId(playerId) || !state.challenge) return null;
  let player = state.players.find((item) => item.id === playerId);
  if (!player && state.players.length < 2) {
    player = { id: playerId, slot: state.players.length + 1, joinedAt: new Date().toISOString() };
    state.players.push(player);
    saveState();
  }
  return player || null;
}

function publicState(playerId) {
  if (!state.challenge) return { challenge: null };
  const player = registerPlayer(playerId);
  return {
    challenge: {
      id: state.challenge.id,
      createdAt: state.challenge.createdAt,
      videoUrl: `/api/video/${encodeURIComponent(state.challenge.id)}`,
    },
    player: player ? { slot: player.slot, label: `Player ${player.slot}` } : { slot: null, label: "Spectator" },
    playersConnected: state.players.length,
    status: state.winner ? "won" : "open",
    winner: state.winner ? {
      slot: state.winner.slot,
      label: `Player ${state.winner.slot}`,
      wonAt: state.winner.wonAt,
    } : null,
    previousWinner: state.previousWinner ? {
      slot: state.previousWinner.slot,
      label: `Player ${state.previousWinner.slot}`,
      wonAt: state.previousWinner.wonAt,
    } : null,
  };
}

function sendFile(req, res, filePath, cacheControl = "no-cache") {
  fs.stat(filePath, (error, stats) => {
    if (error || !stats.isFile()) return sendJson(res, 404, { error: "Not found" });
    const headers = {
      "Content-Type": TYPES[path.extname(filePath).toLowerCase()] || "application/octet-stream",
      "Accept-Ranges": "bytes",
      "Cache-Control": cacheControl,
      "X-Content-Type-Options": "nosniff",
    };
    const match = req.headers.range && /^bytes=(\d*)-(\d*)$/.exec(req.headers.range);
    if (req.headers.range && !match) {
      res.writeHead(416, { "Content-Range": `bytes */${stats.size}` });
      return res.end();
    }
    if (match) {
      const start = match[1] ? Number(match[1]) : 0;
      const end = match[2] ? Math.min(Number(match[2]), stats.size - 1) : stats.size - 1;
      if (start > end || start >= stats.size) {
        res.writeHead(416, { "Content-Range": `bytes */${stats.size}` });
        return res.end();
      }
      res.writeHead(206, { ...headers, "Content-Length": end - start + 1, "Content-Range": `bytes ${start}-${end}/${stats.size}` });
      if (req.method === "HEAD") return res.end();
      return fs.createReadStream(filePath, { start, end }).pipe(res);
    }
    res.writeHead(200, { ...headers, "Content-Length": stats.size });
    if (req.method === "HEAD") return res.end();
    fs.createReadStream(filePath).pipe(res);
  });
}

async function publishChallenge(req, res) {
  if (!ADMIN_TOKEN || req.headers.authorization !== `Bearer ${ADMIN_TOKEN}`) {
    return sendJson(res, 401, { error: "Unauthorized" }, { "WWW-Authenticate": "Bearer" });
  }
  const answer = normalize(req.headers["x-cantcha-answer"]);
  if (!answer || answer.length > 60) return sendJson(res, 400, { error: "A valid X-Cantcha-Answer header is required" });
  if (!String(req.headers["content-type"] || "").includes("video/mp4")) return sendJson(res, 415, { error: "Upload must be video/mp4" });

  const id = `${Date.now().toString(36)}-${crypto.randomBytes(5).toString("hex")}`;
  const temp = path.join(DATA_DIR, `${id}.upload`);
  const finalPath = path.join(DATA_DIR, `${id}.mp4`);
  let size = 0;
  const output = fs.createWriteStream(temp, { flags: "wx", mode: 0o600 });

  try {
    await new Promise((resolve, reject) => {
      req.on("data", (chunk) => {
        size += chunk.length;
        if (size > MAX_VIDEO_BYTES) {
          reject(Object.assign(new Error("Video exceeds 80 MB"), { status: 413 }));
          req.destroy();
          output.destroy();
        }
      });
      req.on("error", reject);
      output.on("error", reject);
      output.on("finish", resolve);
      req.pipe(output);
    });
    if (size < 1024) throw Object.assign(new Error("Video is too small"), { status: 400 });
    await fs.promises.rename(temp, finalPath);
    const uploaded = { id, answer, video: finalPath, createdAt: new Date().toISOString(), note: String(req.headers["x-cantcha-note"] || "").slice(0, 200) };
    const enqueue = String(req.headers["x-cantcha-mode"] || "").toLowerCase() === "enqueue";
    if (enqueue && state.challenge && state.winner) {
      state.previousWinner = state.winner;
      state.challenge = uploaded;
      state.players = [];
      state.winner = null;
    } else if (enqueue && state.challenge) {
      state.queue.push(uploaded);
    } else {
      state = {
        challenge: uploaded,
        queue: enqueue ? state.queue : [],
        players: enqueue ? state.players : [],
        winner: null,
        previousWinner: null,
      };
    }
    await saveState();
    sendJson(res, 201, {
      ok: true,
      mode: enqueue && state.challenge.id !== id ? "enqueued" : enqueue ? "advanced" : "published",
      challenge: { id, createdAt: uploaded.createdAt },
      queueLength: state.queue.length,
    });
    pruneVideos();
  } catch (error) {
    fs.promises.rm(temp, { force: true }).catch(() => {});
    if (!res.headersSent) sendJson(res, error.status || 500, { error: error.message || "Upload failed" });
  }
}

async function submitGuess(req, res) {
  const body = await readJson(req);
  if (!state.challenge || body.challengeId !== state.challenge.id) return sendJson(res, 409, { error: "A newer challenge is available", code: "stale" });
  const player = registerPlayer(body.playerId);
  if (!player) return sendJson(res, 403, { error: "This race already has two players", code: "spectator" });
  if (state.winner) return sendJson(res, 200, { correct: false, finished: true, state: publicState(body.playerId) });
  if (normalize(body.guess) !== state.challenge.answer) return sendJson(res, 200, { correct: false, finished: false, state: publicState(body.playerId) });

  const win = { playerId: player.id, slot: player.slot, wonAt: new Date().toISOString() };
  if (state.queue.length) {
    const completedVideo = state.challenge.video;
    state.challenge = state.queue.shift();
    state.winner = null;
    state.previousWinner = win;
    await saveState();
    sendJson(res, 200, { correct: true, finished: false, advanced: true, state: publicState(body.playerId) });
    if (completedVideo.startsWith(`${DATA_DIR}${path.sep}`)) fs.promises.rm(completedVideo, { force: true }).catch(() => {});
    return;
  }

  state.winner = win;
  state.previousWinner = win;
  await saveState();
  sendJson(res, 200, { correct: true, finished: true, advanced: false, state: publicState(body.playerId) });
}

async function pruneVideos() {
  try {
    const keep = new Set([state.challenge, ...state.queue].filter(Boolean).map((item) => item.video));
    const files = (await fs.promises.readdir(DATA_DIR))
      .filter((name) => name.endsWith(".mp4"))
      .map((name) => path.join(DATA_DIR, name));
    for (const file of files) if (!keep.has(file)) await fs.promises.rm(file, { force: true });
  } catch (error) { console.error("Could not prune old videos:", error); }
}

function adminState(req, res) {
  if (!ADMIN_TOKEN || req.headers.authorization !== `Bearer ${ADMIN_TOKEN}`) {
    return sendJson(res, 401, { error: "Unauthorized" }, { "WWW-Authenticate": "Bearer" });
  }
  return sendJson(res, 200, {
    current: state.challenge ? { id: state.challenge.id, createdAt: state.challenge.createdAt, note: state.challenge.note } : null,
    queued: state.queue.map((item, index) => ({ position: index + 1, id: item.id, createdAt: item.createdAt, note: item.note })),
    playersConnected: state.players.length,
    winner: state.winner ? { slot: state.winner.slot, wonAt: state.winner.wonAt } : null,
  });
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url || "/", "http://localhost");
    if (url.pathname === "/healthz") return sendJson(res, 200, { ok: true, challenge: Boolean(state.challenge) });
    if (req.method === "GET" && url.pathname === "/api/challenge") return sendJson(res, 200, publicState(url.searchParams.get("player")));
    if (req.method === "GET" && url.pathname === "/api/admin/queue") return adminState(req, res);
    if (req.method === "POST" && url.pathname === "/api/guess") return await submitGuess(req, res);
    if (req.method === "PUT" && url.pathname === "/api/admin/challenge") return await publishChallenge(req, res);
    if (["GET", "HEAD"].includes(req.method) && url.pathname.startsWith("/api/video/")) {
      const id = decodeURIComponent(url.pathname.slice("/api/video/".length));
      if (!state.challenge || id !== state.challenge.id) return sendJson(res, 404, { error: "Challenge not found" });
      return sendFile(req, res, state.challenge.video, "private, max-age=3600");
    }
    if (!["GET", "HEAD"].includes(req.method)) return sendJson(res, 405, { error: "Method not allowed" }, { Allow: "GET, HEAD" });

    let pathname;
    try { pathname = decodeURIComponent(url.pathname); }
    catch { return sendJson(res, 400, { error: "Bad path" }); }
    const requested = pathname === "/" ? "index.html" : pathname.replace(/^\/+/, "");
    const filePath = path.resolve(ROOT, requested);
    if (!filePath.startsWith(`${ROOT}${path.sep}`) || requested.startsWith(".data")) return sendJson(res, 403, { error: "Forbidden" });
    sendFile(req, res, filePath);
  } catch (error) {
    console.error(error);
    if (!res.headersSent) sendJson(res, error.status || 500, { error: error.message || "Server error" });
  }
});

server.listen(PORT, "0.0.0.0", () => console.log(`CANTCHA listening on port ${PORT}`));
