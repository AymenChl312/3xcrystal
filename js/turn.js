/* 3x Cristal — turn.js */
let autoDrawTimer = null;

function cancelAutoDraw() {
  if (autoDrawTimer) {
    clearTimeout(autoDrawTimer);
    autoDrawTimer = null;
  }
}

function performDrawSequence() {
  if (!state || state.gameOver || state.phase !== "draw") return;
  if (!drawFromDeck()) {
    showToast("Pioche vide", true);
    beginActionPhase();
    return;
  }
  renderAll();
  if (typeof playDrawAnimation === "function") playDrawAnimation(state.activePlayer);
  const hasShowbizz = state.players[state.activePlayer].terrain.some(function (h) {
    if (!h) return false;
    const d = getCardDefinition(h.card);
    return d && d.name === "Showbizz";
  });
  let extraDraws = 0;
  if (hasShowbizz) extraDraws = countStarAlliesForDraw(state.activePlayer);
  const finish = function () {
    if (extraDraws > 0) {
      for (let i = 0; i < extraDraws; i++) {
        if (!drawFromDeck()) break;
      }
      renderAll();
      if (typeof playDrawAnimation === "function") playDrawAnimation(state.activePlayer);
      showToast("Showbizz : +" + extraDraws + " pioche" + (extraDraws > 1 ? "s" : "") + " (Star)");
    } else {
      showToast("Carte piochée");
    }
    beginActionPhase();
  };
  setTimeout(finish, 480);
}

function onDeckClick() {
  if (!state || state.gameOver || state.phase !== "draw") return;
  cancelAutoDraw();
  performDrawSequence();
}

function beginActionPhase() {
  state.phase = "actions";
  state.actionSlot = state.priorityActionSlot !== null ? state.priorityActionSlot : 0;
  state.priorityActionSlot = null;
  state.placementUsedThisTurn = false;
  pendingPlacement = null;
  state.turnPlacementOpen = canPlaceThisTurn();
  resetHeroTurnUI();
  advanceToNextActionHero(true);
}

function restartActionOrderFromStart() {
  state.actionSlot = 0;
  advanceToNextActionHero(false);
}

function advanceToNextActionHero(isTurnStart) {
  clearTargetMode();
  pendingRetreatFromHand = null;
  while (state.actionSlot < TERRAIN_SLOTS) {
    const hero = getHeroAtSlot(state.activePlayer, state.actionSlot);
    if (!hero) {
      state.actionSlot += 1;
      continue;
    }
    if (hero.fatigue) {
      hero.fatigue = false;
      gameLog(hero.card.def.name + " est fatigué — son action est ignorée.");
      state.actionSlot += 1;
      continue;
    }
    if (hero.actedThisTurn) {
      state.actionSlot += 1;
      continue;
    }
    resetHeroTurnUI();
    if (isTurnStart && state.turnPlacementOpen) {
      gameLog(PLAYER_LABELS[state.activePlayer] + " — vous pouvez placer un héros depuis votre main (facultatif), puis cliquer " + hero.card.def.name + " sur le terrain pour jouer.");
    } else {
      gameLog(hero.card.def.name + " — choisissez attaque, défense, objet ou retraite.");
    }
    renderAll();
    return;
  }
  if (state.turnPlacementOpen && canPlaceThisTurn()) {
    state.actionSlot = 0;
    resetHeroTurnUI();
    gameLog(PLAYER_LABELS[state.activePlayer] + " — placez un héros depuis votre main (facultatif), ou cliquez « Passer » sous le terrain.");
    renderAll();
    return;
  }
  endPlayerTurn();
}

function skipOptionalPlacement() {
  if (!state.turnPlacementOpen) return;
  state.turnPlacementOpen = false;
  pendingPlacement = null;
  gameLog("Placement ignoré.");
  if (countHeroesOnTerrain(state.activePlayer) === 0) {
    endPlayerTurn();
  } else {
    restartActionOrderFromStart();
  }
}

function activePlayerState() {
  return state.players[state.activePlayer];
}

function drawFromDeck() {
  if (state.deck.length === 0) {
    showToast("Pioche vide", true);
    return false;
  }
  activePlayerState().hand.push(state.deck.pop());
  return true;
}

function resolveRetreatsForPlayer(playerId) {
  const t = state.players[playerId].terrain;
  for (let slot = 0; slot < t.length; slot++) {
    const hero = t[slot];
    if (!hero || !hero.retreat) continue;
    if (state.turnNumber < hero.retreat.surviveUntil) continue;
    if (hero.currentPv <= 0) {
      hero.retreat = null;
      continue;
    }
    const backupCard = hero.retreat.backupCard;
    const def = getCardDefinition(hero.card);
    hero.currentPv = hero.maxPv;
    state.players[playerId].hand.push(hero.card);
    if (hero.equipment) {
      state.players[playerId].hand.push(hero.equipment);
      hero.equipment = null;
    }
    t[slot] = createHeroInstance(backupCard);
    showToast((def ? def.name : "Héros") + " revient en main — " + backupCard.def.name + " entre en jeu");
    state.priorityActionSlot = slot;
  }
}

function beginDrawPhase() {
  if (state.gameOver) return;
  state.phase = "draw";
  state.actionSlot = 0;
  state.placementUsedThisTurn = false;
  state.turnPlacementOpen = false;
  clearTargetMode();
  pendingPlacement = null;
  pendingRetreatFromHand = null;
  resolveRetreatsForPlayer(state.activePlayer);
  TURN_ORDER.forEach(function (pid) {
    state.players[pid].terrain.forEach(function (h) {
      if (h) {
        h.actedThisTurn = false;
        h.reservoirUsedThisTurn = false;
        h.protectedByUid = null;
        h.guardActive = false;
        h.damageReductionBuff = 0;
        h.microExtraActionUsed = false;
        h.attacksThisTurn = 0;
        h.tripleOnlyAttacks = undefined;
      }
    });
  });
  syncAllTerrainPassives();
  showToast("Pioche…");
  gameLog("Phase de pioche — " + PLAYER_LABELS[state.activePlayer] + ".");
  renderAll();
  cancelAutoDraw();
  autoDrawTimer = setTimeout(performDrawSequence, 520);
}

function canPlaceThisTurn() {
  const pid = state.activePlayer;
  if (state.placementUsedThisTurn) return false;
  if (countHeroesOnTerrain(pid) >= 3) return false;
  return activePlayerState().hand.some(function (c) { return canPlaceHero(pid, c); });
}

function canPlaceFromHandNow() {
  return state.phase === "actions" && state.turnPlacementOpen && canPlaceThisTurn();
}

function advanceToActionsPhase() {
  beginActionPhase();
}

function advanceToPlacePhase() {
  beginActionPhase();
}

function skipPlacePhase() {
  skipOptionalPlacement();
}

function getHeroAtSlot(playerId, slot) {
  return state.players[playerId].terrain[slot];
}

function findHeroByUid(uid) {
  for (let pi = 0; pi < TURN_ORDER.length; pi++) {
    const pid = TURN_ORDER[pi];
    const t = state.players[pid].terrain;
    for (let si = 0; si < t.length; si++) {
      if (t[si] && t[si].uid === uid) return { hero: t[si], playerId: pid, slot: si };
    }
  }
  return null;
}

function getHeroPlayerId(hero) {
  const found = findHeroByUid(hero.uid);
  return found ? found.playerId : null;
}

function processActionSlot() {
  advanceToNextActionHero(false);
}

function currentActionHero() {
  return getHeroAtSlot(state.activePlayer, state.actionSlot);
}

function canUseHandActions() {
  const hero = currentActionHero();
  return state.phase === "actions" && !state.gameOver && hero && !hero.actedThisTurn;
}

function canAnnounceRetreatFromHand() {
  const hero = currentActionHero();
  return canUseHandActions() && hero && !hero.retreat && activePlayerState().hand.some(isHeroCard);
}

function cancelPendingHandAction() {
  let cancelled = false;
  if (pendingObjectCard) {
    pendingObjectCard = null;
    clearTargetMode();
    cancelled = true;
  }
  if (pendingRetreatFromHand) {
    pendingRetreatFromHand = null;
    cancelled = true;
  }
  if (cancelled) {
    showToast("Action annulée");
    renderAll();
  }
}

