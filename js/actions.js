/* 3x Cristal — actions.js */
function confirmRetreatBackup(card) {
  const hero = currentActionHero();
  if (!hero || !card) return;
  const pid = state.activePlayer;
  const hand = state.players[pid].hand;
  const idx = hand.findIndex(function (c) { return c.id === card.id; });
  if (idx === -1) return;
  if (!isHeroCard(card)) {
    showToast("Choisissez un héros", true);
    return;
  }
  const backup = hand.splice(idx, 1)[0];
  hero.retreat = {
    backupCard: backup,
    surviveUntil: state.turnNumber + retreatSurviveTurns()
  };
  pendingRetreatFromHand = null;
  showToast(hero.card.def.name + " annonce sa retraite — " + backup.def.name + " en réserve");
  renderAll();
}

function actionDefend() {
  const hero = currentActionHero();
  if (!hero || hero.actedThisTurn) return;
  if (typeof noteTripleTrefleAction === "function") noteTripleTrefleAction(hero, "defend");
  const def = getCardDefinition(hero.card);
  let bonus = def && def.name === "Mett Et Au" ? 20 : 10;
  bonus *= state.defendBonusMultiplier || 1;
  addPm(state.activePlayer, bonus);
  gameLog(hero.card.def.name + " défend et gagne +" + bonus + "% PM.");
  finishHeroAction();
}

function actionHeroObject() {
  if (!canUseHandActions()) return;
  const hero = currentActionHero();
  if (hero && typeof noteTripleTrefleAction === "function") noteTripleTrefleAction(hero, "object");
  const objects = activePlayerState().hand.filter(isObjectCard);
  if (!objects.length) {
    gameLog("Aucun objet en main.", "warn");
    return;
  }
  collapseHeroTurnForBoard("Objet — choisissez une carte objet dans la liste.");
  openPickCards("Objet à utiliser", objects, function (card) {
    startObjectUse(card);
  });
}

function actionHeroRetreat() {
  if (!canAnnounceRetreatFromHand()) return;
  const hero = currentActionHero();
  if (typeof noteTripleTrefleAction === "function") noteTripleTrefleAction(hero, "retreat");
  collapseHeroTurnForBoard("Retraite — choisissez le héros remplaçant en main.");
  const heroes = activePlayerState().hand.filter(isHeroCard);
  openPickCards("Retraite — héros remplaçant pour " + hero.card.def.name, heroes, function (card) {
    pendingObjectCard = null;
    clearTargetMode();
    pendingRetreatFromHand = card;
    gameLog("Retraite annoncée : cliquez sur " + hero.card.def.name + " pour valider avec " + card.def.name + ".");
    renderAll();
  });
}

function isPionHero(hero) {
  const def = getCardDefinition(hero.card);
  return !!(def && def.name === "Pion");
}

function canUsePionReservoir(hero) {
  if (!hero || !isPionHero(hero) || hero.reservoirUsedThisTurn || hero.actedThisTurn) return false;
  const pid = state.activePlayer;
  return state.players[pid].terrain.some(function (h) {
    return h && h.uid !== hero.uid && getDamageMarkers(h) > 0;
  });
}

function actionPionReservoir() {
  const pion = currentActionHero();
  if (!canUsePionReservoir(pion)) return;
  collapseHeroTurnForBoard("Réservoir — choisissez un allié endommagé.");
  startTargetMode("ally", function (target) {
    if (target.hero.uid === pion.uid) {
      showToast("Choisissez un autre allié endommagé", true);
      return;
    }
    const maxTransfer = getDamageMarkers(target.hero);
    if (maxTransfer <= 0) {
      showToast("Cet allié n'a aucun marqueur de dégâts", true);
      return;
    }
    clearTargetMode();
    const allyName = target.hero.card.def.name;
    openPickAmount(
      "Réservoir — marqueurs à prendre sur " + allyName + " (max " + maxTransfer + ")",
      maxTransfer,
      function (amount) {
        const moved = transferDamageMarkers(target.hero, pion, amount);
        if (moved <= 0) {
          showToast("Transfert annulé", true);
          renderAll();
          return;
        }
        pion.reservoirUsedThisTurn = true;
        showToast("Réservoir : " + moved + " marqueur" + (moved > 1 ? "s" : "") + " transféré" + (moved > 1 ? "s" : ""));
        if (pion.currentPv <= 0 && !trySurviveFatal(pion)) {
          eliminateHero(pion, state.activePlayer, null, null);
          processActionSlot();
        } else {
          renderAll();
        }
      }
    );
  });
  targetBannerEl.textContent = "Réservoir — choisissez un allié endommagé";
}

function attackNeedsPlayerPick(effect) {
  return /tous les héros d'un joueur adverse/i.test(effect) ||
    /tous les héros d'un adversaire/i.test(effect) ||
    /Pluie Torrentielle/i.test(effect) ||
    /Dédale d'Épée/i.test(effect) ||
    /Grand Rugissement/i.test(effect) ||
    /Volez une carte/i.test(effect) ||
    /Volez 10% de PM/i.test(effect) ||
    /Réduit les PM/i.test(effect) ||
    /Jet d'épées/i.test(effect) ||
    /Vol d'Affaire/i.test(effect) ||
    /équipements placés d'un joueur/i.test(effect) ||
    /Drama/i.test(effect) ||
    (/Choisissez un joueur/i.test(effect) && /main/i.test(effect)) ||
    (/tous les héros d'un joueur/i.test(effect) && /Fatigue/i.test(effect));
}

function attackPlayerPickIncludeSelf(effect) {
  return (/Choisissez un joueur/i.test(effect) && /main/i.test(effect)) ||
    (/tous les héros d'un joueur/i.test(effect) && /Fatigue/i.test(effect));
}

function resolveAttackOnPlayer(targetPlayerId, hero, atk, cost, effect) {
  const e = effect;
  const ap = state.activePlayer;
  function finishPlayerAttack() {
    if (typeof noteTripleTrefleAction === "function") noteTripleTrefleAction(hero, "attack");
    pendingAttack = null;
    finishHeroAction();
  }
  if (/Grand Rugissement/i.test(e)) {
    if (!spendPm(ap, cost)) return;
    state.players[targetPlayerId].hand.forEach(function (c) { state.discard.push(c); });
    state.players[targetPlayerId].hand = [];
    showToast("Main de " + PLAYER_LABELS[targetPlayerId] + " défaussée");
    finishPlayerAttack();
    return;
  }
  if (/Volez 10% de PM/i.test(e)) {
    if (!spendPm(ap, cost)) return;
    const stolen = Math.max(1, Math.round(state.players[targetPlayerId].pm * 0.1));
    state.players[targetPlayerId].pm = Math.max(0, state.players[targetPlayerId].pm - stolen);
    addPm(ap, stolen);
    finishPlayerAttack();
    return;
  }
  if (/Réduit les PM/i.test(e)) {
    if (!spendPm(ap, cost)) return;
    state.players[targetPlayerId].pm = 0;
    finishPlayerAttack();
    return;
  }
  if (/Volez une carte/i.test(e)) {
    if (!spendPm(ap, cost)) return;
    const th = state.players[targetPlayerId].hand;
    if (th.length) {
      const stolen = th.splice(Math.floor(Math.random() * th.length), 1)[0];
      state.players[ap].hand.push(stolen);
      showToast("Carte volée");
    }
    finishPlayerAttack();
    return;
  }
  if (/Choisissez un joueur/i.test(e) && /main/i.test(e)) {
    if (!spendPm(ap, cost)) return;
    const names = state.players[targetPlayerId].hand.map(function (c) {
      const d = getCardDefinition(c);
      return d && d.name ? d.name : "?";
    }).join(", ") || "vide";
    showToast("Vision (secret) — " + PLAYER_LABELS[targetPlayerId] + " : " + names);
    gameLog("Vision utilisée sur " + PLAYER_LABELS[targetPlayerId] + " (main visible au joueur actif uniquement).");
    finishPlayerAttack();
    return;
  }
  if (/Vol d'Affaire/i.test(e)) {
    if (!spendPm(ap, cost)) return;
    const objs = state.players[targetPlayerId].hand.filter(isObjectCard);
    if (!objs.length) {
      showToast("Aucun objet en main — effet annulé (PM perdus)", true);
      finishPlayerAttack();
      return;
    }
    pendingAttack = null;
    openPickCards(
      PLAYER_LABELS[targetPlayerId] + " — choisissez un objet à donner à " + PLAYER_LABELS[ap],
      objs,
      function (card) {
        const th = state.players[targetPlayerId].hand;
        const idx = th.findIndex(function (c) { return c.id === card.id; });
        if (idx >= 0) th.splice(idx, 1);
        state.players[ap].hand.push(card);
        showToast(card.def.name + " remis à " + PLAYER_LABELS[ap]);
        if (typeof noteTripleTrefleAction === "function") noteTripleTrefleAction(hero, "attack");
        finishHeroAction();
      }
    );
    return;
  }
  if (/Drama/i.test(e) || /équipements placés d'un joueur/i.test(e)) {
    if (!spendPm(ap, cost)) return;
    let stolen = 0;
    state.players[targetPlayerId].terrain.forEach(function (h) {
      if (!h || !h.equipment) return;
      state.players[ap].hand.push(h.equipment);
      h.equipment = null;
      stolen += 1;
    });
    showToast(stolen ? stolen + " équipement(s) volé(s)" : "Aucun équipement sur ce joueur", stolen ? false : true);
    finishPlayerAttack();
    return;
  }
  if (/tous les héros d'un joueur/i.test(e) && /Fatigue/i.test(e)) {
    if (!spendPm(ap, cost)) return;
    forEachHeroOfPlayer(targetPlayerId, function (h) { applyFatigueToHero(h); });
    showToast("Fatigue sur " + PLAYER_LABELS[targetPlayerId]);
    finishPlayerAttack();
    return;
  }
  pendingAttack.playerTarget = targetPlayerId;
  finishPendingAttack(null);
}

function actionSelectAttack(attackIndex) {
  const hero = currentActionHero();
  if (!hero) return;
  const def = getCardDefinition(hero.card);
  if (!def || !def.attacks || !def.attacks[attackIndex]) return;
  const atk = def.attacks[attackIndex];
  const cost = getEffectiveAttackCost(hero, atk);
  if (state.players[state.activePlayer].pm < cost) {
    gameLog("PM insuffisants pour " + atk.name + ".", "warn");
    return;
  }
  collapseHeroTurnForBoard(atk.name + " (" + formatPmCost(cost) + ") — " + atk.effect);
  pendingAttack = { hero: hero, attack: atk, cost: cost, attackIndex: attackIndex };
  routeAttackSelection(hero, atk, cost);
}

function executeAttack(target) {
  finishPendingAttack(target);
}

function startObjectUse(card) {
  if (!canUseHandActions()) return;
  pendingRetreatFromHand = null;
  pendingObjectCard = card;
  const def = getCardDefinition(card);
  if (/Cherchez une carte de type/i.test(def.effect)) {
    const hand = activePlayerState().hand;
    const idx = hand.findIndex(function (c) { return c.id === card.id; });
    if (idx === -1) return;
    hand.splice(idx, 1);
    resolveObjectEffect(def.effect, card, null, state.activePlayer, null, function onDone() {
      state.discard.push(card);
      pendingObjectCard = null;
      finishHeroAction();
    });
    return;
  }
  if (def.category === "Consommable" && isGlobalObjectEffect(def.effect)) {
    const hand = activePlayerState().hand;
    const idx = hand.findIndex(function (c) { return c.id === card.id; });
    if (idx === -1) return;
    hand.splice(idx, 1);
    resolveObjectEffect(def.effect, card, null, state.activePlayer, null);
    state.discard.push(card);
    if (typeof storeConsumableForCuisinier === "function") {
      storeConsumableForCuisinier(state.activePlayer, card);
    }
    pendingObjectCard = null;
    showToast(def.name + " utilisé");
    finishHeroAction();
    return;
  }
  if (def.name === "Contrat") {
    collapseHeroTurnForBoard("Contrat — choisissez deux héros.");
    startTargetMode("any", function (t1) {
      startTargetMode("any", function (t2) {
        if (!pendingObjectCard) return;
        const h = activePlayerState().hand;
        const i = h.findIndex(function (c) { return c.id === card.id; });
        if (i >= 0) h.splice(i, 1);
        exchangeDamageMarkers(t1.hero, t2.hero);
        state.discard.push(card);
        pendingObjectCard = null;
        clearTargetMode();
        showToast("Contrat — marqueurs de dégâts échangés");
        finishHeroAction();
      });
      targetBannerEl.textContent = "Contrat — 2e héros";
    });
    targetBannerEl.textContent = "Contrat — porteur (1er héros)";
    return;
  }
  if (def.name === "Menthe Froide") {
    const pool = state.discard.filter(isHeroCard);
    if (!pool.length) { showToast("Aucun héros en défausse", true); return; }
    openPickCards("Menthe Froide — héros en défausse", pool, function (picked) {
      const hand = activePlayerState().hand;
      const idx = hand.findIndex(function (c) { return c.id === card.id; });
      if (idx >= 0) hand.splice(idx, 1);
      const di = state.discard.findIndex(function (c) { return c.id === picked.id; });
      if (di >= 0) state.discard.splice(di, 1);
      hand.push(picked);
      state.discard.push(card);
      pendingObjectCard = null;
      showToast(picked.def.name + " récupéré");
      finishHeroAction();
    });
    return;
  }
  startTargetMode("ally", executeObject);
  gameLog("Objet " + def.name + " — choisissez un héros allié sur le plateau.");
}

function executeObject(target) {
  if (!pendingObjectCard) return;
  const card = pendingObjectCard;
  const def = getCardDefinition(card);
  const hand = activePlayerState().hand;
  const idx = hand.findIndex(function (c) { return c.id === card.id; });
  if (idx === -1) { clearTargetMode(); pendingObjectCard = null; return; }
  if (typeof canUseObjectOnSlot === "function" && !canUseObjectOnSlot(target.slot)) {
    showToast("À la Loyal — objets interdits sur cette position", true);
    clearTargetMode();
    pendingObjectCard = null;
    return;
  }
  const bobertKeep = !!state.bobertNoDiscard;
  if (def.category === "Équipement") {
    if (target.hero.equipment) {
      showToast("Équipement déjà présent", true);
      clearTargetMode();
      pendingObjectCard = null;
      state.bobertNoDiscard = false;
      return;
    }
    hand.splice(idx, 1);
    target.hero.equipment = card;
    syncHeroPassiveStats(target.hero);
    showToast(def.name + " équipé sur " + target.hero.card.def.name);
  } else {
    if (!bobertKeep) hand.splice(idx, 1);
    resolveObjectEffect(def.effect, card, target.hero, target.playerId, target.slot);
    if (!bobertKeep) {
      state.discard.push(card);
      if (def.category === "Consommable" && typeof storeConsumableForCuisinier === "function") {
        storeConsumableForCuisinier(state.activePlayer, card);
      }
    }
    showToast(def.name + " utilisé" + (bobertKeep ? " (conservé en main)" : ""));
  }
  state.bobertNoDiscard = false;
  pendingObjectCard = null;
  clearTargetMode();
  finishHeroAction();
}

function clearTargetMode() {
  targetMode = null;
  targetBannerEl.classList.remove("visible");
  targetBannerEl.textContent = "";
  renderHeroActionBanner();
}

function clearAllPendingModes() {
  clearTargetMode();
  clearPickOverlay();
  pendingAttack = null;
  pendingMultiPick = null;
}

function startTargetMode(kind, callback) {
  targetMode = { kind: kind, callback: callback };
  const labels = { enemy: "Choisissez un héros adverse", ally: "Choisissez un héros allié", any: "Choisissez une cible" };
  targetBannerEl.textContent = labels[kind] || "Choisissez une cible";
  targetBannerEl.classList.add("visible");
  renderHeroActionBanner();
  renderAll();
}

function onTargetClick(playerId, slot) {
  if (!targetMode) return;
  const hero = getHeroAtSlot(playerId, slot);
  if (!hero) return;
  const isEnemy = playerId !== state.activePlayer;
  if (targetMode.kind === "enemy" && !isEnemy) return;
  if (targetMode.kind === "ally" && isEnemy) return;
  if (pendingObjectCard && typeof canUseObjectOnSlot === "function" && !canUseObjectOnSlot(slot)) {
    showToast("À la Loyal — objets interdits sur cette position", true);
    return;
  }
  if (targetMode.kind === "enemy" && typeof contracteurBlocksAttackTarget === "function") {
    if (contracteurBlocksAttackTarget(state.activePlayer, state.actionSlot, hero, playerId, slot)) {
      showToast("Signature Maudite — Contracteur intouchable", true);
      return;
    }
  }
  targetMode.callback({ hero: hero, playerId: playerId, slot: slot });
}

function beginPlacement(card) {
  if (!canPlaceFromHandNow()) return;
  const pid = state.activePlayer;
  if (!canPlaceHero(pid, card)) {
    const def = getCardDefinition(card);
    if (def && def.name === "Joker" && isJokerBlocked()) showToast("Anti-Triche : Joker interdit", true);
    return;
  }
  const n = countHeroesOnTerrain(pid);
  if (n === 0) {
    placeHeroAtSlot(card, 1);
    return;
  }
  pendingPlacement = card;
  const def = getCardDefinition(card);
  if (def && def.name === "Soldat" && n >= 1) {
    showToast("Cliquez un emplacement libre ou un Soldat allié pour empiler");
  } else {
    showToast(n === 1 ? "Cliquez à gauche ou à droite" : "Cliquez l'extrémité gauche ou droite");
  }
  renderAll();
}

function placeHeroAtSlot(card, slotIdx) {
  const pid = state.activePlayer;
  const hand = state.players[pid].hand;
  const idx = hand.findIndex(function (c) { return c.id === card.id; });
  if (idx === -1) return;
  const t = state.players[pid].terrain;
  const n = countHeroesOnTerrain(pid);
  const cardRef = hand.splice(idx, 1)[0];
  const existing = t[slotIdx];

  if (existing && isSoldatCard(cardRef) && isSoldatHero(existing)) {
    stackSoldatOnHero(existing, cardRef);
  } else if (t[slotIdx] === null) {
    t[slotIdx] = createHeroInstance(cardRef);
  } else if (n === 2 && isPlacementShift(pid, slotIdx)) {
    const newHero = createHeroInstance(cardRef);
    if (slotIdx === 0) {
      state.players[pid].terrain = [newHero, t[0], t[1]];
    } else if (slotIdx === 2) {
      state.players[pid].terrain = [t[1], t[2], newHero];
    } else {
      hand.push(cardRef);
      showToast("Emplacement occupé", true);
      return;
    }
  } else {
    hand.push(cardRef);
    showToast("Emplacement occupé", true);
    return;
  }
  pendingPlacement = null;
  state.placementUsedThisTurn = true;
  state.turnPlacementOpen = false;
  const placedName = cardRef.def ? cardRef.def.name : "Héros";
  if (existing && isSoldatHero(existing)) {
    gameLog(placedName + " empilé sur Soldat (" + getSoldatStackCount(existing) + " Soldats, " + existing.currentPv + "/" + existing.maxPv + " PV).");
  } else {
    gameLog(placedName + " entre en jeu (" + placementZoneLabel(pid, slotIdx) + ").");
  }
  renderAll();
  if (state.phase === "actions") {
    syncAllTerrainPassives();
    const placedDef = getCardDefinition(cardRef);
    if (placedDef && placedDef.name === "Reine" && typeof triggerReineEntry === "function") {
      triggerReineEntry(pid);
    } else {
      restartActionOrderFromStart();
    }
  }
}

function onHeroBoardClick(playerId, slotIdx) {
  if (targetMode) {
    onTargetClick(playerId, slotIdx);
    return;
  }
  if (pendingRetreatFromHand && state.phase === "actions" && state.activePlayer === playerId && state.actionSlot === slotIdx) {
    confirmRetreatBackup(pendingRetreatFromHand);
    return;
  }
  if (state.phase !== "actions" || state.activePlayer !== playerId) return;
  if (slotIdx !== state.actionSlot) {
    gameLog("Ce héros jouera plus tard — c'est le tour de l'emplacement " + (state.actionSlot + 1) + ".", "warn");
    return;
  }
  const hero = getHeroAtSlot(playerId, slotIdx);
  if (!hero || hero.actedThisTurn) return;
  heroTurnEngaged = true;
  heroTurnCollapsed = false;
  gameLog(hero.card.def.name + " — panneau d'actions ouvert.");
  renderAll();
}

