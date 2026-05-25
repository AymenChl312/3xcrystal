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

const ONLINE_GUEST_SLOTS = {
  2: ["north"],
  3: ["west", "north"],
  4: ["west", "north", "east"]
};

function clampPlayerCount(n) {
  const v = parseInt(n, 10);
  if (v < 2 || v > 4 || isNaN(v)) return 2;
  return v;
}

function normalizeRoom(room) {
  if (!room) return room;
  room.maxPlayers = clampPlayerCount(room.maxPlayers || 2);
  if (!Array.isArray(room.guests)) {
    room.guests = [];
    if (room.guestToken) {
      room.guests.push({
        token: room.guestToken,
        name: room.guestName || "Joueur",
        playerId: room.guestPlayerId || ONLINE_GUEST_SLOTS[room.maxPlayers][0]
      });
    }
  }
  return room;
}

function guestSlotsFor(room) {
  return ONLINE_GUEST_SLOTS[clampPlayerCount(room.maxPlayers)] || ONLINE_GUEST_SLOTS[2];
}

function connectedPlayerCount(room) {
  normalizeRoom(room);
  return 1 + (room.guests ? room.guests.length : 0);
}

function buildPlayerNames(room) {
  normalizeRoom(room);
  const names = { south: room.hostName || "Hôte" };
  (room.guests || []).forEach(function (g) {
    if (g.playerId) names[g.playerId] = g.name;
  });
  return names;
}

function buildRoomMeta(room) {
  normalizeRoom(room);
  const connected = connectedPlayerCount(room);
  const maxPlayers = room.maxPlayers;
  const names = buildPlayerNames(room);
  const others = Object.keys(names)
    .filter(function (pid) { return pid !== "south"; })
    .map(function (pid) { return names[pid]; })
    .filter(Boolean);
  return {
    maxPlayers: maxPlayers,
    connectedPlayers: connected,
    playersNeeded: Math.max(0, maxPlayers - connected),
    allJoined: connected >= maxPlayers,
    playerNames: names,
    opponentName: others[0] || null
  };
}

async function getRoom(roomId) {
  const room = await storeGet("room:" + roomId);
  return normalizeRoom(room);
}

async function saveRoom(room) {
  room.updatedAt = Date.now();
  await storeSet("room:" + room.id, room, ROOM_TTL);
}

async function createRoom(name, password, maxPlayers) {
  const hash = hashPassword(password);
  const existingId = await pwdLookup(hash);
  if (existingId) {
    const existing = await getRoom(existingId);
    if (existing && existing.status !== "closed") {
      throw new Error("Ce mot de passe est déjà utilisé par une partie active.");
    }
  }
  const mp = clampPlayerCount(maxPlayers);
  const room = {
    id: randomRoomId(),
    passwordHash: hash,
    status: "waiting",
    maxPlayers: mp,
    hostToken: randomToken(),
    hostName: name,
    hostPlayerId: "south",
    guests: [],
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
    playerId: room.hostPlayerId,
    maxPlayers: mp
  };
}

async function joinRoom(name, password) {
  const hash = hashPassword(password);
  const roomId = await pwdLookup(hash);
  if (!roomId) throw new Error("Aucune partie trouvée avec ce mot de passe.");
  const room = await getRoom(roomId);
  if (!room || room.passwordHash !== hash) throw new Error("Aucune partie trouvée avec ce mot de passe.");
  if (room.status === "closed") throw new Error("Cette partie est terminée.");
  const slots = guestSlotsFor(room);
  if (room.guests.length >= slots.length) throw new Error("La partie est complète (" + room.maxPlayers + " joueurs).");
  const playerId = slots[room.guests.length];
  const token = randomToken();
  room.guests.push({ token: token, name: name, playerId: playerId });
  room.status = "waiting";
  await saveRoom(room);
  return {
    roomId: room.id,
    token: token,
    playerId: playerId,
    maxPlayers: room.maxPlayers
  };
}

function getPlayerFromToken(room, token) {
  normalizeRoom(room);
  if (room.hostToken === token) {
    return { role: "host", playerId: room.hostPlayerId, name: room.hostName };
  }
  const guest = (room.guests || []).find(function (g) { return g.token === token; });
  if (guest) {
    return { role: "guest", playerId: guest.playerId, name: guest.name };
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
  const filtered = JSON.parse(JSON.stringify(fullState));
  Object.keys(filtered.players || {}).forEach(function (pid) {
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
  buildRoomMeta,
  jsonResponse,
  ROOM_TTL,
  ONLINE_GUEST_SLOTS
};
