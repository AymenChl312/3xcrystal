/* 3x Cristal — state.js */
let pendingPlacement = null;
let targetMode = null;
let pendingObjectCard = null;
let pendingAttack = null;
let pendingRetreatFromHand = null;
let pendingPickMode = null;
let pendingMultiPick = null;
let toastTimer = null;
let state = null;
let heroTurnCollapsed = false;
let heroTurnEngaged = false;

const deckDisplayEl = document.getElementById("deckDisplay");
const discardDisplayEl = document.getElementById("discardDisplay");
const deckCountEl = document.getElementById("deckCount");
const discardCountEl = document.getElementById("discardCount");
const toastEl = document.getElementById("toast");
const btnShuffle = document.getElementById("btnShuffle");
const btnReset = document.getElementById("btnReset");
const phaseIndicatorEl = document.getElementById("phaseIndicator");
const turnBadgeEl = document.getElementById("turnBadge");
const targetBannerEl = document.getElementById("targetBanner");
const gameBoardEl = document.getElementById("gameBoard");
const winOverlayEl = document.getElementById("winOverlay");
const winTitleEl = document.getElementById("winTitle");
const winTextEl = document.getElementById("winText");
const btnNewGame = document.getElementById("btnNewGame");
const pickOverlayEl = document.getElementById("pickOverlay");
const pickTitleEl = document.getElementById("pickTitle");
const pickCardsEl = document.getElementById("pickCards");
const pickSlotBtnsEl = document.getElementById("pickSlotBtns");
const pickPlayerBtnsEl = document.getElementById("pickPlayerBtns");
const pickAmountEl = document.getElementById("pickAmount");
const pickCancelEl = document.getElementById("pickCancel");

function createHeroInstance(card) {
  const def = getCardDefinition(card);
  const pv = def && def.pv ? def.pv : 70;
  heroUidCounter += 1;
  return {
    card: card,
    uid: heroUidCounter,
    currentPv: pv,
    maxPv: pv,
    baseMaxPv: pv,
    stack: null,
    microExtraActionUsed: false,
    fatigue: false,
    guardActive: false,
    protectedByUid: null,
    equipment: null,
    actedThisTurn: false,
    retreat: null,
    lastAttackerUid: null,
    lastAttackerPlayerId: null,
    lastDamageTaken: 0,
    blocageDamage: 0,
    damageReductionBuff: 0,
    invincibleUntilTurn: null,
    reservoirUsedThisTurn: false
  };
}

function isBossHero(hero) {
  const def = getCardDefinition(hero.card);
  return def && def.subtype === "BOSS";
}

function findKaardeRaigl(playerId) {
  const t = state.players[playerId].terrain;
  for (let i = 0; i < t.length; i++) {
    if (!t[i] || t[i].currentPv <= 0) continue;
    const d = getCardDefinition(t[i].card);
    if (d && d.name === "Kaarde Raigl") return t[i];
  }
  return null;
}

function countStarAllies(playerId) {
  let n = 0;
  state.players[playerId].terrain.forEach(function (h) {
    if (!h) return;
    const d = getCardDefinition(h.card);
    if (d && d.type === "Star") n += 1;
  });
  return n;
}

function addCrystal(playerId, amount) {
  if (state.gameOver || amount <= 0) return;
  const p = state.players[playerId];
  p.crystals = Math.min(WIN_CRYSTALS, p.crystals + amount);
  showToast(PLAYER_LABELS[playerId] + " gagne " + amount + " cristal" + (amount > 1 ? "x" : "") + " (" + p.crystals + "/" + WIN_CRYSTALS + ")");
  if (p.crystals >= WIN_CRYSTALS) {
    state.gameOver = true;
    winTitleEl.textContent = "Victoire !";
    winTextEl.textContent = PLAYER_LABELS[playerId] + " remporte la partie avec 3 cristaux.";
    winOverlayEl.classList.add("visible");
  }
}

function awardCrystalsForElimination(victimHero, victimPlayerId, killerPlayerId, killerHero) {
  const def = getCardDefinition(victimHero.card);
  if (def && def.name === "Pion") {
    TURN_ORDER.forEach(function (pid) {
      if (pid !== victimPlayerId) addCrystal(pid, 1);
    });
    return;
  }
  if (!killerPlayerId || killerPlayerId === victimPlayerId) return;
  addCrystal(killerPlayerId, 1);
  if (killerHero) {
    const kd = getCardDefinition(killerHero.card);
    if (kd && kd.name === "Gardien" && killerHero.currentPv > 0) {
      healHero(killerHero, 50);
      showToast("Gardien absorbe 50 PV");
    }
  }
}

function countHeroesOnTerrain(playerId) {
  return state.players[playerId].terrain.filter(function (h) { return h !== null; }).length;
}

function isSoldatCard(card) {
  const def = getCardDefinition(card);
  return !!(def && def.name === "Soldat");
}

function isSoldatHero(hero) {
  return !!(hero && isSoldatCard(hero.card));
}

function getSoldatStackCount(hero) {
  if (!isSoldatHero(hero)) return 1;
  return 1 + (hero.stack ? hero.stack.length : 0);
}

function stackSoldatOnHero(hero, card) {
  const layer = createHeroInstance(card);
  if (!hero.stack) hero.stack = [];
  hero.stack.push({
    card: layer.card,
    uid: layer.uid,
    maxPv: layer.maxPv,
    currentPv: layer.currentPv
  });
  hero.maxPv += layer.maxPv;
  hero.currentPv += layer.currentPv;
}

function isHeroCard(card) {
  const def = getCardDefinition(card);
  return def && def.kind === "hero";
}

function isObjectCard(card) {
  const def = getCardDefinition(card);
  return def && def.kind === "object";
}

function handHasHero(playerId) {
  return state.players[playerId].hand.some(isHeroCard);
}

function isJokerBlocked() {
  return TURN_ORDER.some(function (pid) {
    return state.players[pid].terrain.some(function (h) {
      if (!h) return false;
      const def = getCardDefinition(h.card);
      return def && def.name === "Rapiécé";
    });
  });
}

function canPlaceHero(playerId, card) {
  const def = getCardDefinition(card);
  if (!def || def.kind !== "hero") return false;
  if (def.name === "Joker" && isJokerBlocked()) return false;
  return countHeroesOnTerrain(playerId) < 3;
}

function getPlacementOptions(playerId, placingCard) {
  const t = state.players[playerId].terrain;
  const n = countHeroesOnTerrain(playerId);
  if (n === 0) return [];
  const opts = [];
  if (n === 1) {
    if (t[0] === null) opts.push(0);
    if (t[2] === null) opts.push(2);
  } else if (n === 2) {
    opts.push(0, 2);
  }
  if (placingCard && isSoldatCard(placingCard)) {
    for (let i = 0; i < TERRAIN_SLOTS; i++) {
      if (t[i] && isSoldatHero(t[i]) && opts.indexOf(i) < 0) opts.push(i);
    }
  }
  return opts;
}

function isPlacementShift(playerId, slotIdx) {
  if (countHeroesOnTerrain(playerId) !== 2) return false;
  return state.players[playerId].terrain[slotIdx] !== null;
}

function placementZoneLabel(playerId, slotIdx) {
  const n = countHeroesOnTerrain(playerId);
  if (n === 1) return slotIdx === 0 ? "Gauche" : "Droite";
  return slotIdx === 0 ? "Extr. gauche" : "Extr. droite";
}

function createInitialState() {
  const players = {};
  TURN_ORDER.forEach(function (pid) {
    players[pid] = { hand: [], terrain: [null, null, null], pm: 0, crystals: 0, cuisinierStorage: [] };
  });
  return {
    deck: shuffleArray(FULL_DECK.slice().map(enrichCard)),
    discard: [],
    players: players,
    activePlayer: TURN_ORDER[0],
    phase: "setup",
    actionSlot: 0,
    priorityActionSlot: null,
    turnNumber: 0,
    gameStarted: false,
    gameOver: false,
    defendBonusMultiplier: 1,
    swuriAttackedThisTurn: false
  };
}

function returnAllHandsToDeck() {
  TURN_ORDER.forEach(function (pid) {
    const p = state.players[pid];
    state.deck.push.apply(state.deck, p.hand);
    p.hand = [];
  });
}

function drawCards(playerId, n) {
  const p = state.players[playerId];
  for (let i = 0; i < n; i++) {
    if (state.deck.length === 0) break;
    p.hand.push(state.deck.pop());
  }
}

function runMulliganLoop() {
  returnAllHandsToDeck();
  state.deck = shuffleArray(state.deck);
  TURN_ORDER.forEach(function (pid) { drawCards(pid, 3); });
  return TURN_ORDER.every(handHasHero);
}

function setupGame() {
  heroUidCounter = 0;
  pendingPlacement = null;
  targetMode = null;
  pendingObjectCard = null;
  pendingAttack = null;
  pendingRetreatFromHand = null;
  winOverlayEl.classList.remove("visible");
  state = createInitialState();
  while (!runMulliganLoop()) {}
  state.gameStarted = true;
  state.activePlayer = TURN_ORDER[0];
  state.phase = "draw";
  state.actionSlot = 0;
  beginDrawPhase();
  renderAll();
  showToast("Partie démarrée — tour de " + PLAYER_LABELS[TURN_ORDER[0]]);
}

