/* 3x Cristal — animations.js */
const heroFxMap = {};
let fxLayerEl = null;

function ensureFxLayer() {
  if (!fxLayerEl) {
    fxLayerEl = document.createElement("div");
    fxLayerEl.id = "fxLayer";
    document.body.appendChild(fxLayerEl);
  }
  return fxLayerEl;
}

function queueHeroFx(heroUid, fxClass, durationMs) {
  if (!heroUid || !fxClass) return;
  heroFxMap[heroUid] = { cls: fxClass, until: Date.now() + (durationMs || 600) };
}

function queueAttackFx(sourceUid, targetUid) {
  queueHeroFx(sourceUid, "fx-attack-out", 520);
  queueHeroFx(targetUid, "fx-attack-in", 520);
}

function getZoneHandRect(playerId) {
  const displayZone = typeof toDisplayZone === "function" ? toDisplayZone(playerId) : playerId;
  const zone = document.getElementById("zone-" + displayZone);
  if (!zone) return null;
  const hand = zone.querySelector(".hand-row");
  if (!hand) return null;
  const cards = hand.querySelectorAll(".card-slot:not(.hand-card-hidden)");
  if (cards.length) return cards[cards.length - 1].getBoundingClientRect();
  return hand.getBoundingClientRect();
}

function animateFlyingCard(startRect, endRect, card, durationMs) {
  if (!startRect || !endRect) return;
  const layer = ensureFxLayer();
  const el = document.createElement("div");
  el.className = "fx-flying-card card-slot card-face";
  applySpriteToElement(el, card || DECK_BACK);
  const sx = startRect.left + startRect.width / 2;
  const sy = startRect.top + startRect.height / 2;
  const ex = endRect.left + endRect.width / 2;
  const ey = endRect.top + endRect.height / 2;
  el.style.left = sx + "px";
  el.style.top = sy + "px";
  el.style.setProperty("--fx-dx", (ex - sx) + "px");
  el.style.setProperty("--fx-dy", (ey - sy) + "px");
  layer.appendChild(el);
  requestAnimationFrame(function () {
    requestAnimationFrame(function () { el.classList.add("fx-fly-active"); });
  });
  setTimeout(function () { el.remove(); }, durationMs || 620);
}

function playDrawAnimation(playerId) {
  const deckEl = document.getElementById("deckDisplay");
  const handRect = getZoneHandRect(playerId);
  if (!deckEl || !handRect) return;
  animateFlyingCard(deckEl.getBoundingClientRect(), handRect, DECK_BACK, 620);
}

function playDiscardFlyForHero(heroUid) {
  const wrap = document.querySelector('.terrain-hero-wrap[data-hero-uid="' + heroUid + '"]');
  const discardEl = document.getElementById("discardDisplay");
  if (!wrap || !discardEl) return;
  const cardEl = wrap.querySelector(".terrain-card");
  if (!cardEl) return;
  const cardId = cardEl.dataset.cardId;
  let card = null;
  if (cardId && state) {
    TURN_ORDER.forEach(function (pid) {
      if (card) return;
      state.players[pid].terrain.forEach(function (h) {
        if (h && String(h.card.id) === cardId) card = h.card;
      });
    });
  }
  animateFlyingCard(wrap.getBoundingClientRect(), discardEl.getBoundingClientRect(), card, 580);
}

function applyPostRenderFx() {
  const now = Date.now();
  Object.keys(heroFxMap).forEach(function (uid) {
    const fx = heroFxMap[uid];
    if (!fx || fx.until < now) {
      delete heroFxMap[uid];
      return;
    }
    const wrap = document.querySelector('.terrain-hero-wrap[data-hero-uid="' + uid + '"]');
    if (!wrap) return;
    wrap.classList.add(fx.cls);
    const remaining = fx.until - now;
    setTimeout(function () {
      wrap.classList.remove(fx.cls);
      if (heroFxMap[uid] && heroFxMap[uid].until <= Date.now()) delete heroFxMap[uid];
    }, remaining);
  });
}
