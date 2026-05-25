/* 3x Cristal — main.js */
function resetGame(shuffleOnly) {
  if (shuffleOnly) {
    const inPlay = [];
    TURN_ORDER.forEach(function (pid) {
      const p = state.players[pid];
      inPlay.push.apply(inPlay, p.hand);
      p.terrain.forEach(function (h) {
        if (h) {
          inPlay.push(h.card);
          if (h.equipment) inPlay.push(h.equipment);
        }
      });
      p.hand = [];
      p.terrain = [null, null, null];
      p.pm = 0;
      p.crystals = 0;
    });
    inPlay.push.apply(inPlay, state.discard);
    inPlay.push.apply(inPlay, state.deck);
    state.deck = shuffleArray(inPlay.length > 0 ? inPlay : FULL_DECK.slice().map(enrichCard));
    state.discard = [];
    state.gameOver = false;
    state.turnNumber = 0;
    state.priorityActionSlot = null;
    winOverlayEl.classList.remove("visible");
    renderAll();
    showToast("Deck remélangé");
  } else {
    setupGame();
  }
}

if (pickCancelEl) pickCancelEl.addEventListener("click", function () {
  clearPickOverlay();
  pendingAttack = null;
  pendingMultiPick = null;
});
deckDisplayEl.addEventListener("click", onDeckClick);
gameBoardEl.addEventListener("click", function (e) {
  if (!pendingObjectCard && !pendingRetreatFromHand) return;
  if (e.target.closest(".hand-row .card-slot")) return;
  if (e.target.closest("#heroTurnStage")) return;
  if (e.target.closest(".terrain-hero-wrap")) return;
  cancelPendingHandAction();
});
btnShuffle.addEventListener("click", function () { resetGame(true); });
btnReset.addEventListener("click", function () { resetGame(false); });
btnNewGame.addEventListener("click", function () {
  if (window.ONLINE && window.ONLINE.isHost) setupGame();
  else if (!window.ONLINE) setupGame();
});

window.addEventListener("resize", function () {
  if (typeof scheduleViewportFit === "function") scheduleViewportFit();
});

(function bootGame() {
  if (typeof isLocalGame === "function" && isLocalGame()) {
    setupGame();
    return;
  }
  var session = null;
  try { session = JSON.parse(sessionStorage.getItem("3xcristal.session") || "null"); } catch (e) {}
  if (session && session.token && typeof initOnlineGame === "function") {
    initOnlineGame();
    return;
  }
  if (window.location.pathname.indexOf("game") >= 0) {
    window.location.href = "/";
    return;
  }
  setupGame();
})();
