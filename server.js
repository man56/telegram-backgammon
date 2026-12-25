import express from "express";
import http from "node:http";
import crypto from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Server } from "socket.io";
import {
  createInitialState, legalTurns, applyTurn, rollDice, getWinner
} from "./public/game.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: true, credentials: false } });
const PORT = process.env.PORT || 3000;
const BOT_TOKEN = process.env.BOT_TOKEN || "";
const rooms = new Map();

app.use(express.static(path.join(__dirname, "public")));
app.get("/health", (_req, res) => res.json({ ok: true, rooms: rooms.size }));
app.get("/config.js", (_req, res) => {
  res.type("application/javascript").send(`window.APP_CONFIG=${JSON.stringify({
    authRequired: Boolean(BOT_TOKEN), botConfigured: Boolean(BOT_TOKEN)
  })};`);
});

function validateTelegramInitData(initData) {
  if (!BOT_TOKEN) return { ok: true, user: null, dev: true };
  if (!initData || typeof initData !== "string") return { ok: false };
  const params = new URLSearchParams(initData);
  const hash = params.get("hash");
  if (!hash) return { ok: false };
  params.delete("hash");
  const pairs = [...params.entries()].sort(([a], [b]) => a.localeCompare(b));
  const dataCheckString = pairs.map(([k, v]) => `${k}=${v}`).join("\n");
  const secretKey = crypto.createHmac("sha256", "WebAppData").update(BOT_TOKEN).digest();
  const expected = crypto.createHmac("sha256", secretKey).update(dataCheckString).digest("hex");
  const a = Buffer.from(expected, "hex");
  const b = Buffer.from(hash, "hex");
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return { ok: false };
  const authDate = Number(params.get("auth_date") || 0);
  if (!authDate || Date.now() / 1000 - authDate > 86400) return { ok: false };
  let user = null;
  try { user = JSON.parse(params.get("user") || "null"); } catch {}
  return { ok: true, user };
}

io.use((socket, next) => {
  const auth = validateTelegramInitData(socket.handshake.auth?.initData);
  if (!auth.ok) return next(new Error("Telegram authentication failed. Reopen the app from Telegram."));
  socket.data.user = auth.user || {
    id: `guest-${socket.id}`,
    first_name: "Guest",
    username: ""
  };
  next();
});

function publicRoom(room) {
  return {
    code: room.code,
    state: room.state,
    players: room.players.map(p => p ? {
      id: p.id, name: p.name, color: p.color, connected: p.connected
    } : null),
    status: room.status,
    lastRoll: room.lastRoll
  };
}
function emitRoom(room) {
  io.to(room.code).emit("roomState", publicRoom(room));
}
function playerIndex(room, socketId) {
  return room.players.findIndex(p => p?.id === socketId);
}
function fail(socket, message) { socket.emit("gameError", message); }

io.on("connection", socket => {
  const user = socket.data.user;
  const displayName = String(user.first_name || user.username || "Player").slice(0, 24);

  socket.on("createRoom", () => {
    let code;
    do { code = crypto.randomBytes(3).toString("hex").toUpperCase(); } while (rooms.has(code));
    const room = {
      code, state: createInitialState(), players: [
        { id: socket.id, name: displayName, color: 1, connected: true }, null
      ],
      status: "waiting", lastRoll: null
    };
    rooms.set(code, room);
    socket.join(code);
    socket.emit("roomCreated", code);
    emitRoom(room);
  });

  socket.on("joinRoom", rawCode => {
    const code = String(rawCode || "").trim().toUpperCase();
    const room = rooms.get(code);
    if (!room) return fail(socket, "Room not found.");
    if (room.players.some(p => p?.id === socket.id)) return;
    if (room.players[1] || room.status === "finished") return fail(socket, "Room is full or finished.");
    room.players[1] = { id: socket.id, name: displayName, color: -1, connected: true };
    room.status = "playing";
    socket.join(code);
    emitRoom(room);
  });

  socket.on("roll", () => {
    const room = [...rooms.values()].find(r => r.players.some(p => p?.id === socket.id));
    if (!room || room.status !== "playing") return fail(socket, "Game is not ready.");
    const index = playerIndex(room, socket.id);
    const color = index === 0 ? 1 : -1;
    if (color !== room.state.turn) return fail(socket, "It is not your turn.");
    if (room.state.dice.length) return fail(socket, "Finish your current turn first.");
    const dice = rollDice();
    room.state.dice = dice;
    room.lastRoll = dice;
    if (!legalTurns(room.state, room.state.turn).length) { room.state.dice = []; room.state.turn = -room.state.turn; }
    emitRoom(room);
  });

  socket.on("playTurn", sequence => {
    const room = [...rooms.values()].find(r => r.players.some(p => p?.id === socket.id));
    if (!room || room.status !== "playing") return fail(socket, "Game is not ready.");
    const index = playerIndex(room, socket.id);
    const color = index === 0 ? 1 : -1;
    if (color !== room.state.turn) return fail(socket, "It is not your turn.");
    if (!Array.isArray(sequence) || !sequence.length || sequence.length > 4) return fail(socket, "Invalid turn.");
    const choices = legalTurns(room.state, room.state.turn);
    const chosen = choices.find(turn => JSON.stringify(turn) === JSON.stringify(sequence));
    if (!chosen) return fail(socket, "That move is not legal.");
    room.state = applyTurn(room.state, chosen, room.state.turn);
    const winner = getWinner(room.state);
    if (winner) {
      room.status = "finished";
      setTimeout(() => rooms.delete(room.code), 10 * 60 * 1000);
    }
    emitRoom(room);
    if (winner) io.to(room.code).emit("gameOver", winner);
  });

  socket.on("disconnect", () => {
    for (const room of [...rooms.values()]) {
      const index = playerIndex(room, socket.id);
      if (index < 0) continue;
      room.players[index].connected = false;
      if (room.players.every(p => !p || !p.connected)) rooms.delete(room.code);
      else emitRoom(room);
    }
  });
});

server.listen(PORT, "0.0.0.0", () => console.log(`Backgammon server listening on ${PORT}`));
