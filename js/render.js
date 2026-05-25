/* 3x Cristal — render.js */
function isHeroTurnActive(playerId, slotIdx, hero) {
  return state.phase === "actions" && state.activePlayer === playerId && state.actionSlot === slotIdx && hero && !hero.actedThisTurn;
}

function isHeroTurnDockVisible() {
  return isHeroTurnActive(state.activePlayer, state.actionSlot, currentActionHero()) && heroTurnEngaged && !heroTurnCollapsed;
}

function attackPickerTopPct(index, total) {
  const zoneTop = 52;
  const zoneBottom = 94;
  const step = (zoneBottom - zoneTop) / total;
  return zoneBottom - (index + 0.5) * step;
}

function buildAttackPicker(hero, atk, index, total, pm) {
  const cost = getEffectiveAttackCost(hero, atk);
  const usable = pm >= cost;
  const picker = document.createElement("div");
  picker.className = "hero-attack-picker " + (index % 2 === 0 ? "picker-left" : "picker-right") + (usable ? "" : " disabled");
  picker.style.top = attackPickerTopPct(index, total) + "%";

  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "hero-attack-btn";
  btn.disabled = !usable;
  const nameEl = document.createElement("span");
  nameEl.className = "hero-attack-btn-name";
  nameEl.textContent = atk.name;
  const costEl = document.createElement("span");
  costEl.className = "hero-attack-btn-cost";
  costEl.textContent = formatPmCost(cost);
  const effectEl = document.createElement("span");
  effectEl.className = "hero-attack-btn-effect";
  effectEl.textContent = atk.effect;
  btn.appendChild(nameEl);
  btn.appendChild(costEl);
  btn.appendChild(effectEl);
  if (usable) {
    btn.addEventListener("click", function (e) {
      e.stopPropagation();
      actionSelectAttack(index);
    });
  }

  const arrow = document.createElement("div");
  arrow.className = "hero-attack-arrow";
  if (index % 2 === 0) {
    picker.appendChild(btn);
    picker.appendChild(arrow);
  } else {
    picker.appendChild(arrow);
    picker.appendChild(btn);
  }
  return picker;
}

function buildHeroAttachStack(hero, mainCardEl) {
  const stack = document.createElement("div");
  stack.className = "hero-attach-stack";
  if (hero.equipment) {
    const eqEl = createCardElement(hero.equipment, "hero-attach-card equipment-attach", false, { preview: false });
    stack.appendChild(eqEl);
  }
  stack.appendChild(mainCardEl);
  if (hero.retreat && hero.retreat.backupCard) {
    const retEl = document.createElement("div");
    retEl.className = "card-slot card-face hero-attach-card retreat-attach";
    applySpriteToElement(retEl, DECK_BACK);
    stack.appendChild(retEl);
  }
  return stack;
}

function buildHeroTurnCard(hero, playerId, slotIdx) {
  const wrap = document.createElement("div");
  wrap.className = "terrain-hero-wrap hero-turn-card-wrap";
  if (pendingRetreatFromHand && state.activePlayer === playerId && state.actionSlot === slotIdx) {
    wrap.classList.add("retreat-pending-target");
  }
  const el = createCardElement(hero.card, "terrain-card", true, { preview: false });
  appendHeroOverlay(el, hero, playerId, slotIdx, true);
  el.addEventListener("click", function () { onHeroBoardClick(playerId, slotIdx); });
  wrap.appendChild(buildHeroAttachStack(hero, el));
  if (targetMode) {
    const isEnemy = playerId !== state.activePlayer;
    const ok = targetMode.kind === "any" || (targetMode.kind === "enemy" && isEnemy) || (targetMode.kind === "ally" && !isEnemy);
    if (ok) wrap.classList.add("targetable");
  }
  return wrap;
}

function buildHeroTurnStage(hero, playerId, slotIdx) {
  const def = getCardDefinition(hero.card);
  const pm = state.players[state.activePlayer].pm;
  const stage = document.createElement("div");
  stage.className = "hero-turn-dock";

  const header = document.createElement("p");
  header.className = "hero-turn-dock-title";
  header.textContent = (def && def.name ? def.name : "Héros") + " — choisissez une action";
  stage.appendChild(header);

  if (def && def.passive) {
    const passive = document.createElement("div");
    passive.className = "hero-turn-passive-box";
    passive.innerHTML = "<strong>" + def.passive.name + "</strong><span>" + def.passive.effect + "</span>";
    stage.appendChild(passive);
  }

  const abilities = document.createElement("div");
  abilities.className = "hero-turn-abilities";
  if (def && def.attacks) {
    def.attacks.forEach(function (atk, i) {
      const cost = getEffectiveAttackCost(hero, atk);
      const usable = pm >= cost;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "hero-ability-btn" + (usable ? "" : " disabled");
      btn.disabled = !usable;
      btn.innerHTML =
        "<span class=\"hero-ability-name\">" + atk.name + "</span>" +
        "<span class=\"hero-ability-cost\">" + formatPmCost(cost) + "</span>" +
        "<span class=\"hero-ability-effect\">" + atk.effect + "</span>";
      if (usable) {
        btn.addEventListener("click", function (e) {
          e.stopPropagation();
          actionSelectAttack(i);
        });
      }
      abilities.appendChild(btn);
    });
  }
  if (def && def.name === "Joker" && typeof getJouetCopyAttacks === "function") {
    const copies = getJouetCopyAttacks();
    if (copies.length) {
      const copyTitle = document.createElement("p");
      copyTitle.className = "hero-turn-copy-title";
      copyTitle.textContent = "Tricheur — copier une attaque Jouet";
      abilities.appendChild(copyTitle);
      copies.forEach(function (copy) {
        const cost = getEffectiveAttackCost(copy.sourceHero, copy.attack);
        const usable = pm >= cost;
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "hero-ability-btn hero-ability-copy" + (usable ? "" : " disabled");
        btn.disabled = !usable;
        btn.innerHTML =
          "<span class=\"hero-ability-name\">" + copy.label + "</span>" +
          "<span class=\"hero-ability-cost\">" + formatPmCost(cost) + "</span>" +
          "<span class=\"hero-ability-effect\">" + copy.attack.effect + "</span>";
        if (usable) {
          btn.addEventListener("click", function (e) {
            e.stopPropagation();
            actionSelectCopiedAttack(copy);
          });
        }
        abilities.appendChild(btn);
      });
    }
  }
  stage.appendChild(abilities);

  const utils = document.createElement("div");
  utils.className = "hero-turn-util-row";

  const defendBtn = document.createElement("button");
  defendBtn.type = "button";
  defendBtn.className = "hero-util-btn hero-util-defend";
  defendBtn.textContent = "Défendre";
  defendBtn.addEventListener("click", function (e) { e.stopPropagation(); actionDefend(); });
  utils.appendChild(defendBtn);

  const objectBtn = document.createElement("button");
  objectBtn.type = "button";
  objectBtn.className = "hero-util-btn hero-util-object";
  objectBtn.textContent = "Objet";
  objectBtn.disabled = !activePlayerState().hand.some(isObjectCard);
  objectBtn.addEventListener("click", function (e) { e.stopPropagation(); actionHeroObject(); });
  utils.appendChild(objectBtn);

  const retreatBtn = document.createElement("button");
  retreatBtn.type = "button";
  retreatBtn.className = "hero-util-btn hero-util-retreat";
  retreatBtn.textContent = "Retraite";
  retreatBtn.disabled = !canAnnounceRetreatFromHand();
  retreatBtn.addEventListener("click", function (e) { e.stopPropagation(); actionHeroRetreat(); });
  utils.appendChild(retreatBtn);

  if (canUsePionReservoir(hero)) {
    const reservoirBtn = document.createElement("button");
    reservoirBtn.type = "button";
    reservoirBtn.className = "hero-util-btn hero-util-reservoir";
    reservoirBtn.textContent = "Réservoir";
    reservoirBtn.addEventListener("click", function (e) { e.stopPropagation(); actionPionReservoir(); });
    utils.appendChild(reservoirBtn);
  }

  if (typeof canSwuriFuyardSwap === "function" && canSwuriFuyardSwap(hero)) {
    const fuyardBtn = document.createElement("button");
    fuyardBtn.type = "button";
    fuyardBtn.className = "hero-util-btn hero-util-fuyard";
    fuyardBtn.textContent = "Fuyard (Tach)";
    fuyardBtn.addEventListener("click", function (e) { e.stopPropagation(); actionSwuriFuyard(); });
    utils.appendChild(fuyardBtn);
  }

  stage.appendChild(utils);
  return stage;
}

function renderHeroTurnStage() {
  const existing = document.getElementById("heroTurnStage");
  if (existing) existing.remove();
  const hero = currentActionHero();
  if (!isHeroTurnDockVisible()) {
    document.body.classList.remove("hero-turn-active");
    return;
  }
  hideCardPreview();
  document.body.classList.add("hero-turn-active");
  const stage = buildHeroTurnStage(hero, state.activePlayer, state.actionSlot);
  stage.id = "heroTurnStage";
  document.body.appendChild(stage);
}

function appendHeroOverlay(cardEl, hero, playerId, slotIdx, pvOnly) {
  const overlay = document.createElement("div");
  overlay.className = "pv-overlay" + (pvOnly ? " pv-only" : "");
  const pv = document.createElement("span");
  pv.className = "pv-badge";
  pv.textContent = hero.currentPv + "/" + hero.maxPv;
  overlay.appendChild(pv);
  if (!pvOnly) {
    const status = document.createElement("div");
    status.className = "hero-status";
    if (isBossHero(hero)) {
      const chip = document.createElement("span");
      chip.className = "status-chip status-boss";
      chip.textContent = "BOSS";
      status.appendChild(chip);
    }
    if (status.childNodes.length) overlay.appendChild(status);
  }
  cardEl.appendChild(overlay);
}

function createPlacementZone(playerId, slotIdx, isStack) {
  const el = document.createElement("div");
  el.className = "placement-zone" + (isStack ? " placement-zone-stack" : "");
  const label = document.createElement("span");
  label.textContent = isStack ? "Empiler" : placementZoneLabel(playerId, slotIdx);
  el.appendChild(label);
  el.addEventListener("click", function () {
    if (state.activePlayer !== playerId || !pendingPlacement || !canPlaceFromHandNow()) return;
    placeHeroAtSlot(pendingPlacement, slotIdx);
  });
  return el;
}

function createTerrainHeroElement(hero, playerId, slotIdx) {
  const wrap = document.createElement("div");
  wrap.className = "terrain-hero-wrap";
  wrap.dataset.heroUid = hero.uid;
  if (hero.fatigue) wrap.classList.add("hero-asleep");
  if (hero.guardActive || hero.protectedByUid) wrap.classList.add("hero-guarded");
  if (isHeroTurnActive(playerId, slotIdx, hero)) {
    wrap.classList.add("hero-action-prompt");
    if (heroTurnEngaged) wrap.classList.add("hero-action-active");
  }
  const el = createCardElement(hero.card, "terrain-card", true);
  appendHeroOverlay(el, hero, playerId, slotIdx, false);
  if (hero.fatigue) {
    const zzz = document.createElement("span");
    zzz.className = "status-zzz";
    zzz.textContent = "Zzz";
    el.appendChild(zzz);
  }
  if (hero.guardActive || hero.protectedByUid) {
    const shield = document.createElement("span");
    shield.className = "status-shield";
    shield.textContent = "🛡";
    el.appendChild(shield);
  }
  if (isSoldatHero(hero)) {
    const stackN = getSoldatStackCount(hero);
    if (stackN > 1) {
      wrap.classList.add("soldat-stacked");
      const badge = document.createElement("span");
      badge.className = "soldat-stack-badge";
      badge.textContent = "×" + stackN;
      el.appendChild(badge);
    }
  }
  if (pendingRetreatFromHand && state.activePlayer === playerId && state.actionSlot === slotIdx) {
    wrap.classList.add("retreat-pending-target");
  }
  el.addEventListener("click", function () { onHeroBoardClick(playerId, slotIdx); });
  wrap.appendChild(buildHeroAttachStack(hero, el));
  if (targetMode) {
    const isEnemy = playerId !== state.activePlayer;
    const ok = targetMode.kind === "any" || (targetMode.kind === "enemy" && isEnemy) || (targetMode.kind === "ally" && !isEnemy);
    if (ok) wrap.classList.add("targetable");
  }
  return wrap;
}

function renderTerrainRow(playerId) {
  const terrainRow = document.createElement("div");
  terrainRow.className = "terrain-row";
  terrainRow.dataset.player = playerId;
  const player = state.players[playerId];
  const n = countHeroesOnTerrain(playerId);
  const showPlacement = canPlaceFromHandNow() && pendingPlacement;
  const options = showPlacement ? getPlacementOptions(playerId, pendingPlacement) : [];

  if (showPlacement && options.indexOf(0) >= 0) {
    if (!player.terrain[0]) {
      terrainRow.appendChild(createPlacementZone(playerId, 0));
    } else if (n === 2) {
      terrainRow.appendChild(createPlacementZone(playerId, 0));
    }
  }

  for (let i = 0; i < TERRAIN_SLOTS; i++) {
    const hero = player.terrain[i];
    if (hero) {
      const wrap = createTerrainHeroElement(hero, playerId, i);
      if (showPlacement && options.indexOf(i) >= 0 && pendingPlacement && isSoldatCard(pendingPlacement) && isSoldatHero(hero)) {
        wrap.appendChild(createPlacementZone(playerId, i, true));
      }
      terrainRow.appendChild(wrap);
    } else if (showPlacement && options.indexOf(i) >= 0 && i !== 0) {
      terrainRow.appendChild(createPlacementZone(playerId, i));
    }
  }

  if (showPlacement && n === 2 && options.indexOf(2) >= 0 && player.terrain[2]) {
    const isSoldatStack = pendingPlacement && isSoldatCard(pendingPlacement) && isSoldatHero(player.terrain[2]);
    if (!isSoldatStack) terrainRow.appendChild(createPlacementZone(playerId, 2));
  }

  return terrainRow;
}

function renderPlacementBar(logicalId) {
  if (!canPlaceFromHandNow() || state.activePlayer !== logicalId || !canPlaceThisTurn() || pendingPlacement) {
    return null;
  }
  const bar = document.createElement("div");
  bar.className = "player-placement-bar";
  const hint = document.createElement("p");
  hint.className = "player-placement-hint";
  hint.textContent = "Placement facultatif : cliquez un héros en main";
  const skip = document.createElement("button");
  skip.type = "button";
  skip.className = "player-placement-skip";
  skip.textContent = "Passer";
  skip.addEventListener("click", function (e) {
    e.stopPropagation();
    skipOptionalPlacement();
  });
  bar.appendChild(hint);
  bar.appendChild(skip);
  return bar;
}

function createPmBarVert(playerId, pm) {
  const isActive = state.gameStarted && state.activePlayer === playerId;
  const wrap = document.createElement("div");
  wrap.className = "pm-bar-vert" + (isActive ? " active" : "");
  const val = document.createElement("span");
  val.className = "pm-bar-vert-value";
  val.textContent = pm + "%";
  const outer = document.createElement("div");
  outer.className = "pm-bar-outer-vert";
  const inner = document.createElement("div");
  inner.className = "pm-bar-inner-vert";
  inner.style.height = pm + "%";
  outer.appendChild(inner);
  const label = document.createElement("span");
  label.className = "pm-bar-vert-label";
  label.textContent = "PM";
  wrap.appendChild(val);
  wrap.appendChild(outer);
  wrap.appendChild(label);
  return wrap;
}

function renderTopBar() {
  const ap = state.activePlayer;
  phaseIndicatorEl.textContent = PHASE_LABELS[state.phase] || state.phase;
  turnBadgeEl.textContent = state.gameStarted ? "Tour : " + PLAYER_LABELS[ap] : "";
  if (gameBoardEl) {
    gameBoardEl.classList.remove("players-2", "players-3", "players-4");
    if (PLAYER_COUNT >= 2 && PLAYER_COUNT <= 4) {
      gameBoardEl.classList.add("players-" + PLAYER_COUNT);
    }
  }
}

function applyDeckBack() {
  applySpriteToElement(deckDisplayEl, DECK_BACK);
  deckDisplayEl.classList.toggle("empty", state.deck.length === 0);
  const drawing = state.phase === "draw" && !state.gameOver;
  deckDisplayEl.classList.toggle("draw-ready", drawing);
  deckDisplayEl.classList.toggle("draw-auto", drawing);
  deckDisplayEl.style.cursor = drawing ? "pointer" : "";
}

function renderCenter() {
  applyDeckBack();
  deckCountEl.textContent = String(state.deck.length);
  discardCountEl.textContent = String(state.discard.length);
  discardDisplayEl.innerHTML = "";
  if (state.discard.length === 0) {
    const empty = document.createElement("div");
    empty.className = "discard-empty";
    empty.textContent = "Vide";
    discardDisplayEl.appendChild(empty);
  } else {
    const stack = document.createElement("div");
    stack.className = "discard-stack";
    const visible = state.discard.slice(-3);
    visible.forEach(function (card, i) {
      const layer = createCardElement(card, "stack-layer" + (i === visible.length - 1 ? " stack-top" : ""), false);
      stack.appendChild(layer);
    });
    discardDisplayEl.appendChild(stack);
  }
}

function layoutHandFan(handRow, displayZoneId) {
  const cards = handRow.querySelectorAll(".card-slot");
  const total = cards.length;
  if (!total) return;
  const vertical = displayZoneId === "west" || displayZoneId === "east";
  const panelBody = handRow.closest(".player-panel-body");
  const panel = handRow.closest(".player-panel");
  const isSideLayout = vertical && PLAYER_COUNT >= 3;
  let containerSize;
  if (vertical) {
    const handH = handRow.clientHeight;
    const bodyH = panelBody ? panelBody.clientHeight : 0;
    containerSize = handH > 48 ? handH - 6 : Math.max(140, bodyH * 0.52);
  } else {
    const handW = handRow.clientWidth;
    const bodyW = panelBody ? panelBody.clientWidth : 0;
    const panelW = panel ? panel.clientWidth - 56 : 0;
    containerSize = handW > 48 ? handW : (bodyW > 48 ? bodyW : (panelW > 48 ? panelW : 280));
  }
  if (!containerSize || containerSize < 48) {
    containerSize = vertical ? 180 : Math.max(200, (typeof getPlayAreaWidth === "function" ? getPlayAreaWidth() : 600) * 0.85);
  }
  const styleEl = gameBoardEl || document.documentElement;
  const cardW = parseFloat(getComputedStyle(styleEl).getPropertyValue("--card-w-hand")) || 96;
  const maxSpreadCap = isSideLayout ? 22 : 42;

  let overlapPct = total <= 3 ? 0.34 : total <= 6 ? 0.44 : total <= 10 ? 0.54 : 0.64;
  let maxSpread = Math.min(maxSpreadCap, 8 + total * 2.6);
  const step = cardW * (1 - overlapPct);
  const fanSize = cardW + (total - 1) * step;
  let scale = 1;
  const maxSize = Math.max(100, containerSize - 6);
  if (fanSize > maxSize) {
    scale = Math.max(0.5, maxSize / fanSize);
    overlapPct = Math.min(0.78, overlapPct + 0.1);
    maxSpread = Math.min(maxSpread, 24);
  }
  handRow.style.setProperty("--hand-scale", String(scale));
  handRow.style.width = vertical ? "100%" : "100%";
  handRow.style.maxWidth = "100%";

  cards.forEach(function (el, i) {
    el.style.setProperty("--fan-index", String(i + 1));
    if (total === 1) {
      el.style.setProperty("--fan-rotate", "0deg");
      el.style.setProperty("--fan-y", "0px");
      el.style.setProperty("--fan-x", "0px");
      el.style.setProperty("--fan-overlap", "0px");
      return;
    }
    const t = i / (total - 1) - 0.5;
    const angle = t * maxSpread;
    if (vertical) {
      el.style.setProperty("--fan-rotate", (angle * 0.55) + "deg");
      el.style.setProperty("--fan-x", (Math.abs(t) * 6) + "px");
      el.style.setProperty("--fan-overlap", i === 0 ? "0px" : "calc(var(--card-h-hand) * -" + overlapPct + ")");
    } else {
      const arcY = t * t * 12;
      el.style.setProperty("--fan-rotate", angle + "deg");
      el.style.setProperty("--fan-y", arcY + "px");
      el.style.setProperty("--fan-overlap", i === 0 ? "0px" : "calc(var(--card-w-hand) * -" + overlapPct + ")");
    }
  });
}

function renderPlayer(displayZoneId) {
  const logicalId = toLogicalPlayer(displayZoneId);
  const zoneEl = document.getElementById("zone-" + displayZoneId);
  if (!isActivePlayer(logicalId)) {
    zoneEl.innerHTML = "";
    zoneEl.style.display = "none";
    return;
  }
  zoneEl.style.display = "";
  const player = state.players[logicalId];
  const viewerId = getViewerPlayerId();
  zoneEl.innerHTML = "";
  const panel = document.createElement("div");
  panel.className = "player-panel" + (state.gameStarted && state.activePlayer === logicalId ? " active-player" : "");
  if (viewerId && logicalId === viewerId && displayZoneId === "south") {
    panel.classList.add("viewer-panel");
  }
  const header = document.createElement("div");
  header.className = "player-header";
  const name = document.createElement("span");
  name.className = "player-name";
  name.textContent = PLAYER_LABELS[logicalId] + (viewerId && logicalId === viewerId ? " (vous)" : "");
  header.appendChild(name);
  const crystalRow = document.createElement("div");
  crystalRow.className = "crystal-row";
  for (let ci = 0; ci < WIN_CRYSTALS; ci++) {
    const cry = document.createElement("span");
    cry.className = "crystal" + (ci < player.crystals ? " earned" : "");
    cry.title = "Cristaux " + player.crystals + "/" + WIN_CRYSTALS;
    crystalRow.appendChild(cry);
  }
  header.appendChild(crystalRow);
  const terrainRow = renderTerrainRow(logicalId);
  const placementBar = renderPlacementBar(logicalId);
  const body = document.createElement("div");
  body.className = "player-panel-body" + (placementBar ? " has-placement" : "");
  const handRow = document.createElement("div");
  handRow.className = "hand-row";
  const handVisible = canViewPlayerHand(logicalId);
  if (player.hand.length === 0) {
    const placeholder = document.createElement("span");
    placeholder.style.fontSize = "0.65rem";
    placeholder.style.color = "var(--muted)";
    placeholder.textContent = "Main vide";
    handRow.appendChild(placeholder);
  } else if (!handVisible) {
    const countLabel = document.createElement("span");
    countLabel.className = "hand-hidden-count";
    countLabel.textContent = player.hand.length + " carte" + (player.hand.length > 1 ? "s" : "") + " (cachée)";
    handRow.appendChild(countLabel);
    player.hand.forEach(function () {
      const cardEl = document.createElement("div");
      cardEl.className = "card-slot card-face hand-card-hidden";
      applySpriteToElement(cardEl, DECK_BACK);
      handRow.appendChild(cardEl);
    });
    layoutHandFan(handRow, displayZoneId);
  } else {
    player.hand.forEach(function (card, handIndex) {
      let cardEl;
      if (card.hidden) {
        cardEl = document.createElement("div");
        cardEl.className = "card-slot card-face hand-card-hidden";
        applySpriteToElement(cardEl, DECK_BACK);
      } else {
        cardEl = createCardElement(card, "", true);
      }
      const def = getCardDefinition(card);
      if (card.hidden) {
        handRow.appendChild(cardEl);
        return;
      }
      if (canPlaceFromHandNow() && state.activePlayer === logicalId && def && def.kind === "hero" && canPlaceHero(logicalId, card)) {
        cardEl.classList.add("hand-card-selectable");
        cardEl.addEventListener("click", function () { beginPlacement(card); });
      } else if (pendingRetreatFromHand && canAnnounceRetreatFromHand() && state.activePlayer === logicalId && def && def.kind === "hero") {
        cardEl.classList.add("hand-card-actionable");
        if (pendingRetreatFromHand && pendingRetreatFromHand.id === card.id) cardEl.classList.add("hand-card-selected");
        cardEl.addEventListener("click", function (e) {
          e.stopPropagation();
          pendingObjectCard = null;
          clearTargetMode();
          pendingRetreatFromHand = card;
          showToast("Cliquez sur " + currentActionHero().card.def.name + " pour annoncer la retraite");
          renderAll();
        });
      }
      handRow.appendChild(cardEl);
    });
    layoutHandFan(handRow, displayZoneId);
  }
  if (displayZoneId === "north") {
    body.appendChild(handRow);
    body.appendChild(terrainRow);
    if (placementBar) body.appendChild(placementBar);
    body.appendChild(header);
  } else {
    body.appendChild(header);
    body.appendChild(terrainRow);
    if (placementBar) body.appendChild(placementBar);
    body.appendChild(handRow);
  }
  panel.appendChild(body);
  panel.appendChild(createPmBarVert(logicalId, player.pm));
  zoneEl.appendChild(panel);
}

function renderAll() {
  if (!state) return;
  rebuildViewRotation();
  syncAllTerrainPassives();
  const heroTurnFocus = isHeroTurnDockVisible();
  if (gameBoardEl) gameBoardEl.classList.toggle("hero-turn-focus", heroTurnFocus);
  renderTopBar();
  renderCenter();
  ALL_PLAYER_IDS.forEach(renderPlayer);
  renderHeroTurnStage();
  if (typeof applyPostRenderFx === "function") {
    requestAnimationFrame(applyPostRenderFx);
  }
  scheduleViewportFit();
}

let viewportFitFrame = null;

function getPlayAreaWidth() {
  return Math.max(300, window.innerWidth - 24);
}

function updatePlayAreaVars() {
  document.documentElement.style.setProperty("--play-area-w", getPlayAreaWidth() + "px");
}

function syncUniformPanelSize() {
  if (!gameBoardEl || PLAYER_COUNT < 3) return;
  let targetW = Math.min(500, Math.max(320, window.innerWidth * 0.42));
  let targetH = Math.min(340, Math.max(250, (window.innerHeight - 210) * 0.36));
  let fitW = targetW;
  let fitH = targetH;
  ALL_PLAYER_IDS.forEach(function (zoneId) {
    const zone = document.getElementById("zone-" + zoneId);
    if (!zone || zone.style.display === "none") return;
    fitW = Math.min(fitW, zone.clientWidth);
    fitH = Math.min(fitH, zone.clientHeight);
  });
  fitW = Math.max(300, Math.min(targetW, fitW - 2));
  fitH = Math.max(230, Math.min(targetH, fitH - 2));
  gameBoardEl.style.setProperty("--player-panel-w", fitW + "px");
  gameBoardEl.style.setProperty("--player-panel-h", fitH + "px");
}

function clearViewportCardFit() {
  if (!gameBoardEl) return;
  gameBoardEl.style.removeProperty("--card-w");
  gameBoardEl.style.removeProperty("--card-h");
  gameBoardEl.style.removeProperty("--card-w-hand");
  gameBoardEl.style.removeProperty("--card-h-hand");
}

function estimateInitialCardSizeFromZones() {
  if (!gameBoardEl) return;
  const root = getComputedStyle(document.documentElement);
  let cardW = parseFloat(root.getPropertyValue("--card-w")) || 120;
  let handW = parseFloat(root.getPropertyValue("--card-w-hand")) || 88;
  let tightestHandW = null;

  ["south", "west", "east", "north"].forEach(function (zoneId) {
    const zone = document.getElementById("zone-" + zoneId);
    if (!zone || zone.style.display === "none") return;
    const body = zone.querySelector(".player-panel-body");
    if (!body || body.clientWidth < 72) return;
    const handRow = body.querySelector(".hand-row");
    const handCount = handRow ? handRow.querySelectorAll(".card-slot").length : 3;
    const slots = Math.max(3, handCount);
    const vertical = zoneId === "west" || zoneId === "east";
    const avail = vertical
      ? Math.max(80, (handRow && handRow.clientHeight > 48 ? handRow.clientHeight : body.clientHeight * 0.48) - 12)
      : Math.max(80, (handRow && handRow.clientWidth > 80 ? handRow.clientWidth : body.clientWidth) - 16);
    const maxHandW = vertical
      ? Math.floor(avail / (slots * 0.78 + 0.25))
      : Math.floor(avail / (slots * 0.72 + 0.35));
    if (maxHandW >= 68) {
      tightestHandW = tightestHandW === null ? maxHandW : Math.min(tightestHandW, maxHandW);
    }
  });

  if (tightestHandW !== null && tightestHandW < handW) {
    handW = tightestHandW;
    cardW = Math.max(72, Math.round(handW / 0.84));
    gameBoardEl.style.setProperty("--card-w", cardW + "px");
    gameBoardEl.style.setProperty("--card-h", Math.round(cardW * 1.4) + "px");
    gameBoardEl.style.setProperty("--card-w-hand", handW + "px");
    gameBoardEl.style.setProperty("--card-h-hand", Math.round(handW * 1.4) + "px");
  }
}

function measureRenderedCardWidth(selector) {
  if (!gameBoardEl) return 0;
  const el = gameBoardEl.querySelector(selector);
  if (!el) return 0;
  const w = el.getBoundingClientRect().width;
  return w > 0 ? w : 0;
}

function relayoutAllHands() {
  document.querySelectorAll(".player-zone").forEach(function (zone) {
    if (zone.style.display === "none") return;
    const displayZoneId = zone.id && zone.id.indexOf("zone-") === 0 ? zone.id.slice(5) : null;
    const row = zone.querySelector(".hand-row");
    if (displayZoneId && row) layoutHandFan(row, displayZoneId);
  });
}

function computeViewportOverflowScale() {
  let scale = 1;
  if (!gameBoardEl) return 1;

  ALL_PLAYER_IDS.forEach(function (displayZoneId) {
    const logicalId = toLogicalPlayer(displayZoneId);
    if (!isActivePlayer(logicalId)) return;
    const zone = document.getElementById("zone-" + displayZoneId);
    if (!zone || zone.style.display === "none") return;
    const body = zone.querySelector(".player-panel-body");
    if (!body || body.clientWidth < 24) return;

    const availW = body.clientWidth - 4;
    const terrain = body.querySelector(".terrain-row");
    const isSide = displayZoneId === "west" || displayZoneId === "east";
    if (terrain) {
      const terrainAvailW = Math.max(32, terrain.clientWidth - 4);
      const terrainAvailH = Math.max(32, terrain.clientHeight - 4);
      if (isSide) {
        if (terrain.scrollHeight > terrainAvailH) {
          scale = Math.min(scale, terrainAvailH / terrain.scrollHeight);
        }
      } else if (terrain.scrollWidth > terrainAvailW) {
        scale = Math.min(scale, terrainAvailW / terrain.scrollWidth);
      }
    }

    if (body.scrollHeight > body.clientHeight + 2) {
      scale = Math.min(scale, body.clientHeight / body.scrollHeight);
    }

    const hand = body.querySelector(".hand-row");
    if (hand && hand.querySelector(".card-slot")) {
      const handAvailW = Math.max(48, hand.clientWidth - 8);
      const handAvailH = Math.max(48, hand.clientHeight - 8);
      if (hand.scrollWidth > handAvailW) {
        scale = Math.min(scale, handAvailW / hand.scrollWidth);
      }
      if (hand.scrollHeight > handAvailH) {
        scale = Math.min(scale, handAvailH / hand.scrollHeight);
      }
    }
  });

  const maxW = getPlayAreaWidth() - 12;
  const layout = document.querySelector(".hero-turn-layout");
  if (layout && layout.scrollWidth > maxW) {
    scale = Math.min(scale, maxW / layout.scrollWidth);
  }

  const dock = document.getElementById("heroTurnStage");
  if (dock && dock.scrollWidth > maxW) {
    scale = Math.min(scale, maxW / dock.scrollWidth);
  }

  return scale;
}

function applyViewportCardScale(scale) {
  if (!gameBoardEl || scale >= 0.92) return false;
  scale = Math.max(0.55, scale * 0.97);
  const cardW = measureRenderedCardWidth(".terrain-row .card-slot, .terrain-row .terrain-card") ||
    parseFloat(getComputedStyle(gameBoardEl).getPropertyValue("--card-w")) || 120;
  const handW = measureRenderedCardWidth(".hand-row .card-slot") ||
    parseFloat(getComputedStyle(gameBoardEl).getPropertyValue("--card-w-hand")) || 88;
  const newCardW = Math.max(72, Math.round(cardW * scale));
  const newHandW = Math.max(58, Math.round(handW * scale));
  gameBoardEl.style.setProperty("--card-w", newCardW + "px");
  gameBoardEl.style.setProperty("--card-h", Math.round(newCardW * 1.4) + "px");
  gameBoardEl.style.setProperty("--card-w-hand", newHandW + "px");
  gameBoardEl.style.setProperty("--card-h-hand", Math.round(newHandW * 1.4) + "px");
  return true;
}

function fitViewportLayout(pass) {
  if (!gameBoardEl || !state) return;
  if (pass === undefined) pass = 0;
  if (pass > 5) return;

  updatePlayAreaVars();
  if (pass === 0) {
    syncUniformPanelSize();
    clearViewportCardFit();
    estimateInitialCardSizeFromZones();
  }

  const scale = computeViewportOverflowScale();
  const changed = applyViewportCardScale(scale);
  if (changed) relayoutAllHands();

  if (scale < 0.92 && pass < 5) {
    requestAnimationFrame(function () {
      fitViewportLayout(pass + 1);
    });
  } else {
    relayoutAllHands();
  }
}

function scheduleViewportFit() {
  if (viewportFitFrame) cancelAnimationFrame(viewportFitFrame);
  viewportFitFrame = requestAnimationFrame(function () {
    viewportFitFrame = null;
    requestAnimationFrame(function () {
      fitViewportLayout(0);
    });
  });
}

