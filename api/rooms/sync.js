const {
  getRoom,
  saveRoom,
  getPlayerFromToken,
  filterStateForPlayer,
  buildRoomMeta,
  jsonResponse
} = require("../lib/rooms");

module.exports = async function handler(req, res) {
  try {
    if (req.method === "GET") {
      const token = req.query.token;
      const since = parseInt(req.query.since || "0", 10) || 0;
      if (!token) return jsonResponse(res, 400, { error: "Token manquant." });
      const roomId = req.query.roomId;
      if (!roomId) return jsonResponse(res, 400, { error: "Room manquante." });
      const room = await getRoom(roomId);
      if (!room) return jsonResponse(res, 404, { error: "Partie introuvable." });
      const player = getPlayerFromToken(room, token);
      if (!player) return jsonResponse(res, 403, { error: "Accès refusé." });
      const meta = buildRoomMeta(room);
      const payload = Object.assign({
        roomId: room.id,
        status: room.status,
        role: player.role,
        playerId: player.playerId,
        name: player.name,
        stateVersion: room.stateVersion,
        pendingActions: player.role === "host" ? room.pendingActions : [],
        state: filterStateForPlayer(room.state, player.playerId)
      }, meta);
      if (room.stateVersion <= since && player.role !== "host") {
        payload.state = undefined;
      }
      return jsonResponse(res, 200, payload);
    }

    if (req.method === "POST") {
      const body = typeof req.body === "string" ? JSON.parse(req.body) : req.body;
      const token = body.token;
      const roomId = body.roomId;
      if (!token || !roomId) return jsonResponse(res, 400, { error: "Paramètres manquants." });
      const room = await getRoom(roomId);
      if (!room) return jsonResponse(res, 404, { error: "Partie introuvable." });
      const player = getPlayerFromToken(room, token);
      if (!player) return jsonResponse(res, 403, { error: "Accès refusé." });

      if (player.role === "host" && body.state) {
        room.state = body.state;
        room.stateVersion = (room.stateVersion || 0) + 1;
        room.status = "playing";
        if (body.clearActionIds && body.clearActionIds.length) {
          room.pendingActions = room.pendingActions.filter(function (a) {
            return body.clearActionIds.indexOf(a.id) < 0;
          });
        }
        await saveRoom(room);
        return jsonResponse(res, 200, { ok: true, stateVersion: room.stateVersion });
      }

      if (player.role === "host" && body.clearActionIds) {
        room.pendingActions = room.pendingActions.filter(function (a) {
          return body.clearActionIds.indexOf(a.id) < 0;
        });
        await saveRoom(room);
        return jsonResponse(res, 200, { ok: true });
      }

      if (body.action) {
        if (player.role !== "guest") {
          return jsonResponse(res, 403, { error: "Seuls les invités envoient des actions distantes." });
        }
        if (!room.state || !room.state.gameStarted) {
          return jsonResponse(res, 403, { error: "La partie n'a pas encore commencé." });
        }
        if (room.state.activePlayer !== player.playerId) {
          return jsonResponse(res, 403, { error: "Ce n'est pas votre tour." });
        }
        const action = Object.assign({}, body.action, {
          id: "a-" + Date.now() + "-" + Math.random().toString(36).slice(2, 8),
          fromPlayerId: player.playerId,
          at: Date.now()
        });
        room.pendingActions.push(action);
        await saveRoom(room);
        return jsonResponse(res, 200, { ok: true, actionId: action.id });
      }

      return jsonResponse(res, 400, { error: "Requête invalide." });
    }

    return jsonResponse(res, 405, { error: "Method not allowed" });
  } catch (err) {
    return jsonResponse(res, 500, { error: err.message || "Erreur serveur" });
  }
};
