/* 3x Cristal — effects.js */
function resolveEffect(effect, ctx) {
  const e = effect;
  const src = ctx.sourceHero;
  const spid = ctx.sourcePlayerId;
  const tgt = ctx.targetHero;
  const tpid = ctx.targetPlayerId;
  const slot = ctx.targetSlot;

  if (/Élimine instantanément/i.test(e)) {
    tgt.currentPv = 0;
    eliminateHero(tgt, tpid, spid, src);
    return;
  }
  if (/Soigne tous les PV/i.test(e)) {
    healHero(tgt, "full");
    return;
  }
  const healAmt = parseHealAmount(e);
  if (healAmt === "full") { healHero(tgt, "full"); return; }
  if (healAmt > 0 && !/deux alliés/i.test(e)) {
    healHero(tgt, healAmt);
    return;
  }
  if (/Effet Fatigue/i.test(e) && !/tous les héros d'un joueur/i.test(e) && !/position/i.test(e)) {
    applyFatigueToHero(tgt);
    return;
  }
  if (/Effet de Garde sur tous les alliés/i.test(e)) {
    applyGuardFromHero(src, spid);
    return;
  }
  if (/Garde/i.test(e) && /alliés/i.test(e)) {
    applyGuardFromHero(src, spid);
    return;
  }
  if (/Si la cible attaque au prochain tour/i.test(e)) {
    tgt.blocageDamage = 30;
    showToast("Blocage posé sur " + tgt.card.def.name);
    return;
  }
  let dmg = parseDamageAmount(e);
  if (dmg > 0 && /Avalanche/i.test(ctx.attackName || "")) {
    if (state.swuriAttackedThisTurn) dmg += 30;
  }
  if (dmg > 0 && /\+10 dégâts sur ceux portant un équipement/i.test(e) && tgt.equipment) dmg += 10;
  if (dmg > 0) {
    dmg = computeAttackBonus(src, dmg, tgt);
    dmg = applyChevalierDamageLimit(src, tgt, dmg);
    resolveDamageTarget(tgt, tpid, slot, dmg, src, spid, true);
  }
}

function resolveAttackNoTarget(hero, atk, spid) {
  hero._lastAttackName = atk.name;
  const e = atk.effect;
  const def = getCardDefinition(hero.card);
  if (/Boss adverses/i.test(e)) {
    getAllEnemyBosses(spid).forEach(function (t) {
      resolveDamageTarget(t.hero, t.playerId, t.slot, parseDamageAmount(e), hero, spid, true);
    });
    return;
  }
  if (/Mélangez la pioche/i.test(e)) {
    state.deck = shuffleArray(state.deck);
    return;
  }
  if (/Mélangez la défausse dans la pioche/i.test(e)) {
    state.deck = shuffleArray(state.deck.concat(state.discard));
    state.discard = [];
    return;
  }
  if (/Piochez (\d+) carte/i.test(e)) {
    const m = e.match(/Piochez (\d+)/i);
    drawCardsForPlayer(spid, m ? parseInt(m[1], 10) : 1);
    return;
  }
  if (/Effet de Garde sur tous les alliés/i.test(e)) {
    applyGuardFromHero(hero, spid);
    return;
  }
  if (/Soigne.*lui-même/i.test(e)) {
    healHero(hero, parseHealAmount(e) || 60);
    return;
  }
  if (/Inflige des dégâts égaux aux PV déjà perdus/i.test(e)) {
    const lost = hero.maxPv - hero.currentPv;
    if (lost <= 0) {
      showToast("Aucun PV perdus — Malédiction sans effet", true);
      return;
    }
    return;
  }
  if (/Inflige au dernier héros l'ayant attaqué/i.test(e)) {
    if (hero.lastAttackerUid) {
      const found = findHeroByUid(hero.lastAttackerUid);
      if (found) resolveDamageTarget(found.hero, found.playerId, found.slot, hero.lastDamageTaken || 30, hero, spid, true);
    }
    return;
  }
  if (/Inflige (\d+) dégâts à tous les héros adverses présents/i.test(e)) {
    const dmg = parseDamageAmount(e);
    forEachEnemyHero(spid, function (h, pid, s) {
      resolveDamageTarget(h, pid, s, dmg, hero, spid, true);
    });
    return;
  }
  if (/Inflige .* à tous les héros d'un joueur adverse/i.test(e) || /Inflige .* à tous les héros d'un adversaire/i.test(e)) {
    return;
  }
  if (/Inflige .* × le nombre/i.test(e)) {
    const dmg = parseDamageAmount(e);
    forEachHeroOnField(function (h, pid, s) {
      resolveDamageTarget(h, pid, s, dmg, hero, spid, true);
    });
    return;
  }
  if (/Inflige .* à tous les héros/i.test(e) && !/advers/i.test(e)) {
    const dmg = parseDamageAmount(e);
    forEachHeroOnField(function (h, pid, s) {
      resolveDamageTarget(h, pid, s, dmg, hero, spid, true);
    });
    return;
  }
  if (/Regardez secrètement la première carte/i.test(e)) {
    if (state.deck.length) showToast("Pioche (secrète) : " + (getCardDefinition(state.deck[state.deck.length - 1]) || {}).name);
    return;
  }
  if (/Regardez la carte située tout en bas/i.test(e)) {
    if (state.deck.length) {
      const card = state.deck.shift();
      state.players[spid].hand.push(card);
      showToast("Encre Invisible — " + card.def.name + " ajoutée");
    }
    return;
  }
  if (/subissent 30 dégâts de moins/i.test(e)) {
    forEachHeroOfPlayer(spid, function (h) { h.damageReductionBuff = 30; });
    return;
  }
  if (/les alliés jouant après lui gagnent le double de PM/i.test(e)) {
    state.defendBonusMultiplier = 2;
    return;
  }
}

function resolveObjectEffect(effect, card, targetHero, targetPlayerId, targetSlot, onDone) {
  const pid = state.activePlayer;
  const e = effect;
  if (/Augmente votre jauge de PM de 50%/i.test(e)) {
    addPm(pid, 50);
    if (onDone) onDone();
    return;
  }
  if (/Soigne 80 PV à tous vos héros/i.test(e)) {
    forEachHeroOfPlayer(pid, function (h) { healHero(h, 80); });
    if (onDone) onDone();
    return;
  }
  if (/Soigne tous les PV/i.test(e)) {
    healHero(targetHero, "full");
    if (onDone) onDone();
    return;
  }
  if (/Cherchez une carte de type (\w+) dans la pioche/i.test(e)) {
    const typeMatch = e.match(/type (\w+)/i);
    const wantType = typeMatch ? typeMatch[1] : null;
    const matches = state.deck.filter(function (c) {
      const d = getCardDefinition(c);
      return d && d.type === wantType;
    });
    if (!matches.length) {
      gameLog("Aucune carte " + wantType + " trouvée dans la pioche.", "warn");
      if (onDone) onDone();
      return;
    }
    openPickCards("Coffre à Jouet — choisissez une carte " + wantType, matches, function (picked) {
      const deckIdx = state.deck.findIndex(function (c) { return c.id === picked.id; });
      if (deckIdx >= 0) state.deck.splice(deckIdx, 1);
      state.players[pid].hand.push(enrichCard(picked));
      state.deck = shuffleArray(state.deck);
      gameLog("Coffre à Jouet : " + picked.def.name + " ajouté à la main, pioche mélangée.");
      if (onDone) onDone();
    });
    return;
  }
  if (/Réorganisez la position de tous vos héros de type Star/i.test(e)) {
    openStarReorder(pid, function () {
      gameLog("File d'Attente — héros Star réorganisés.");
      if (onDone) onDone();
    });
    return;
  }
  resolveEffect(e, { sourceHero: targetHero, sourcePlayerId: pid, targetHero: targetHero, targetPlayerId: targetPlayerId, targetSlot: targetSlot });
  if (onDone) onDone();
}

function isGlobalObjectEffect(effect) {
  return /Augmente votre jauge|tous vos héros actuellement|Réorganisez la position/i.test(effect);
}

function finishPendingAttack(target) {
  if (!pendingAttack) return;
  const hero = pendingAttack.hero;
  const atk = pendingAttack.attack;
  if (!pendingAttack.pmSpent) {
    if (!spendPm(state.activePlayer, pendingAttack.cost)) {
      showToast("PM insuffisants", true);
      clearAllPendingModes();
      return;
    }
    pendingAttack.pmSpent = true;
    hero._lastAttackName = atk.name;
    if (typeof noteTripleTrefleAction === "function") noteTripleTrefleAction(hero, "attack");
    if (getCardDefinition(hero.card) && getCardDefinition(hero.card).name === "Swuri") state.swuriAttackedThisTurn = true;
  }
  if (hero.blocageDamage > 0) {
    dealDamageToHero(hero, state.activePlayer, state.actionSlot, hero.blocageDamage, hero, state.activePlayer, false);
    hero.blocageDamage = 0;
  }
  if (pendingMultiPick) {
    pendingMultiPick.picks.push(target);
    if (pendingMultiPick.picks.length < pendingMultiPick.need) {
      showToast("Choisissez une autre cible");
      return;
    }
    const picks = pendingMultiPick.picks;
    const mode = pendingMultiPick.mode;
    pendingMultiPick = null;
    if (mode === "double_heal") {
      picks.forEach(function (t) { healHero(t.hero, 50); });
    } else if (mode === "double_damage") {
      resolveDamageTarget(picks[0].hero, picks[0].playerId, picks[0].slot, 30, hero, state.activePlayer, true);
      if (picks[1]) resolveDamageTarget(picks[1].hero, picks[1].playerId, picks[1].slot, 30, hero, state.activePlayer, true);
    }
  } else if (pendingAttack.playerTarget) {
    const tpid = pendingAttack.playerTarget;
    const dmg = parseDamageAmount(atk.effect);
    forEachHeroOfPlayer(tpid, function (h, pid, s) {
      let d = dmg;
      if (/Karo/i.test(atk.name) || /\+10 dégâts sur ceux portant/i.test(atk.effect)) {
        if (h.equipment) d += 10;
      }
      if (/1ère position/i.test(atk.effect) && s !== 0) return;
      resolveDamageTarget(h, pid, s, d, hero, state.activePlayer, true);
    });
  } else if (pendingAttack.slotTarget !== undefined) {
    const si = pendingAttack.slotTarget;
    TURN_ORDER.forEach(function (pid) {
      const h = getHeroAtSlot(pid, si);
      if (h && /Fatigue/i.test(atk.effect)) applyFatigueToHero(h);
    });
  } else if (target) {
    if (typeof queueAttackFx === "function") queueAttackFx(hero.uid, target.hero.uid);
    if (/Inflige des dégâts égaux aux PV déjà perdus/i.test(atk.effect)) {
      const lost = hero.maxPv - hero.currentPv;
      resolveDamageTarget(target.hero, target.playerId, target.slot, lost, hero, state.activePlayer, true);
    } else if (/Double Tranchant/i.test(atk.name)) {
      resolveDamageTarget(target.hero, target.playerId, target.slot, 60, hero, state.activePlayer, true);
    } else {
      resolveEffect(atk.effect, { sourceHero: hero, sourcePlayerId: state.activePlayer, targetHero: target.hero, targetPlayerId: target.playerId, targetSlot: target.slot, attackName: atk.name });
    }
    showToast(atk.name + " → " + target.hero.card.def.name);
  }
  pendingAttack = null;
  clearAllPendingModes();
  finishHeroAction();
}

function getAllEnemyBosses(attackerPlayerId) {
  const list = [];
  TURN_ORDER.forEach(function (pid) {
    if (pid === attackerPlayerId) return;
    state.players[pid].terrain.forEach(function (h, slot) {
      if (h && isBossHero(h)) list.push({ hero: h, playerId: pid, slot: slot });
    });
  });
  return list;
}

