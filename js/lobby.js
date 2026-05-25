const STORAGE_NAME = "3xcristal.displayName";
const SESSION_KEY = "3xcristal.session";

const displayNameEl = document.getElementById("displayName");
const hostPasswordEl = document.getElementById("hostPassword");
const joinPasswordEl = document.getElementById("joinPassword");
const btnHost = document.getElementById("btnHost");
const btnJoin = document.getElementById("btnJoin");
const lobbyMessageEl = document.getElementById("lobbyMessage");
const localPlayerCountEl = document.getElementById("localPlayerCount");
const hostPlayerCountEl = document.getElementById("hostPlayerCount");
const localGameLinkEl = document.getElementById("localGameLink");

function getStoredPlayerCount() {
  try {
    return sessionStorage.getItem("3xcristal.playerCount") || "2";
  } catch (e) {
    return "2";
  }
}

function syncPlayerCountSelects(count) {
  if (localPlayerCountEl && localPlayerCountEl.querySelector('option[value="' + count + '"]')) {
    localPlayerCountEl.value = count;
  }
  if (hostPlayerCountEl && hostPlayerCountEl.querySelector('option[value="' + count + '"]')) {
    hostPlayerCountEl.value = count;
  }
  try {
    sessionStorage.setItem("3xcristal.playerCount", count);
  } catch (e) {}
}

function updateLocalGameLink() {
  if (!localGameLinkEl || !localPlayerCountEl) return;
  const count = localPlayerCountEl.value || "2";
  localGameLinkEl.href = "game.html?local=1&players=" + count;
  syncPlayerCountSelects(count);
}

const storedCount = getStoredPlayerCount();
syncPlayerCountSelects(storedCount);

if (localPlayerCountEl) {
  localPlayerCountEl.addEventListener("change", updateLocalGameLink);
  updateLocalGameLink();
}

if (hostPlayerCountEl) {
  hostPlayerCountEl.addEventListener("change", function () {
    syncPlayerCountSelects(hostPlayerCountEl.value || "2");
  });
}

function getDisplayName() {
  return (displayNameEl.value || "").trim();
}

function setMessage(text, kind) {
  lobbyMessageEl.textContent = text || "";
  lobbyMessageEl.className = "lobby-message" + (kind ? " " + kind : "");
}

function saveDisplayName() {
  const name = getDisplayName();
  if (name) localStorage.setItem(STORAGE_NAME, name);
}

function validateName() {
  const name = getDisplayName();
  if (name.length < 2) {
    setMessage("Choisissez un pseudo d'au moins 2 caractères.", "error");
    displayNameEl.focus();
    return null;
  }
  saveDisplayName();
  return name;
}

async function apiPost(path, body) {
  const res = await fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body)
  });
  const data = await res.json().catch(function () { return {}; });
  if (!res.ok) throw new Error(data.error || "Erreur réseau");
  return data;
}

function goToGame(session) {
  sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
  window.location.href = "game.html";
}

btnHost.addEventListener("click", async function () {
  const name = validateName();
  if (!name) return;
  const password = hostPasswordEl.value;
  if (password.length < 4) {
    setMessage("Le mot de passe doit faire au moins 4 caractères.", "error");
    return;
  }
  btnHost.disabled = true;
  setMessage("Création de la partie…");
  try {
    const maxPlayers = parseInt(hostPlayerCountEl && hostPlayerCountEl.value ? hostPlayerCountEl.value : "2", 10) || 2;
    const data = await apiPost("/api/rooms/create", { name: name, password: password, maxPlayers: maxPlayers });
    goToGame({
      roomId: data.roomId,
      token: data.token,
      role: "host",
      name: name,
      playerId: data.playerId,
      maxPlayers: data.maxPlayers || maxPlayers
    });
  } catch (err) {
    setMessage(err.message, "error");
    btnHost.disabled = false;
  }
});

btnJoin.addEventListener("click", async function () {
  const name = validateName();
  if (!name) return;
  const password = joinPasswordEl.value;
  if (password.length < 4) {
    setMessage("Entrez le mot de passe de la partie.", "error");
    return;
  }
  btnJoin.disabled = true;
  setMessage("Connexion à la partie…");
  try {
    const data = await apiPost("/api/rooms/join", { name: name, password: password });
    goToGame({
      roomId: data.roomId,
      token: data.token,
      role: "guest",
      name: name,
      playerId: data.playerId,
      maxPlayers: data.maxPlayers || 2
    });
  } catch (err) {
    setMessage(err.message, "error");
    btnJoin.disabled = false;
  }
});

displayNameEl.addEventListener("change", saveDisplayName);
displayNameEl.value = localStorage.getItem(STORAGE_NAME) || "";
