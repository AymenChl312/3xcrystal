const { createRoom, jsonResponse } = require("../lib/rooms");

module.exports = async function handler(req, res) {
  if (req.method !== "POST") return jsonResponse(res, 405, { error: "Method not allowed" });
  try {
    const body = typeof req.body === "string" ? JSON.parse(req.body) : req.body;
    const name = (body.name || "").trim();
    const password = body.password || "";
    if (name.length < 2) return jsonResponse(res, 400, { error: "Pseudo invalide." });
    if (password.length < 4) return jsonResponse(res, 400, { error: "Mot de passe trop court." });
    const maxPlayers = body.maxPlayers;
    const result = await createRoom(name, password, maxPlayers);
    return jsonResponse(res, 200, result);
  } catch (err) {
    return jsonResponse(res, 400, { error: err.message || "Erreur serveur" });
  }
};
