/* 3x Cristal — combat.js */
function finishHeroAction() {
  const hero = currentActionHero();
  if (hero) {
    if (getEquipmentName(hero) === "Micro" && !hero.microExtraActionUsed) {
      hero.microExtraActionUsed = true;
      resetHeroTurnUI();
      gameLog(hero.card.def.name + " — Micro : une 2e action est possible.");
      renderAll();
      return;
    }
    if (typeof canTripleTrefleContinue === "function" && canTripleTrefleContinue(hero)) {
      resetHeroTurnUI();
      gameLog(hero.card.def.name + " — Triple Entente : attaque " + hero.attacksThisTurn + "/3.");
      renderAll();
      return;
    }
    hero.actedThisTurn = true;
  }
  state.turnPlacementOpen = false;
  resetHeroTurnUI();
  state.actionSlot += 1;
  processActionSlot();
}

function endPlayerTurn() {
  if (state.gameOver) return;
  const leaving = state.activePlayer;
  forEachHeroOfPlayer(leaving, function (h, pid, slot) {
    const d = getCardDefinition(h.card);
    if (d && d.name === "MousTach") {
      const t = state.players[pid].terrain;
      if (slot > 0 && t[slot - 1]) healHero(t[slot - 1], 10);
      if (slot < 2 && t[slot + 1]) healHero(t[slot + 1], 10);
    }
    if (d && d.name === "Arrazi") {
      forEachHeroOnField(function (fh, fpid, fslot) {
        const fd = getCardDefinition(fh.card);
        if (fd && fd.type === "Star" && fd.name !== "Arrazi") {
          resolveDamageTarget(fh, fpid, fslot, 10, h, pid, false);
        }
      });
    }
  });
  clearAllPendingModes();
  pendingRetreatFromHand = null;
  state.defendBonusMultiplier = 1;
  state.swuriAttackedThisTurn = false;
  state.turnNumber += 1;
  const idx = TURN_ORDER.indexOf(state.activePlayer);
  state.activePlayer = TURN_ORDER[(idx + 1) % TURN_ORDER.length];
  beginDrawPhase();
  renderAll();
}

function addPm(playerId, amount) {
  const p = state.players[playerId];
  p.pm = Math.min(100, Math.max(0, p.pm + amount));
}

function spendPm(playerId, amount) {
  if (state.players[playerId].pm < amount) return false;
  state.players[playerId].pm -= amount;
  return true;
}

function getEffectiveAttackCost(hero, attack) {
  let cost = attack.pm;
  const def = getCardDefinition(hero.card);
  if (def && def.name === "Dragon" && hero.currentPv < 100) cost = Math.floor(cost * 0.8);
  if (getEquipmentName(hero) === "Bague Maudite") cost = Math.ceil((cost / 2) * 10) / 10;
  return cost;
}

function formatPmCost(cost) {
  return cost + "% PM";
}

function parseDamageAmount(effect) {
  if (/× le nombre de héros total/i.test(effect)) {
    const m = effect.match(/Inflige\s+(\d+)/i);
    if (!m) return 0;
    let total = 0;
    TURN_ORDER.forEach(function (pid) {
      state.players[pid].terrain.forEach(function (h) { if (h) total += 1; });
    });
    return parseInt(m[1], 10) * total;
  }
  const m = effect.match(/Inflige\s+(\d+)\s*d[éeè]g/i);
  return m ? parseInt(m[1], 10) : 0;
}

function parseHealAmount(effect) {
  if (/Soigne tous les PV/i.test(effect)) return "full";
  const m = effect.match(/Soigne\s+(\d+)\s*PV/i);
  return m ? parseInt(m[1], 10) : 0;
}

function countHeroesOnField() {
  let n = 0;
  TURN_ORDER.forEach(function (pid) {
    state.players[pid].terrain.forEach(function (h) { if (h) n += 1; });
  });
  return n;
}

function forEachHeroOnField(fn) {
  TURN_ORDER.forEach(function (pid) {
    state.players[pid].terrain.forEach(function (h, slot) {
      if (h) fn(h, pid, slot);
    });
  });
}

function forEachHeroOfPlayer(playerId, fn) {
  state.players[playerId].terrain.forEach(function (h, slot) {
    if (h) fn(h, playerId, slot);
  });
}

function forEachEnemyHero(attackerPlayerId, fn) {
  TURN_ORDER.forEach(function (pid) {
    if (pid === attackerPlayerId) return;
    forEachHeroOfPlayer(pid, fn);
  });
}

function drawCardsForPlayer(playerId, n) {
  for (let i = 0; i < n; i++) {
    if (state.deck.length === 0) break;
    state.players[playerId].hand.push(state.deck.pop());
  }
}

function clearPickOverlay() {
  pendingPickMode = null;
  if (pickOverlayEl) pickOverlayEl.classList.remove("visible");
  if (pickCardsEl) pickCardsEl.innerHTML = "";
  if (pickSlotBtnsEl) pickSlotBtnsEl.innerHTML = "";
  if (pickPlayerBtnsEl) pickPlayerBtnsEl.innerHTML = "";
  if (pickAmountEl) pickAmountEl.innerHTML = "";
}

function openPickCards(title, cards, onPick) {
  pendingPickMode = { type: "cards", onPick: onPick };
  pickTitleEl.textContent = title;
  pickCardsEl.innerHTML = "";
  pickSlotBtnsEl.innerHTML = "";
  pickPlayerBtnsEl.innerHTML = "";
  if (typeof hideCardPreview === "function") hideCardPreview();
  cards.forEach(function (card) {
    const el = createCardElement(card, "pick-card", true, { preview: false });
    el.addEventListener("click", function () {
      const cb = pendingPickMode ? pendingPickMode.onPick : null;
      clearPickOverlay();
      if (cb) cb(card);
    });
    pickCardsEl.appendChild(el);
  });
  pickOverlayEl.classList.add("visible");
}

function openPickSlot(title, onPick) {
  pendingPickMode = { type: "slot", onPick: onPick };
  pickTitleEl.textContent = title;
  pickCardsEl.innerHTML = "";
  pickPlayerBtnsEl.innerHTML = "";
  pickSlotBtnsEl.innerHTML = "";
  ["Gauche (1)", "Centre (2)", "Droite (3)"].forEach(function (label, idx) {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = label;
    b.addEventListener("click", function () {
      const cb = pendingPickMode ? pendingPickMode.onPick : null;
      clearPickOverlay();
      if (cb) cb(idx);
    });
    pickSlotBtnsEl.appendChild(b);
  });
  pickOverlayEl.classList.add("visible");
}

function openPickPlayer(title, includeSelf, onPick, opponentsOnly) {
  pendingPickMode = { type: "player", onPick: onPick };
  pickTitleEl.textContent = title;
  pickCardsEl.innerHTML = "";
  pickSlotBtnsEl.innerHTML = "";
  pickPlayerBtnsEl.innerHTML = "";
  pickAmountEl.innerHTML = "";
  TURN_ORDER.forEach(function (pid) {
    if (!includeSelf && pid === state.activePlayer) return;
    if (opponentsOnly && pid === state.activePlayer) return;
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = PLAYER_LABELS[pid];
    b.addEventListener("click", function () {
      const cb = pendingPickMode ? pendingPickMode.onPick : null;
      clearPickOverlay();
      if (cb) cb(pid);
    });
    pickPlayerBtnsEl.appendChild(b);
  });
  pickOverlayEl.classList.add("visible");
}

function openPickType(title, types, onPick) {
  pendingPickMode = { type: "type", onPick: onPick };
  pickTitleEl.textContent = title;
  pickCardsEl.innerHTML = "";
  pickSlotBtnsEl.innerHTML = "";
  pickPlayerBtnsEl.innerHTML = "";
  pickAmountEl.innerHTML = "";
  const row = document.createElement("div");
  row.className = "pick-type-btns";
  types.forEach(function (typeName) {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = typeName;
    b.addEventListener("click", function () {
      const cb = pendingPickMode ? pendingPickMode.onPick : null;
      clearPickOverlay();
      if (cb) cb(typeName);
    });
    row.appendChild(b);
  });
  pickPlayerBtnsEl.appendChild(row);
  pickOverlayEl.classList.add("visible");
}

function openPickAmount(title, max, onPick) {
  pendingPickMode = { type: "amount", onPick: onPick, max: max };
  pickTitleEl.textContent = title;
  pickCardsEl.innerHTML = "";
  pickSlotBtnsEl.innerHTML = "";
  pickPlayerBtnsEl.innerHTML = "";
  pickAmountEl.innerHTML = "";

  const input = document.createElement("input");
  input.type = "number";
  input.min = 1;
  input.max = max;
  input.value = 1;
  input.className = "pick-amount-input";

  const actions = document.createElement("div");
  actions.className = "pick-amount-actions";

  const allBtn = document.createElement("button");
  allBtn.type = "button";
  allBtn.textContent = "Tous (" + max + ")";
  allBtn.addEventListener("click", function () { input.value = max; });

  const confirmBtn = document.createElement("button");
  confirmBtn.type = "button";
  confirmBtn.className = "primary";
  confirmBtn.textContent = "Confirmer";
  confirmBtn.addEventListener("click", function () {
    let amount = parseInt(input.value, 10);
    if (isNaN(amount) || amount < 1) amount = 1;
    if (amount > max) amount = max;
    const cb = pendingPickMode ? pendingPickMode.onPick : null;
    clearPickOverlay();
    if (cb) cb(amount);
  });

  actions.appendChild(allBtn);
  actions.appendChild(confirmBtn);
  pickAmountEl.appendChild(input);
  pickAmountEl.appendChild(actions);
  pickOverlayEl.classList.add("visible");
}

function trySurviveFatal(hero) {
  if (hero.currentPv > 0) return false;
  if (getEquipmentName(hero) === "Seconde Vie") {
    hero.currentPv = 10;
    hero.invincibleUntilTurn = state.turnNumber + 2;
    const eq = hero.equipment;
    hero.equipment = null;
    if (eq) state.discard.push(eq);
    showToast("Seconde Vie — survie à 10 PV");
    return true;
  }
  return false;
}

function dealDamageToHero(targetHero, targetPlayerId, targetSlot, amount, sourceHero, sourcePlayerId, isAttack) {
  if (amount <= 0) return;
  if (targetHero.invincibleUntilTurn !== null && state.turnNumber < targetHero.invincibleUntilTurn) {
    showToast(targetHero.card.def.name + " est invincible");
    return;
  }
  let dmg = computeDamageReduction(targetHero, targetPlayerId, targetSlot, sourceHero, amount, isAttack);
  if (targetHero.damageReductionBuff > 0 && isAttack) {
    dmg = Math.max(0, dmg - targetHero.damageReductionBuff);
  }
  if (dmg <= 0) return;
  let recipient = targetHero;
  if (isBossHero(targetHero)) {
    const kaarde = findKaardeRaigl(targetPlayerId);
    if (kaarde && kaarde.currentPv > 0 && kaarde.uid !== targetHero.uid) recipient = kaarde;
  }
  if (recipient === targetHero && targetHero.protectedByUid) {
    const g = findHeroByUid(targetHero.protectedByUid);
    if (g && g.hero.currentPv > 0) recipient = g.hero;
  } else if (recipient === targetHero) {
    const guardian = state.players[targetPlayerId].terrain.find(function (h) {
      return h && h.guardActive && h.currentPv > 0;
    });
    if (guardian && guardian.uid !== targetHero.uid) recipient = guardian;
  }
  const before = recipient.currentPv;
  recipient.currentPv -= dmg;
  if (typeof queueHeroFx === "function") queueHeroFx(recipient.uid, "fx-damage", 580);
  if (isAttack && recipient === targetHero) {
    targetHero.lastAttackerUid = sourceHero.uid;
    targetHero.lastAttackerPlayerId = sourcePlayerId;
    targetHero.lastDamageTaken = dmg;
  }
  if (isAttack && getEquipmentName(recipient) === "Hacking" && sourceHero && sourceHero.currentPv > 0) {
    sourceHero.currentPv -= 20;
    showToast("Hacking — 20 dégâts en retour");
    if (sourceHero.currentPv <= 0 && !trySurviveFatal(sourceHero)) {
      eliminateHero(sourceHero, sourcePlayerId, targetPlayerId, targetHero);
    }
  }
  if (recipient.currentPv <= 0 && !trySurviveFatal(recipient)) {
    const killed = recipient.currentPv <= 0;
    eliminateHero(recipient, getHeroPlayerId(recipient) || targetPlayerId, sourcePlayerId, sourceHero);
    if (killed && sourceHero && getCardDefinition(sourceHero.card) && getCardDefinition(sourceHero.card).name === "Dragon" && /Fracas-Sang/i.test(sourceHero._lastAttackName || "")) {
      sourceHero.currentPv -= 50;
      showToast("Dragon subit 50 dégâts (Fracas-Sang)");
      if (sourceHero.currentPv <= 0 && !trySurviveFatal(sourceHero)) eliminateHero(sourceHero, sourcePlayerId, null, null);
    }
  }
}

function resolveDamageTarget(targetHero, targetPlayerId, targetSlot, amount, sourceHero, sourcePlayerId, isAttack) {
  if (amount <= 0) return;
  const srcName = sourceHero && sourceHero.card && sourceHero.card.def ? sourceHero.card.def.name : "Effet";
  const tgtName = targetHero.card.def ? targetHero.card.def.name : "Cible";
  const before = targetHero.currentPv;
  dealDamageToHero(targetHero, targetPlayerId, targetSlot, amount, sourceHero, sourcePlayerId, isAttack);
  if (targetHero.currentPv > 0) {
    gameLog(srcName + " inflige " + amount + " dégâts à " + tgtName + " (" + targetHero.currentPv + "/" + targetHero.maxPv + " PV).");
  } else if (before > 0) {
    gameLog(tgtName + " est éliminé par " + srcName + ".");
  }
}

function hasMousTachAlly(playerId) {
  return state.players[playerId].terrain.some(function (h) {
    if (!h) return false;
    const d = getCardDefinition(h.card);
    return d && d.name === "MousTach";
  });
}

function hasPozoleAdjacent(playerId, slot) {
  const t = state.players[playerId].terrain;
  for (let i = 0; i < t.length; i++) {
    if (!t[i] || Math.abs(i - slot) !== 1) continue;
    const d = getCardDefinition(t[i].card);
    if (d && d.name === "Pozolé") return true;
  }
  return false;
}

function hasGardukorAlly(playerId) {
  return state.players[playerId].terrain.some(function (h) {
    if (!h) return false;
    const d = getCardDefinition(h.card);
    return d && d.name === "Gardukor";
  });
}

function isArraziAttacker(sourceHero) {
  const d = getCardDefinition(sourceHero.card);
  return d && d.name === "Arrazi";
}

function getEquipmentName(hero) {
  if (!hero.equipment) return null;
  const d = getCardDefinition(hero.equipment);
  return d ? d.name : null;
}

function computeDamageReduction(targetHero, targetPlayerId, targetSlot, sourceHero, baseDamage, isAttack) {
  let dmg = baseDamage;
  if (isAttack && isArraziAttacker(sourceHero) && hasGardukorAlly(targetPlayerId)) return 0;
  if (isAttack && getEquipmentName(targetHero) === "Cape des Tréfonds") dmg -= 20;
  if (getEquipmentName(targetHero) === "Cable") {
    const td = getCardDefinition(targetHero.card);
    if (td && td.type === "Cyber") dmg -= 20;
  }
  const td = getCardDefinition(targetHero.card);
  if (td && td.name === "Tach" && hasMousTachAlly(targetPlayerId)) dmg -= 10;
  if (hasPozoleAdjacent(targetPlayerId, targetSlot)) dmg -= 20;
  return Math.max(0, dmg);
}

function computeAttackBonus(attackerHero, baseDamage, targetHero) {
  let dmg = baseDamage;
  if (isSoldatHero(attackerHero)) dmg *= getSoldatStackCount(attackerHero);
  if (getEquipmentName(attackerHero) === "Épée Tordue") {
    const d = getCardDefinition(attackerHero.card);
    if (d && d.type === "Élu") dmg += 20;
  }
  const d = getCardDefinition(attackerHero.card);
  if ((d && d.name === "Zip" && getEquipmentName(attackerHero) === "Cable") ||
      (d && d.name === "SPaMViRUs" && getEquipmentName(attackerHero) === "Cable")) dmg *= 2;
  if (d && d.name === "Roi" && targetHero) {
    const td = getCardDefinition(targetHero.card);
    if (td && td.type === "Jouet") dmg += 30;
  }
  return dmg;
}

function eliminateHero(hero, playerId, killerPlayerId, killerHero) {
  if (typeof playDiscardFlyForHero === "function") playDiscardFlyForHero(hero.uid);
  const def = getCardDefinition(hero.card);
  if (def && def.name === "Cuisinier" && typeof onCuisinierEliminated === "function") {
    onCuisinierEliminated(playerId);
  }
  const t = state.players[playerId].terrain;
  for (let i = 0; i < t.length; i++) {
    if (t[i] && t[i].uid === hero.uid) {
      if (hero.retreat && hero.retreat.backupCard) {
        state.players[playerId].hand.push(hero.retreat.backupCard);
      }
      awardCrystalsForElimination(hero, playerId, killerPlayerId, killerHero);
      state.discard.push(hero.card);
      if (hero.stack) {
        hero.stack.forEach(function (layer) {
          if (layer.card) state.discard.push(layer.card);
        });
      }
      if (hero.equipment) state.discard.push(hero.equipment);
      t[i] = null;
      return;
    }
  }
}

function healHero(hero, amount) {
  if (amount === "full") hero.currentPv = hero.maxPv;
  else hero.currentPv = Math.min(hero.maxPv, hero.currentPv + amount);
  if (typeof queueHeroFx === "function") queueHeroFx(hero.uid, "fx-heal", 580);
}

function getDamageMarkers(hero) {
  return Math.max(0, hero.maxPv - hero.currentPv);
}

function exchangeDamageMarkers(heroA, heroB) {
  const dmgA = getDamageMarkers(heroA);
  const dmgB = getDamageMarkers(heroB);
  heroA.currentPv = heroA.maxPv - dmgB;
  heroB.currentPv = heroB.maxPv - dmgA;
  if (heroA.currentPv <= 0) heroA.currentPv = 10;
  if (heroB.currentPv <= 0) heroB.currentPv = 10;
}

function transferDamageMarkers(fromHero, toHero, amount) {
  const available = getDamageMarkers(fromHero);
  amount = Math.min(Math.max(0, amount | 0), available);
  if (amount <= 0) return 0;
  fromHero.currentPv = Math.min(fromHero.maxPv, fromHero.currentPv + amount);
  toHero.currentPv -= amount;
  return amount;
}

function applyFatigueToHero(hero) {
  hero.fatigue = true;
}

function applyGuardFromHero(guardianHero, playerId) {
  guardianHero.guardActive = true;
  state.players[playerId].terrain.forEach(function (h) {
    if (h && h.uid !== guardianHero.uid) h.protectedByUid = guardianHero.uid;
  });
}

function applyChevalierDamageLimit(sourceHero, targetHero, baseDmg) {
  const sd = getCardDefinition(sourceHero.card);
  const td = getCardDefinition(targetHero.card);
  if (sd && td && sd.name === "Chevalier Blanc" && td.name === "Chevalier Noir") return Math.min(baseDmg, 10);
  if (sd && td && sd.name === "Chevalier Noir" && td.name === "Chevalier Blanc") return Math.min(baseDmg, 10);
  return baseDmg;
}

