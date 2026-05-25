/* 3x Cristal — game log */
const gameLogEntries = [];
const GAME_LOG_MAX = 40;

function renderGameLog() {
  const panel = document.getElementById("gameLogPanel");
  if (!panel) return;
  panel.innerHTML = "";
  gameLogEntries.forEach(function (entry) {
    const line = document.createElement("div");
    line.className = "game-log-entry game-log-" + (entry.kind || "info");
    const time = document.createElement("span");
    time.className = "game-log-time";
    time.textContent = entry.time;
    const text = document.createElement("span");
    text.className = "game-log-text";
    text.textContent = entry.text;
    line.appendChild(time);
    line.appendChild(text);
    panel.appendChild(line);
  });
}

function gameLog(text, kind) {
  if (!text) return;
  const now = new Date();
  const time = now.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
  gameLogEntries.unshift({ text: text, kind: kind || "info", time: time });
  if (gameLogEntries.length > GAME_LOG_MAX) gameLogEntries.length = GAME_LOG_MAX;
  renderGameLog();
}

function showToast(msg, warn) {
  gameLog(msg, warn ? "warn" : "info");
  if (!toastEl) return;
  toastEl.textContent = msg;
  toastEl.classList.toggle("warn", !!warn);
  toastEl.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(function () { toastEl.classList.remove("show"); }, 2800);
}

function collapseHeroTurnForBoard(hint) {
  heroTurnCollapsed = true;
  hideCardPreview();
  document.body.classList.remove("hero-turn-active");
  if (hint) gameLog(hint);
  renderHeroActionBanner();
  renderAll();
}

function expandHeroTurnBoard() {
  heroTurnCollapsed = false;
  clearHeroActionBanner();
  renderAll();
}

function renderHeroActionBanner() {
  let banner = document.getElementById("heroActionBanner");
  if (!heroTurnCollapsed) {
    if (banner) banner.remove();
    return;
  }
  if (!banner) {
    banner = document.createElement("div");
    banner.id = "heroActionBanner";
    banner.className = "hero-action-banner";
    document.body.appendChild(banner);
  }
  let label = "Choisissez une cible sur le plateau";
  if (targetMode && targetBannerEl && targetBannerEl.textContent) label = targetBannerEl.textContent;
  else if (pendingObjectCard) label = "Objet — choisissez une cible ou un allié";
  else if (pendingRetreatFromHand) label = "Retraite — cliquez sur le héros actif";
  else if (pendingPlacement) label = "Placement — choisissez un emplacement";
  banner.innerHTML = "";
  const text = document.createElement("span");
  text.textContent = label;
  const back = document.createElement("button");
  back.type = "button";
  back.textContent = "Voir la carte";
  back.addEventListener("click", expandHeroTurnBoard);
  banner.appendChild(text);
  banner.appendChild(back);
}

function clearHeroActionBanner() {
  const banner = document.getElementById("heroActionBanner");
  if (banner) banner.remove();
}

function resetHeroTurnUI() {
  heroTurnCollapsed = false;
  heroTurnEngaged = false;
  clearHeroActionBanner();
}
