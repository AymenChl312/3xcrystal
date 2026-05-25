/* 3x Cristal — règles spéciales (passifs / attaques manquants) */

function cloneHeroSnapshot(hero) {
  return {
    card: hero.card,
    uid: hero.uid,
    currentPv: hero.currentPv,
    maxPv: hero.maxPv,
    baseMaxPv: hero.baseMaxPv,
    stack: hero.stack ? hero.stack.slice() : null,
    microExtraActionUsed: hero.microExtraActionUsed,
    fatigue: hero.fatigue,
    guardActive: hero.guardActive,
    protectedByUid: hero.protectedByUid,
    equipment: hero.equipment,
    actedThisTurn: hero.actedThisTurn,
    retreat: hero.retreat,
    lastAttackerUid: hero.lastAttackerUid,
    lastAttackerPlayerId: hero.lastAttackerPlayerId,
    lastDamageTaken: hero.lastDamageTaken,
    blocageDamage: hero.blocageDamage,
    damageReductionBuff: hero.damageReductionBuff,
    invincibleUntilTurn: hero.invincibleUntilTurn,
    reservoirUsedThisTurn: hero.reservoirUsedThisTurn,
    attacksThisTurn: hero.attacksThisTurn,
    tripleOnlyAttacks: hero.tripleOnlyAttacks
  };
}

function snapshotFullField() {
  const snaps = [];
  TURN_ORDER.forEach(function (pid) {
    state.players[pid].terrain.forEach(function (h, slot) {
      if (h) snaps.push({ playerId: pid, slot: slot, hero: cloneHeroSnapshot(h) });
    });
  });
  return snaps;
}

function restoreFieldSnapshot(snaps) {
  TURN_ORDER.forEach(function (pid) {
    state.players[pid].terrain = [null, null, null];
  });
  snaps.forEach(function (s) {
    state.players[s.playerId].terrain[s.slot] = cloneHeroSnapshot(s.hero);
  });
}

function justiceBlocksSlot(slotIdx) {
  return TURN_ORDER.some(function (pid) {
    const h = getHeroAtSlot(pid, slotIdx);
    if (!h) return false;
    const d = getCardDefinition(h.card);
    return d && d.name === "Justice";
  });
}

function canUseObjectOnSlot(slotIdx) {
  return !justiceBlocksSlot(slotIdx);
}

function contracteurBlocksAttackTarget(attackerPlayerId, attackerSlot, targetHero, targetPlayerId, targetSlot) {
  if (attackerPlayerId === targetPlayerId) return false;
  const td = getCardDefinition(targetHero.card);
  if (!td || td.name !== "Contracteur") return false;
  if (attackerSlot !== targetSlot) return false;
  return countHeroesOnTerrain(attackerPlayerId) > 1;
}

function countCuisiniersOnField(playerId) {
  let n = 0;
  forEachHeroOfPlayer(playerId, function (h) {
    const d = getCardDefinition(h.card);
    if (d && d.name === "Cuisinier") n += 1;
  });
  return n;
}

function cuisinierStorageFor(playerId) {
  const p = state.players[playerId];
  if (!p.cuisinierStorage) p.cuisinierStorage = [];
  return p.cuisinierStorage;
}

function storeConsumableForCuisinier(playerId, card) {
  const max = countCuisiniersOnField(playerId);
  if (max <= 0) return;
  const storage = cuisinierStorageFor(playerId);
  if (storage.length >= max) return;
  storage.push({ id: card.id, defId: card.defId, def: card.def });
  gameLog("Recyclage — " + (card.def ? card.def.name : "objet") + " stocké (" + storage.length + "/" + max + ").");
}

function onCuisinierEliminated(playerId) {
  const storage = cuisinierStorageFor(playerId);
  if (!storage.length) return;
  const stored = storage.pop();
  const card = enrichCard({ id: stored.id, defId: stored.defId });
  state.players[playerId].hand.push(card);
  showToast("Recyclage — " + (card.def ? card.def.name : "objet") + " récupéré en main");
}

function isTripleTrefle(hero) {
  const d = getCardDefinition(hero.card);
  return !!(d && d.name === "Triple-Trèfle");
}

function noteTripleTrefleAction(hero, actionKind) {
  if (!isTripleTrefle(hero)) return;
  if (actionKind === "attack") {
    if (hero.tripleOnlyAttacks === false) return;
    hero.tripleOnlyAttacks = true;
    hero.attacksThisTurn = (hero.attacksThisTurn || 0) + 1;
  } else {
    hero.tripleOnlyAttacks = false;
  }
}

function canTripleTrefleContinue(hero) {
  if (!isTripleTrefle(hero)) return false;
  if (hero.tripleOnlyAttacks !== true) return false;
  return (hero.attacksThisTurn || 0) < 3;
}

function getJouetCopyAttacks() {
  const list = [];
  forEachHeroOnField(function (h, pid, slot) {
    const d = getCardDefinition(h.card);
    if (!d || d.type !== "Jouet" || d.name === "Joker" || !d.attacks) return;
    d.attacks.forEach(function (atk, idx) {
      list.push({
        sourceHero: h,
        sourcePlayerId: pid,
        sourceSlot: slot,
        attack: atk,
        attackIndex: idx,
        label: atk.name + " (" + d.name + ")"
      });
    });
  });
  return list;
}

function canSwuriFuyardSwap(hero) {
  const d = getCardDefinition(hero.card);
  if (!d || d.name !== "Swuri") return false;
  return activePlayerState().hand.some(function (c) {
    const cd = getCardDefinition(c);
    return cd && cd.name === "Tach";
  });
}

function applyDirectRetreatOnHero(hero, playerId, slot) {
  const backup = hero.card;
  if (hero.equipment) {
    state.players[playerId].hand.push(hero.equipment);
    hero.equipment = null;
  }
  hero.retreat = {
    backupCard: backup,
    surviveUntil: state.turnNumber + retreatSurviveTurns(),
    direct: true
  };
  gameLog(hero.card.def.name + " part en retraite directe (position " + (slot + 1) + ").");
}

function replaceAllyWithZipDirectRetreat(playerId, slotIdx, zipCard, replacedHero) {
  const hand = state.players[playerId].hand;
  const zi = hand.findIndex(function (c) { return c.id === zipCard.id; });
  if (zi >= 0) hand.splice(zi, 1);
  applyDirectRetreatOnHero(replacedHero, playerId, slotIdx);
  const zipHero = createHeroInstance(zipCard);
  zipHero.retreat = replacedHero.retreat;
  state.players[playerId].terrain[slotIdx] = zipHero;
  gameLog("Zip invoqué — remplace " + replacedHero.card.def.name + " (retraite directe).");
}

function runReineZipSummons(playerId, remaining) {
  if (remaining <= 0) {
    syncAllTerrainPassives();
    if (state.phase === "actions") restartActionOrderFromStart();
    renderAll();
    return;
  }
  const zips = state.players[playerId].hand.filter(function (c) {
    const d = getCardDefinition(c);
    return d && d.name === "Zip";
  });
  const allies = [];
  state.players[playerId].terrain.forEach(function (h, slot) {
    if (h) {
      const d = getCardDefinition(h.card);
      if (d && d.name !== "Reine") allies.push({ hero: h, slot: slot });
    }
  });
  if (!zips.length || !allies.length) {
    runReineZipSummons(playerId, 0);
    return;
  }
  openPickCards("Chair à Canon — Zip " + (3 - remaining) + "/2 à invoquer", zips, function (zipCard) {
    const allyChoices = allies.map(function (a) { return a.hero.card; });
    openPickCards("Chair à Canon — héros remplacé (retraite directe)", allyChoices, function (pickedCard) {
      const match = allies.find(function (a) { return a.hero.card.id === pickedCard.id; });
      if (!match) {
        runReineZipSummons(playerId, 0);
        return;
      }
      replaceAllyWithZipDirectRetreat(playerId, match.slot, zipCard, match.hero);
      runReineZipSummons(playerId, remaining - 1);
    });
  });
}

function triggerReineEntry(playerId) {
  const hasZip = state.players[playerId].hand.some(function (c) {
    return getCardDefinition(c) && getCardDefinition(c).name === "Zip";
  });
  const hasAlly = state.players[playerId].terrain.some(function (h) {
    if (!h) return false;
    const d = getCardDefinition(h.card);
    return d && d.name !== "Reine";
  });
  if (!hasZip || !hasAlly) return;
  gameLog("Chair à Canon — invoquez jusqu'à 2 Zip (héros remplacés en retraite directe).");
  runReineZipSummons(playerId, 2);
}

function openTerrainReorder(playerId, onDone) {
  const heroes = [];
  state.players[playerId].terrain.forEach(function (h) {
    if (h) heroes.push(h);
  });
  if (heroes.length < 2) {
    if (onDone) onDone();
    return;
  }
  const remaining = heroes.slice();
  const newTerrain = [null, null, null];

  function assignSlot(slotIdx) {
    if (remaining.length === 0) {
      state.players[playerId].terrain = newTerrain;
      if (onDone) onDone();
      return;
    }
    if (remaining.length === 1) {
      for (let i = 0; i < TERRAIN_SLOTS; i++) {
        if (!newTerrain[i]) {
          newTerrain[i] = remaining.pop();
          break;
        }
      }
      state.players[playerId].terrain = newTerrain;
      if (onDone) onDone();
      return;
    }
    openPickCards(
      "Ordre — position " + (slotIdx + 1) + " (" + PLAYER_LABELS[playerId] + ")",
      remaining.map(function (h) { return h.card; }),
      function (card) {
        const hi = remaining.findIndex(function (h) { return h.card.id === card.id; });
        if (hi < 0) {
          if (onDone) onDone();
          return;
        }
        newTerrain[slotIdx] = remaining.splice(hi, 1)[0];
        let next = slotIdx + 1;
        while (next < TERRAIN_SLOTS && newTerrain[next]) next += 1;
        if (next >= TERRAIN_SLOTS) {
          let ri = 0;
          for (let i = 0; i < TERRAIN_SLOTS; i++) {
            if (!newTerrain[i] && ri < remaining.length) newTerrain[i] = remaining[ri++];
          }
          state.players[playerId].terrain = newTerrain;
          if (onDone) onDone();
          return;
        }
        assignSlot(next);
      }
    );
  }
  assignSlot(0);
}

function openStarReorder(playerId, onDone) {
  const stars = [];
  const t = state.players[playerId].terrain;
  t.forEach(function (h, slot) {
    if (h && getCardDefinition(h.card) && getCardDefinition(h.card).type === "Star") {
      stars.push({ hero: h, slot: slot });
      t[slot] = null;
    }
  });
  if (stars.length < 2) {
    stars.forEach(function (s) { t[s.slot] = s.hero; });
    if (onDone) onDone();
    return;
  }
  const remaining = stars.map(function (s) { return s.hero; });
  const newTerrain = t.slice();

  function assignSlot(slotIdx) {
    if (remaining.length === 0) {
      state.players[playerId].terrain = newTerrain;
      if (onDone) onDone();
      return;
    }
    if (remaining.length === 1) {
      for (let i = 0; i < TERRAIN_SLOTS; i++) {
        if (!newTerrain[i]) {
          newTerrain[i] = remaining.pop();
          break;
        }
      }
      state.players[playerId].terrain = newTerrain;
      if (onDone) onDone();
      return;
    }
    openPickCards(
      "File d'Attente — Star en position " + (slotIdx + 1),
      remaining.map(function (h) { return h.card; }),
      function (card) {
        const hi = remaining.findIndex(function (h) { return h.card.id === card.id; });
        if (hi < 0) {
          state.players[playerId].terrain = newTerrain;
          if (onDone) onDone();
          return;
        }
        newTerrain[slotIdx] = remaining.splice(hi, 1)[0];
        let next = slotIdx + 1;
        while (next < TERRAIN_SLOTS && newTerrain[next]) next += 1;
        if (next >= TERRAIN_SLOTS || remaining.length === 0) {
          let ri = 0;
          for (let i = 0; i < TERRAIN_SLOTS; i++) {
            if (!newTerrain[i] && ri < remaining.length) newTerrain[i] = remaining[ri++];
          }
          state.players[playerId].terrain = newTerrain;
          if (onDone) onDone();
          return;
        }
        assignSlot(next);
      }
    );
  }
  assignSlot(0);
}

function resolveChaosAttack(hero, atk, spid) {
  const fieldSnap = snapshotFullField();
  const allyUids = [];
  forEachHeroOfPlayer(spid, function (h) { allyUids.push(h.uid); });

  const dmgBase = parseDamageAmount(atk.effect);
  forEachHeroOnField(function (h, pid, slot) {
    let dmg = computeAttackBonus(hero, dmgBase, h);
    dmg = applyChevalierDamageLimit(hero, h, dmg);
    resolveDamageTarget(h, pid, slot, dmg, hero, spid, true);
  });

  let allyDied = false;
  allyUids.forEach(function (uid) {
    const found = findHeroByUid(uid);
    if (!found || found.hero.currentPv <= 0) allyDied = true;
  });

  if (!allyDied) {
    showToast("Chaos — dégâts infligés à tous les héros");
    return;
  }

  restoreFieldSnapshot(fieldSnap);
  const jokerSlot = state.actionSlot;
  const joker = getHeroAtSlot(spid, jokerSlot);
  if (joker && getCardDefinition(joker.card) && getCardDefinition(joker.card).name === "Joker") {
    state.players[spid].terrain[jokerSlot] = null;
    state.discard.push(joker.card);
    if (joker.equipment) state.discard.push(joker.equipment);
  }
  showToast("Chaos annulé — un allié serait mort, Joker défaussé", true);
  gameLog("Chaos annulé : dégâts annulés, Joker défaussé.");
}

function actionSwuriFuyard() {
  const swuri = currentActionHero();
  if (!canSwuriFuyardSwap(swuri)) return;
  const tachCards = activePlayerState().hand.filter(function (c) {
    return getCardDefinition(c) && getCardDefinition(c).name === "Tach";
  });
  collapseHeroTurnForBoard("Fuyard — remplacez Swuri par un Tach (Swuri en retraite directe).");
  openPickCards("Fuyard — Tach de remplacement", tachCards, function (tachCard) {
    const pid = state.activePlayer;
    const slot = state.actionSlot;
    const hand = state.players[pid].hand;
    const ti = hand.findIndex(function (c) { return c.id === tachCard.id; });
    if (ti < 0) return;
    hand.splice(ti, 1);
    applyDirectRetreatOnHero(swuri, pid, slot);
    const tach = createHeroInstance(tachCard);
    tach.retreat = swuri.retreat;
    state.players[pid].terrain[slot] = tach;
    noteTripleTrefleAction(swuri, "retreat");
    showToast("Tach remplace Swuri — Swuri en retraite directe");
    syncAllTerrainPassives();
    finishHeroAction();
  });
}

function actionSelectCopiedAttack(copyMeta) {
  const joker = currentActionHero();
  if (!joker || !copyMeta) return;
  const src = copyMeta.sourceHero;
  const atk = copyMeta.attack;
  const cost = getEffectiveAttackCost(src, atk);
  if (state.players[state.activePlayer].pm < cost) {
    gameLog("PM insuffisants pour copier " + atk.name + ".", "warn");
    return;
  }
  collapseHeroTurnForBoard("Tricheur — " + atk.name + " (" + formatPmCost(cost) + ")");
  pendingAttack = {
    hero: joker,
    attack: atk,
    cost: cost,
    attackIndex: copyMeta.attackIndex,
    copySourceHero: src
  };
  routeAttackSelection(joker, atk, cost);
}

function routeAttackSelection(hero, atk, cost) {
  const e = atk.effect;
  if (/Gambling|Nommez un type/i.test(e)) {
    openPickType("Gambling — nommez un type", ["Jouet", "Star", "Cyber", "Élu"], function (namedType) {
      if (!spendPm(state.activePlayer, cost)) return;
      if (state.deck.length === 0) {
        showToast("Pioche vide", true);
        pendingAttack = null;
        finishHeroAction();
        return;
      }
      const drawn = enrichCard(state.deck.pop());
      const dt = getCardDefinition(drawn);
      const typeOk = dt && dt.type === namedType;
      gameLog("Gambling — " + (dt ? dt.name : "carte") + ", type annoncé : " + namedType + ".");
      if (typeOk) {
        state.players[state.activePlayer].hand.push(drawn);
        showToast("Bon type ! " + drawn.def.name + " en main.");
      } else {
        openPickPlayer("Mauvais type — donnez la carte à un joueur", true, function (tpid) {
          state.players[tpid].hand.push(drawn);
          showToast(drawn.def.name + " donné à " + PLAYER_LABELS[tpid]);
        }, false);
      }
      pendingAttack = null;
      finishHeroAction();
    });
    return;
  }
  if (/Chaos/i.test(atk.name) && /tous les héros/i.test(e) && /allié meurt/i.test(e)) {
    if (!spendPm(state.activePlayer, cost)) return;
    noteTripleTrefleAction(hero, "attack");
    hero._lastAttackName = atk.name;
    resolveChaosAttack(hero, atk, state.activePlayer);
    pendingAttack = null;
    finishHeroAction();
    return;
  }
  if (/Boss adverses/i.test(e) || (/Mélangez la pioche/i.test(e) && !/défausse/i.test(e)) ||
      /Piochez/i.test(e) && !/Nommez/i.test(e) || /Effet de Garde sur tous les alliés/i.test(e) ||
      /Soigne.*lui-même/i.test(e) ||
      /Inflige au dernier/i.test(e) || /tous les héros adverses présents/i.test(e) ||
      /× le nombre de héros total/i.test(e) || (/Inflige .* à tous les héros/i.test(e) && !/d'un/i.test(e)) ||
      /Regardez secrètement/i.test(e) || /Regardez la carte située tout en bas/i.test(e) ||
      /subissent 30 dégâts de moins/i.test(e) || /Audimat/i.test(e) ||
      /Mélangez la défausse/i.test(e)) {
    spendPm(state.activePlayer, cost);
    noteTripleTrefleAction(hero, "attack");
    hero._lastAttackName = atk.name;
    resolveAttackNoTarget(hero, atk, state.activePlayer);
    showToast(atk.name + " utilisé");
    pendingAttack = null;
    finishHeroAction();
    return;
  }
  if (/Gars Cool/i.test(e)) {
    runBobertGarsCool(hero, cost);
    return;
  }
  if (/Réorganisez l'ordre/i.test(e)) {
    if (!spendPm(state.activePlayer, cost)) return;
    noteTripleTrefleAction(hero, "attack");
    openPickPlayer("Ordre — quel joueur réorganiser ?", true, function (tpid) {
      openTerrainReorder(tpid, function () {
        showToast("Ordre — terrain de " + PLAYER_LABELS[tpid] + " réorganisé");
        pendingAttack = null;
        finishHeroAction();
      });
    }, false);
    return;
  }
  if (/Choisissez un joueur/i.test(e) && /main/i.test(e)) {
    openPickPlayer("Vision — choisissez un joueur", true, function (tpid) {
      if (!spendPm(state.activePlayer, cost)) return;
      noteTripleTrefleAction(hero, "attack");
      const names = state.players[tpid].hand.map(function (c) {
        const d = getCardDefinition(c);
        return d && d.name ? d.name : "?";
      }).join(", ") || "vide";
      showToast("Vision (secret) — " + PLAYER_LABELS[tpid] + " : " + names);
      gameLog("Vision utilisée sur " + PLAYER_LABELS[tpid] + " (main visible au joueur actif uniquement).");
      pendingAttack = null;
      finishHeroAction();
    }, false);
    return;
  }
  if (attackNeedsPlayerPick(e)) {
    const includeSelf = attackPlayerPickIncludeSelf(e);
    const title = /Vol d'Affaire/i.test(e) ? "Vol d'Affaire — choisissez un joueur ciblé" :
      /Drama|équipements/i.test(e) ? "Choisissez un joueur ciblé" :
      /Choisissez un joueur/i.test(e) ? "Choisissez un joueur" :
      /Fatigue/i.test(e) ? "Fatigue — choisissez un joueur" :
      "Choisissez un joueur adverse";
    openPickPlayer(title, includeSelf, function (targetPlayerId) {
      resolveAttackOnPlayer(targetPlayerId, hero, atk, cost, e);
    }, !includeSelf);
    return;
  }
  if (/Inflige des dégâts égaux aux PV déjà perdus/i.test(e)) {
    startTargetMode("enemy", finishPendingAttack);
    return;
  }
  if (/deux alliés au choix/i.test(e)) {
    pendingMultiPick = { picks: [], need: 2, mode: "double_heal" };
    startTargetMode("ally", finishPendingAttack);
    return;
  }
  if (/deux héros différents/i.test(e)) {
    pendingMultiPick = { picks: [], need: 2, mode: "double_damage" };
    startTargetMode("enemy", finishPendingAttack);
    return;
  }
  if (/position au choix/i.test(e) && /Fatigue/i.test(e)) {
    openPickSlot("Choisissez une position (1-3)", function (slotIdx) {
      pendingAttack.slotTarget = slotIdx;
      if (!spendPm(state.activePlayer, cost)) return;
      noteTripleTrefleAction(hero, "attack");
      TURN_ORDER.forEach(function (pid) {
        const h = getHeroAtSlot(pid, slotIdx);
        if (h) applyFatigueToHero(h);
      });
      showToast(atk.name + " — position " + (slotIdx + 1));
      pendingAttack = null;
      finishHeroAction();
    });
    return;
  }
  if (/Défaussez une carte Objet/i.test(e)) {
    startTargetMode("any", function (target) {
      if (!spendPm(state.activePlayer, cost)) return;
      noteTripleTrefleAction(hero, "attack");
      if (target.hero.equipment) {
        state.discard.push(target.hero.equipment);
        target.hero.equipment = null;
        showToast("Équipement défaussé");
      }
      pendingAttack = null;
      clearTargetMode();
      finishHeroAction();
    });
    return;
  }
  if (/Ajoutez.*défausse.*main/i.test(e) || /carte Objet dans la défausse/i.test(e) || /Fouille-Poubelle/i.test(e) || /Fossoyeur/i.test(e)) {
    const pool = state.discard.filter(function (c) {
      const d = getCardDefinition(c);
      if (/Objet/i.test(e)) return d && d.kind === "object";
      if (/Fossoyeur/i.test(e)) return d && d.kind === "hero";
      return true;
    });
    if (!pool.length) { showToast("Défausse vide ou sans carte valide", true); return; }
    openPickCards("Choisissez une carte en défausse", pool, function (card) {
      if (!spendPm(state.activePlayer, cost)) return;
      noteTripleTrefleAction(hero, "attack");
      const di = state.discard.findIndex(function (c) { return c.id === card.id; });
      if (di >= 0) state.discard.splice(di, 1);
      state.players[state.activePlayer].hand.push(card);
      showToast(card.def.name + " ajouté à la main");
      pendingAttack = null;
      finishHeroAction();
    });
    return;
  }
  if (/Ce héros est défaussé/i.test(e)) {
    const pool = state.discard.filter(function (c) { return isHeroCard(c); });
    openPickCards("Miracle — héros en défausse", pool, function (card) {
      if (!spendPm(state.activePlayer, cost)) return;
      noteTripleTrefleAction(hero, "attack");
      const di = state.discard.findIndex(function (c) { return c.id === card.id; });
      if (di >= 0) state.discard.splice(di, 1);
      eliminateHero(hero, state.activePlayer, null, null);
      state.players[state.activePlayer].terrain[state.actionSlot] = createHeroInstance(card);
      showToast("Miracle — " + card.def.name + " entre en jeu");
      pendingAttack = null;
      finishHeroAction();
    });
    return;
  }
  if (/Échange sa place/i.test(e)) {
    startTargetMode("ally", function (target) {
      if (!spendPm(state.activePlayer, cost)) return;
      noteTripleTrefleAction(hero, "attack");
      const t = state.players[state.activePlayer].terrain;
      const a = state.actionSlot;
      const b = target.slot;
      const tmp = t[a];
      t[a] = t[b];
      t[b] = tmp;
      showToast("Positions échangées");
      pendingAttack = null;
      clearTargetMode();
      finishHeroAction();
    });
    return;
  }
  if (parseHealAmount(e) === "full" || parseHealAmount(e) > 0 || (/Fatigue/i.test(e) && !/tous/i.test(e)) || /Blocage/i.test(e)) {
    const mode = /allié/i.test(e) ? "ally" : "any";
    startTargetMode(mode === "ally" ? "ally" : (/Inflige/i.test(e) ? "enemy" : "any"), finishPendingAttack);
    return;
  }
  if (parseDamageAmount(e) > 0) {
    startTargetMode("enemy", finishPendingAttack);
    return;
  }
  spendPm(state.activePlayer, cost);
  noteTripleTrefleAction(hero, "attack");
  resolveAttackNoTarget(hero, atk, state.activePlayer);
  showToast(atk.name + " utilisé");
  pendingAttack = null;
  finishHeroAction();
}

function runBobertGarsCool(hero, cost) {
  const consumables = activePlayerState().hand.filter(function (c) {
    const d = getCardDefinition(c);
    return d && d.category === "Consommable";
  });
  if (!consumables.length) {
    showToast("Aucun consommable en main", true);
    return;
  }
  openPickCards("Gars Cool — consommable à jouer (non défaussé)", consumables, function (card) {
    if (!spendPm(state.activePlayer, cost)) return;
    noteTripleTrefleAction(hero, "attack");
    state.bobertNoDiscard = true;
    pendingObjectCard = card;
    const def = getCardDefinition(card);
    if (def.category === "Consommable" && isGlobalObjectEffect(def.effect)) {
      resolveObjectEffect(def.effect, card, null, state.activePlayer, null);
      state.bobertNoDiscard = false;
      pendingObjectCard = null;
      showToast("Gars Cool — " + def.name + " utilisé (conservé en main)");
      finishHeroAction();
      return;
    }
    startTargetMode("ally", executeObject);
    gameLog("Gars Cool — " + def.name + " (reste en main après usage).");
  });
}
