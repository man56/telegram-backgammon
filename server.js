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
const botMessages = new Map();
const disconnectTimers = new Map();

app.use(express.static(path.join(__dirname, "public")));
app.get("/health", (_req, res) => res.json({ ok: true, rooms: rooms.size }));
function validateTelegramInitData(initData) {
  if (!BOT_TOKEN) return { ok: true, user: null, dev: true };
  if (!initData || typeof initData !== "string" || !initData.trim()) return { ok: true, user: null, guest: true };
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
      id: p.id, name: p.name, color: p.color, connected: p.connected, accepted: p.accepted === true
    } : null),
    history: room.history || [],
    rematchRequests: room.rematchRequests || [false, false],
    status: room.status,
    timeLimit: room.timeLimit,
    rollTimeLimit: room.rollTimeLimit,
    touchMove: room.touchMove,
    deadline: room.deadline,
    opening: room.opening,
    starterRule: room.starterRule,
    matchTarget: room.matchTarget,
    scores: room.scores,
    doublingCube: room.doublingCube,
    gameStyle: room.gameStyle,
    cubeValue: room.cubeValue,
    cubeOwner: room.cubeOwner,
    doubleOffer: room.doubleOffer
  };
}
function emitRoom(room) {
  io.to(room.code).emit("roomState", publicRoom(room));
}
function playerIndex(room, socketId) {
  return room.players.findIndex(p => p?.id === socketId);
}
function tryStartRoom(room) {
  if (!room || room.status !== "waiting") return;
  if (!room.players[0] || !room.players[1]) return;
  if (!room.players[0].accepted || !room.players[1].accepted) { emitRoom(room); return; }
  room.status = "playing";
  room.deadline = Date.now() + room.rollTimeLimit * 1000;
  const msgs = botMessages.get(room.code) || [];
  for (const m of msgs) {
    tgApi("deleteMessage", { chat_id: m.chat_id, message_id: m.message_id });
  }
  botMessages.delete(room.code);
  room.opening = { white: null, black: null };
  room.state.turn = 0;
  room.state.dice = [];
  room.deadline = null;
  emitRoom(room);
  notifyTurn(room);
}
function findRoomBySocket(socketId) {
  return [...rooms.values()].find(r => r.players.some(p => p?.id === socketId));
}
function fail(socket, message) { socket.emit("gameError", message); }
function endGame(room, winnerColor) {
      const idx = winnerColor === 1 ? 0 : 1;
  room.scores[idx] = (room.scores[idx] || 0) + (room.cubeValue || 1);
  const target = room.matchTarget || 1;
  if (room.scores[idx] >= target) {
    room.status = "finished";
    room.deadline = null;
    emitRoom(room);
    io.to(room.code).emit("gameOver", winnerColor);
    setTimeout(() => rooms.delete(room.code), 10 * 60 * 1000);
  } else {
    const st = createInitialState(); st.turn = winnerColor;
    room.state = st;
    room.opening = null;
    room.state.dice = [];
    room.status = "playing";
    room.deadline = Date.now() + room.rollTimeLimit * 1000;
    room.cubeValue = 1;
    room.cubeOwner = null;
    room.doubleOffer = null;
    emitRoom(room);
    notifyTurn(room);
  }
}
function forfeitMatch(room, winnerColor) {
  const idx = winnerColor === 1 ? 0 : 1;
  room.scores[idx] = room.matchTarget || 1;
  room.status = "finished";
  room.deadline = null;
  emitRoom(room);
  io.to(room.code).emit("gameOver", winnerColor);
  notifyGameEnd(room, winnerColor);
  setTimeout(() => rooms.delete(room.code), 10 * 60 * 1000);
}
function notifyTurn(room) {
  if (!room || room.status !== "playing") return;
  const color = room.state?.turn;
  const idx = color === 1 ? 0 : 1;
  const p = room.players[idx];
  if (!p || !p.tgId) return;
  const opp = room.players[idx === 0 ? 1 : 0];
  const name = opp?.name || "Opponent";
  tgApi("sendMessage", { chat_id: p.tgId, text: `Your turn in Backgammon vs ${name}. Room ${room.code}.` });
}
function notifyGameEnd(room, winnerColor) {
  for (let i = 0; i < 2; i++) {
    const p = room.players[i];
    if (!p || !p.tgId) continue;
    const playerColor = i === 0 ? 1 : -1;
    const won = playerColor === winnerColor;
    const text = won ? `You won the Backgammon match! Room ${room.code}.` : `You lost the Backgammon match. Room ${room.code}.`;
    tgApi("sendMessage", { chat_id: p.tgId, text });
  }
}

io.on("connection", socket => {
  const user = socket.data.user;
  const displayName = String(user.first_name || user.username || "Player").slice(0, 24);

  socket.on("createRoom", (payload) => {
    const timeLimit = Math.min(300, Math.max(30, Number(payload?.timeLimit) || 120));
    const rollTimeLimit = Math.min(60, Math.max(10, Number(payload?.rollTimeLimit) || 30));
    const touchMove = payload?.touchMove === true || payload?.touchMove === "yes";
    const starterRule = payload?.starterRule === "lower" ? "lower" : "higher";
    const gameStyle = Math.min(3, Math.max(1, Number(payload?.gameStyle) || 1));
    let code;
    do { code = crypto.randomBytes(3).toString("hex").toUpperCase(); } while (rooms.has(code));
    const st = createInitialState(); st.turn = 0;
    const room = {
      code, state: st,       players: [
        { id: socket.id, name: displayName, color: 1, connected: true, token: payload?.token || null, accepted: false, tgId: user.id }, null
      ],
      status: "waiting", timeLimit, rollTimeLimit, touchMove, starterRule, gameStyle, deadline: null, opening: { white: null, black: null },
      matchTarget: Math.min(7, Math.max(1, Number(payload?.matchWins) || 1)),
      scores: [0, 0],
      history: [],
      rematchRequests: [false, false],
      doublingCube: payload?.doublingCube === true || payload?.doublingCube === "yes",
      cubeValue: 1,
      cubeOwner: null,
      doubleOffer: null
    };
    rooms.set(code, room);
    socket.join(code);
    socket.emit("roomCreated", code);
    emitRoom(room);
  });

  socket.on("joinRoom", (raw) => {
    const code = String(typeof raw === "object" ? raw?.code : raw || "").trim().toUpperCase();
    const room = rooms.get(code);
    if (!room) return fail(socket, "Room not found.");
    const reconnectIndex = room.players.findIndex(p => p?.token && p.token === raw?.token);
    if (reconnectIndex >= 0) {
      room.players[reconnectIndex].id = socket.id;
      room.players[reconnectIndex].connected = true;
      room.players[reconnectIndex].name = displayName;
      room.players[reconnectIndex].tgId = user.id;
      const key = `${code}:${reconnectIndex}`;
      if (disconnectTimers.has(key)) { clearTimeout(disconnectTimers.get(key)); disconnectTimers.delete(key); }
      socket.join(code);
      emitRoom(room);
      return;
    }
    if (room.players.some(p => p?.id === socket.id)) return;
    if (room.players[1] || room.status !== "waiting") return fail(socket, "Room is full or finished.");
    socket.emit("joinOffer", {
      code,
      creator: room.players[0]?.name || "Player",
      settings: {
        timeLimit: room.timeLimit,
        rollTimeLimit: room.rollTimeLimit,
        touchMove: room.touchMove,
        starterRule: room.starterRule,
        matchTarget: room.matchTarget,
        doublingCube: room.doublingCube,
        gameStyle: room.gameStyle
      }
    });
  });

  socket.on("acceptJoin", (raw) => {
    const code = String(typeof raw === "object" ? raw?.code : raw || "").trim().toUpperCase();
    const room = rooms.get(code);
    if (!room || room.status !== "waiting") return fail(socket, "Room is not available.");
    if (room.players[1]) return fail(socket, "Room is full.");
    room.players[1] = { id: socket.id, name: displayName, color: -1, connected: true, token: raw?.token || null, accepted: true, tgId: user.id };
    socket.join(code);
    tryStartRoom(room);
  });

  socket.on("acceptRules", (raw) => {
    const code = String(typeof raw === "object" ? raw?.code : raw || "").trim().toUpperCase();
    const room = rooms.get(code);
    if (!room || room.status !== "waiting") return;
    const index = playerIndex(room, socket.id);
    if (index < 0) return;
    if (room.players[index]) room.players[index].accepted = true;
    tryStartRoom(room);
  });

  socket.on("rejectJoin", (raw) => {
    const code = String(typeof raw === "object" ? raw?.code : raw || "").trim().toUpperCase();
    const room = rooms.get(code);
    if (!room || room.status !== "waiting") return;
    io.to(room.code).emit("inviteRejected");
    // room code stays valid for future join attempts
  });

  socket.on("roll", () => {
    const room = findRoomBySocket(socket.id);
    if (!room || room.status !== "playing") return fail(socket, "Game is not ready.");
    const index = playerIndex(room, socket.id);
    const color = index === 0 ? 1 : -1;
    if (room.opening && (room.opening.white === null || room.opening.black === null)) {
      if (color === 1 && room.opening.white !== null) return fail(socket, "Already rolled.");
      if (color === -1 && room.opening.black !== null) return fail(socket, "Already rolled.");
      const die = rollDice()[0];
      if (color === 1) room.opening.white = die; else room.opening.black = die;
      if (room.opening.white !== null && room.opening.black !== null) {
        if (room.opening.white === room.opening.black) {
          room.opening.white = null; room.opening.black = null;
          room.deadline = Date.now() + room.rollTimeLimit * 1000;
        } else {
          room.state.turn = (room.starterRule === "higher" ? room.opening.white > room.opening.black : room.opening.white < room.opening.black) ? 1 : -1;
          room.deadline = Date.now() + room.rollTimeLimit * 1000;
        }
      }
      emitRoom(room);
      return;
    }
    if (color !== room.state.turn) return fail(socket, "It is not your turn.");
    if (room.state.dice.length) return fail(socket, "Finish your current turn first.");
    const dice = rollDice();
    room.state.dice = dice;
    if (!legalTurns(room.state, room.state.turn, room.gameStyle).length) { room.state.dice = []; room.state.turn = -room.state.turn; room.deadline = Date.now() + room.rollTimeLimit * 1000; }
    else room.deadline = Date.now() + room.timeLimit * 1000;
    emitRoom(room);
    if (!legalTurns(room.state, room.state.turn, room.gameStyle).length) notifyTurn(room);
  });

  socket.on("playTurn", sequence => {
    const room = findRoomBySocket(socket.id);
    if (!room || room.status !== "playing") return fail(socket, "Game is not ready.");
    const index = playerIndex(room, socket.id);
    const color = index === 0 ? 1 : -1;
    if (color !== room.state.turn) return fail(socket, "It is not your turn.");
    if (!Array.isArray(sequence) || !sequence.length || sequence.length > 4) return fail(socket, "Invalid turn.");
    const choices = legalTurns(room.state, room.state.turn, room.gameStyle);
    const chosen = choices.find(turn => JSON.stringify(turn) === JSON.stringify(sequence));
    if (!chosen) return fail(socket, "That move is not legal.");
    const mover = room.state.turn;
    const diceBefore = [...(room.state.dice || [])];
    room.state = applyTurn(room.state, chosen, room.state.turn);
    if (!room.history) room.history = [];
    room.history.push({ turn: mover, dice: diceBefore, moves: chosen });
    if (room.history.length > 200) room.history.shift();
    const winner = getWinner(room.state);
    if (winner) {
      endGame(room, winner);
    } else {
      room.deadline = Date.now() + room.rollTimeLimit * 1000;
      emitRoom(room);
      notifyTurn(room);
    }
  });

  socket.on("forfeit", () => {
    const room = findRoomBySocket(socket.id);
    if (!room || room.status !== "playing") return;
    const index = playerIndex(room, socket.id);
    const color = index === 0 ? 1 : -1;
    if (color !== room.state.turn) return;
    if (room.deadline && Date.now() < room.deadline) return;
    const winner = -color;
    endGame(room, winner);
  });

  socket.on("rematch", () => {
    const room = findRoomBySocket(socket.id);
    if (!room || room.status !== "finished") return;
    const index = playerIndex(room, socket.id);
    if (index < 0) return;
    if (!room.rematchRequests) room.rematchRequests = [false, false];
    room.rematchRequests[index] = true;
    if (room.rematchRequests[0] && room.rematchRequests[1]) {
      room.scores = [0, 0];
      room.cubeValue = 1;
      room.cubeOwner = null;
      room.doubleOffer = null;
      room.history = [];
      room.rematchRequests = [false, false];
      room.opening = { white: null, black: null };
      room.state = createInitialState();
      room.state.turn = 0;
      room.state.dice = [];
      room.players.forEach((p, i) => { if (p) { p.accepted = true; } });
      room.status = "playing";
      room.deadline = null;
      emitRoom(room);
      notifyTurn(room);
    } else {
      emitRoom(room);
      socket.to(room.code).emit("rematchOffered");
    }
  });

  socket.on("leaveGame", () => {
    const room = findRoomBySocket(socket.id);
    if (!room) return;
    const index = playerIndex(room, socket.id);
    if (index < 0) return;
    if (room.status === "waiting") {
      io.to(room.code).emit("roomCancelled");
      rooms.delete(room.code);
      return;
    }
    if (room.status !== "playing") return;
    const winner = index === 0 ? -1 : 1;
    forfeitMatch(room, winner);
  });

  socket.on("doubleOffer", () => {
    const room = findRoomBySocket(socket.id);
    if (!room || room.status !== "playing" || !room.doublingCube) return;
    const index = playerIndex(room, socket.id);
    if (index < 0) return;
    const color = index === 0 ? 1 : -1;
    if (color !== room.state.turn) return;
    if (room.state.dice?.length) return;
    if (room.doubleOffer) return;
    if (room.cubeOwner !== null && room.cubeOwner !== color) return;
    room.doubleOffer = color;
    emitRoom(room);
    io.to(room.code).emit("doubleOffered", color);
  });

  socket.on("doubleResponse", (accept) => {
    const room = findRoomBySocket(socket.id);
    if (!room || room.status !== "playing" || !room.doubleOffer) return;
    const acceptorColor = -room.doubleOffer;
    const index = playerIndex(room, socket.id);
    if (index < 0) return;
    const color = index === 0 ? 1 : -1;
    if (color !== acceptorColor) return;
    if (accept) {
      room.cubeValue = (room.cubeValue || 1) * 2;
      room.cubeOwner = acceptorColor;
      room.doubleOffer = null;
      emitRoom(room);
    } else {
      const offerer = room.doubleOffer;
      room.doubleOffer = null;
      endGame(room, offerer);
    }
  });

  socket.on("chat", (text) => {
    const room = findRoomBySocket(socket.id);
    if (!room || room.status !== "playing") return;
    const index = playerIndex(room, socket.id);
    if (index < 0) return;
    const msg = String(text || "").trim().slice(0, 200);
    if (!msg) return;
    const name = room.players[index]?.name || "Player";
    io.to(room.code).emit("chatMessage", { name, text: msg, color: index === 0 ? 1 : -1 });
  });

  socket.on("movePreview", (st) => {
    const room = findRoomBySocket(socket.id);
    if (!room || room.status !== "playing") return;
    socket.to(room.code).emit("movePreview", st || null);
  });

  socket.on("disconnect", () => {
    for (const room of [...rooms.values()]) {
      const index = playerIndex(room, socket.id);
      if (index < 0) continue;
      if (room.status === "waiting") {
        io.to(room.code).emit("roomCancelled");
        rooms.delete(room.code);
        continue;
      }
      room.players[index].connected = false;
      emitRoom(room);
      if (room.players.every(p => !p || !p.connected)) {
        setTimeout(() => {
          const r = rooms.get(room.code);
          if (!r) return;
          if (r.players.every(p => !p || !p.connected)) rooms.delete(r.code);
        }, 30000);
      } else {
        const winner = index === 0 ? -1 : 1;
        const key = `${room.code}:${index}`;
        if (!disconnectTimers.has(key)) {
          const t = setTimeout(() => {
            disconnectTimers.delete(key);
            const r = rooms.get(room.code);
            if (!r || r.status !== "playing") return;
            const p = r.players[index];
            if (p && p.connected) return;
            forfeitMatch(r, winner);
          }, 30000);
          disconnectTimers.set(key, t);
        }
      }
    }
  });
});

server.listen(PORT, "0.0.0.0", () => console.log(`Backgammon server listening on ${PORT}`));
setInterval(() => {
  for (const room of [...rooms.values()]) {
    if (room.status !== "playing" || !room.deadline) continue;
    if (Date.now() < room.deadline) continue;
    const winner = -room.state.turn;
    endGame(room, winner);
  }
}, 1000);

// Telegram bot: reply to /start <code> with a Web App button that opens the game in that room.
const APP_URL = process.env.APP_URL || "https://telegram-backgammon-aepi.onrender.com";
import fs from "node:fs";
const OFFSET_FILE = path.join(__dirname, "offset.json");
let tgOffset = 0;
try { tgOffset = JSON.parse(fs.readFileSync(OFFSET_FILE, "utf8")).offset || 0; } catch {}
async function tgApi(method, body) {
  if (!BOT_TOKEN) return null;
  try {
    const res = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/${method}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body || {})
    });
    return await res.json();
  } catch (e) { return null; }
}
async function pollTelegram() {
  if (!BOT_TOKEN) return;
  const data = await tgApi("getUpdates", { offset: tgOffset, timeout: 20, allowed_updates: ["message"] });
  const updates = data?.result || [];
  for (const u of updates) {
    tgOffset = Math.max(tgOffset, u.update_id + 1);
    const msg = u.message;
    if (!msg || !msg.text) continue;
    const m = msg.text.trim().match(/^\/start(?:\s+(.+))?$/);
    if (!m) continue;
    const code = (m[1] || "").trim().toUpperCase();
    if (!code) continue;
    const url = `${APP_URL}/?room=${encodeURIComponent(code)}`;
    const isFa = String(msg?.from?.language_code || "").startsWith("fa");
    const text = isFa ? `اتاق ${code} آماده است.\n${url}` : `Room ${code} is ready.\n${url}`;
    const btnText = isFa ? "ورود به بازی" : "Join game";
    const sent = await tgApi("sendMessage", {
      chat_id: msg.chat.id,
      text,
      reply_markup: {
        inline_keyboard: [[{ text: btnText, web_app: { url } }]]
      }
    });
    if (sent?.result?.message_id) {
      if (!botMessages.has(code)) botMessages.set(code, []);
      botMessages.get(code).push({ chat_id: msg.chat.id, message_id: sent.result.message_id });
    }
  }
  try { fs.writeFileSync(OFFSET_FILE, JSON.stringify({ offset: tgOffset })); } catch {}
}
async function telegramLoop() {
  while (true) {
    try { await pollTelegram(); } catch (e) {}
    await new Promise(r => setTimeout(r, 1000));
  }
}
if (BOT_TOKEN) { tgApi("deleteWebhook", { drop_pending_updates: false }); telegramLoop(); }
