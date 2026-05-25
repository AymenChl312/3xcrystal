const crypto = require("crypto");

function hashPassword(password) {
  return crypto.createHash("sha256").update(String(password).trim()).digest("hex");
}

function randomToken() {
  return crypto.randomBytes(24).toString("hex");
}

function randomRoomId() {
  return crypto.randomBytes(4).toString("hex").toUpperCase();
}

function getMemoryStore() {
  if (!global.__CRISTAL_STORE__) {
    global.__CRISTAL_STORE__ = { rooms: new Map(), pwdIndex: new Map() };
  }
  return global.__CRISTAL_STORE__;
}

function getRedis() {
  if (!process.env.UPSTASH_REDIS_REST_URL || !process.env.UPSTASH_REDIS_REST_TOKEN) return null;
  const { Redis } = require("@upstash/redis");
  return Redis.fromEnv();
}

async function storeGet(key) {
  const redis = getRedis();
  if (redis) return redis.get(key);
  const mem = getMemoryStore();
  return mem.rooms.get(key) || null;
}

async function storeSet(key, value, ttlSec) {
  const redis = getRedis();
  if (redis) {
    await redis.set(key, value, { ex: ttlSec || 86400 });
    return;
  }
  const mem = getMemoryStore();
  mem.rooms.set(key, value);
}

async function storeDel(key) {
  const redis = getRedis();
  if (redis) {
    await redis.del(key);
    return;
  }
  getMemoryStore().rooms.delete(key);
}

async function pwdLookup(hash) {
  const redis = getRedis();
  const key = "pwd:" + hash;
  if (redis) return redis.get(key);
  return getMemoryStore().pwdIndex.get(key) || null;
}

async function pwdSet(hash, roomId, ttlSec) {
  const redis = getRedis();
  const key = "pwd:" + hash;
  if (redis) {
    await redis.set(key, roomId, { ex: ttlSec || 86400 });
    return;
  }
  getMemoryStore().pwdIndex.set(key, roomId);
}

async function pwdDel(hash) {
  const redis = getRedis();
  const key = "pwd:" + hash;
  if (redis) {
    await redis.del(key);
    return;
  }
  getMemoryStore().pwdIndex.delete(key);
}

const ROOM_TTL = 60 * 60 * 24;

async function getRoom(roomId) {
  return storeGet("room:" + roomId);
}

async function saveRoom(room) {
  room.updatedAt = Date.now();
  await storeSet("room:" + room.id, room, ROOM_TTL);
}

async function createRoom(name, password) {
  const hash = hashPassword(password);
  const existingId = await pwdLookup(hash);
  if (existingId) {
    const existing = await getRoom(existingId);
    if (existing && existing.status !== "closed") {
      throw new Error("Ce mot de passe est déjà utilisé par une partie active.");
    }
  }
  const room = {
    id: randomRoomId(),
    passwordHash: hash,
    status: "waiting",
    hostToken: randomToken(),
    guestToken: null,
    hostName: name,
    guestName: null,
    hostPlayerId: "south",
    guestPlayerId: "north",
    state: null,
    stateVersion: 0,
    pendingActions: [],
    createdAt: Date.now(),
    updatedAt: Date.now()
  };
  await saveRoom(room);
  await pwdSet(hash, room.id, ROOM_TTL);
  return {
    roomId: room.id,
    token: room.hostToken,
    playerId: room.hostPlayerId
  };
}

async function joinRoom(name, password) {
  const hash = hashPassword(password);
  const roomId = await pwdLookup(hash);
  if (!roomId) throw new Error("Aucune partie trouvée avec ce mot de passe.");
  const room = await getRoom(roomId);
  if (!room || room.passwordHash !== hash) throw new Error("Aucune partie trouvée avec ce mot de passe.");
  if (room.status === "closed") throw new Error("Cette partie est terminée.");
  if (room.guestToken) throw new Error("La partie est déjà complète.");
  room.guestToken = randomToken();
  room.guestName = name;
  room.status = "waiting";
  await saveRoom(room);
  return {
    roomId: room.id,
    token: room.guestToken,
    playerId: room.guestPlayerId
  };
}

function getPlayerFromToken(room, token) {
  if (room.hostToken === token) {
    return { role: "host", playerId: room.hostPlayerId, name: room.hostName };
  }
  if (room.guestToken === token) {
    return { role: "guest", playerId: room.guestPlayerId, name: room.guestName };
  }
  return null;
}

function hideHand(cards) {
  return cards.map(function (_, i) {
    return { id: "hidden-" + i, page: 12, row: 0, col: 0, hidden: true };
  });
}

function filterStateForPlayer(fullState, viewerPlayerId) {
  if (!fullState) return null;
  const TURN_ORDER = ["south", "north"];
  const filtered = JSON.parse(JSON.stringify(fullState));
  TURN_ORDER.forEach(function (pid) {
    if (pid !== viewerPlayerId && filtered.players[pid]) {
      filtered.players[pid].hand = hideHand(filtered.players[pid].hand || []);
    }
  });
  return filtered;
}

function jsonResponse(res, status, body) {
  res.status(status).setHeader("Content-Type", "application/json");
  res.end(JSON.stringify(body));
}

module.exports = {
  hashPassword,
  createRoom,
  joinRoom,
  getRoom,
  saveRoom,
  getPlayerFromToken,
  filterStateForPlayer,
  jsonResponse,
  ROOM_TTL
};
