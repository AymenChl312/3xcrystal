/* 3x Cristal — online multiplayer (host-authoritative) */
const SESSION_KEY = "3xcristal.session";

window.ONLINE = null;
let onlineSyncTimer = null;
let onlineStateVersion = 0;
let onlinePushTimer = null;
let onlineApplyingRemote = false;
let onlinePlayerNames = {};

function readSession() {
  try {
    return JSON.parse(sessionStorage.getItem(SESSION_KEY) || "null");
  } catch (e) {
    return null;
  }
}

function isLocalGame() {
  return new URLSearchParams(window.location.search).get("local") === "1";
}

function onlineIsActive() {
  return !!window.ONLINE;
}

function onlineIsMyTurn() {
  return state && window.ONLINE && state.activePlayer === window.ONLINE.playerId;
}

/** En ligne : seulement son camp, seulement quand c'est notre tour. */
function onlineCanActAs(logicalPlayerId) {
  if (!onlineIsActive()) return true;
  if (!state || !state.gameStarted) return false;
  if (logicalPlayerId != null && logicalPlayerId !== window.ONLINE.playerId) {
    showToast("Vous ne pouvez jouer que vos propres cartes.", true);
    return false;
  }
  if (!onlineIsMyTurn()) {
    showToast("Ce n'est pas votre tour.", true);
    return false;
  }
  return true;
}

function onlineCanAct() {
  if (!onlineIsActive()) return true;
  return onlineCanActAs(window.ONLINE.playerId);
}

function onlineBeforeAction(type, payload) {
  if (!onlineCanAct()) return false;
  if (!window.ONLINE.isHost) {
    onlineSendAction(type, payload || {});
    return false;
  }
  return true;
}

function onlineSendAction(type, payload) {
  fetch("/api/rooms/sync", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      roomId: window.ONLINE.roomId,
      token: window.ONLINE.token,
      action: { type: type, payload: payload || {} }
    })
  }).catch(function () {
    showToast("Connexion perdue", true);
  });
  showToast("Action envoyée…");
}

function onlineSchedulePush() {
  if (!onlineIsActive() || !window.ONLINE.isHost || onlineApplyingRemote) return;
  clearTimeout(onlinePushTimer);
  onlinePushTimer = setTimeout(onlinePushState, 180);
}

function onlinePushState() {
  if (!onlineIsActive() || !window.ONLINE.isHost || !state) return;
  fetch("/api/rooms/sync", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      roomId: window.ONLINE.roomId,
      token: window.ONLINE.token,
      state: onlineSerializeState(state),
      clearActionIds: window.ONLINE.lastHandledActionIds || []
    })
  }).then(function (res) { return res.json(); }).then(function (data) {
    if (data.stateVersion) onlineStateVersion = data.stateVersion;
    window.ONLINE.lastHandledActionIds = [];
  }).catch(function () {});
}

function onlineSerializeState(s) {
  return JSON.parse(JSON.stringify(s));
}

function onlineMergeViewerHand(remoteState) {
  if (!remoteState || !window.ONLINE) return remoteState;
  const pid = window.ONLINE.playerId;
  const remotePlayer = remoteState.players && remoteState.players[pid];
  const remoteHand = remotePlayer ? remotePlayer.hand : null;
  if (remoteHand && remoteHand.length && !remoteHand[0].hidden) {
    return remoteState;
  }
  if (state && state.players[pid] && state.players[pid].hand) {
    remoteState.players[pid].hand = state.players[pid].hand;
  }
  return remoteState;
}

function onlineEnrichCards(cards) {
  return (cards || []).map(function (c) {
    if (c.hidden) return c;
    return enrichCard(c);
  });
}

function onlineEnrichState(s) {
  if (!s) return s;
  s.deck = onlineEnrichCards(s.deck);
  s.discard = onlineEnrichCards(s.discard);
  TURN_ORDER.forEach(function (pid) {
    if (s.players[pid]) {
      s.players[pid].hand = onlineEnrichCards(s.players[pid].hand);
      s.players[pid].terrain = (s.players[pid].terrain || []).map(function (h) {
        if (!h) return null;
        h.card = enrichCard(h.card);
        if (h.equipment) h.equipment = enrichCard(h.equipment);
        if (h.stack) {
          h.stack = h.stack.map(function (layer) {
            return {
              card: enrichCard(layer.card),
              uid: layer.uid,
              maxPv: layer.maxPv,
              currentPv: layer.currentPv
            };
          });
        }
        if (h.retreat && h.retreat.backupCard) h.retreat.backupCard = enrichCard(h.retreat.backupCard);
        return h;
      });
    }
  });
  return s;
}

function onlineApplyRemoteState(remoteState) {
  if (!remoteState) return;
  onlineApplyingRemote = true;
  clearTargetMode();
  clearPickOverlay();
  pendingAttack = null;
  pendingMultiPick = null;
  pendingObjectCard = null;
  pendingRetreatFromHand = null;
  pendingPlacement = null;
  const merged = onlineMergeViewerHand(onlineEnrichState(remoteState));
  state = merged;
  onlineApplyingRemote = false;
  rebuildViewRotation();
  renderAll();
}

function onlineUpdatePlayerLabels() {
  if (!onlineIsActive()) return;
  ALL_PLAYER_IDS.forEach(function (pid) {
    if (onlinePlayerNames[pid]) {
      PLAYER_LABELS[pid] = onlinePlayerNames[pid];
    }
  });
}

function onlineUpdateBar(payload) {
  const bar = document.getElementById("onlineBar");
  const statusEl = document.getElementById("onlineStatus");
  const oppEl = document.getElementById("onlineOpponent");
  if (!bar) return;
  bar.hidden = false;
  const you = window.ONLINE.name;
  const maxP = payload.maxPlayers || window.ONLINE.maxPlayers || 2;
  const connected = payload.connectedPlayers || 1;
  const needed = payload.playersNeeded != null ? payload.playersNeeded : Math.max(0, maxP - connected);
  if (payload.status === "waiting" && !payload.allJoined) {
    statusEl.textContent = you + " — salon (" + connected + "/" + maxP + ")";
    if (window.ONLINE.isHost) {
      oppEl.textContent = needed > 0
        ? "En attente de " + needed + " joueur" + (needed > 1 ? "s" : "") + " — partagez le mot de passe"
        : "Tous les joueurs sont là — démarrage…";
    } else {
      oppEl.textContent = "En attente des autres joueurs (" + connected + "/" + maxP + ")";
    }
  } else if (payload.status === "waiting" && payload.allJoined && !window.ONLINE.isHost) {
    statusEl.textContent = you + " — connecté";
    oppEl.textContent = "La partie va démarrer…";
  } else {
    statusEl.textContent = you + (onlineIsMyTurn() ? " — à vous de jouer" : " — en attente");
    const others = [];
    if (payload.playerNames) {
      Object.keys(payload.playerNames).forEach(function (pid) {
        if (pid !== window.ONLINE.playerId && payload.playerNames[pid]) {
          others.push(payload.playerNames[pid]);
        }
      });
    }
    oppEl.textContent = others.length ? "vs " + others.join(", ") : "";
  }
}

function findCardInHand(playerId, cardId) {
  const hand = state.players[playerId].hand;
  for (let i = 0; i < hand.length; i++) {
    if (String(hand[i].id) === String(cardId)) return hand[i];
  }
  return null;
}

function onlineExecuteAction(action) {
  if (!action || !action.type) return;
  const p = action.payload || {};
  switch (action.type) {
    case "deck_click":
      onDeckClick(true);
      break;
    case "place_hero":
      if (p.cardId != null && p.slotIdx != null) {
        const card = findCardInHand(state.activePlayer, p.cardId);
        if (card) placeHeroAtSlot(card, p.slotIdx);
      }
      break;
    case "defend":
      actionDefend();
      break;
    case "attack":
      if (p.attackIndex != null) actionSelectAttack(p.attackIndex);
      break;
    case "target":
      if (p.playerId != null && p.slot != null) onTargetClick(p.playerId, p.slot);
      break;
    case "object_use":
      if (p.cardId != null) {
        const card = findCardInHand(state.activePlayer, p.cardId);
        if (card) startObjectUse(card);
      }
      break;
    case "pion_reservoir":
      if (p.slot != null && p.amount != null) {
        const hero = getHeroAtSlot(state.activePlayer, state.actionSlot);
        const ally = getHeroAtSlot(state.activePlayer, p.slot);
        if (hero && ally && ally.uid !== hero.uid) {
          transferDamageMarkers(ally, hero, p.amount);
          hero.reservoirUsedThisTurn = true;
          if (hero.currentPv <= 0 && !trySurviveFatal(hero)) {
            eliminateHero(hero, state.activePlayer, null, null);
            processActionSlot();
          } else {
            renderAll();
          }
        }
      }
      break;
    case "pick_amount":
      if (p.amount != null && window.ONLINE._pendingPickAmount) {
        window.ONLINE._pendingPickAmount(p.amount);
        window.ONLINE._pendingPickAmount = null;
      }
      break;
    case "skip_placement":
      skipOptionalPlacement();
      break;
    default:
      break;
  }
}

async function onlinePoll() {
  if (!window.ONLINE) return;
  try {
    const url = "/api/rooms/sync?roomId=" + encodeURIComponent(window.ONLINE.roomId)
      + "&token=" + encodeURIComponent(window.ONLINE.token)
      + "&since=" + onlineStateVersion;
    const res = await fetch(url);
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Sync failed");

    if (data.maxPlayers) {
      window.ONLINE.maxPlayers = data.maxPlayers;
      if (typeof applyPlayerCount === "function") applyPlayerCount(data.maxPlayers);
    }
    if (data.playerNames) {
      onlinePlayerNames = Object.assign({}, data.playerNames);
    } else {
      if (data.name) onlinePlayerNames[window.ONLINE.playerId] = data.name;
      if (data.opponentName) {
        const otherId = window.ONLINE.playerId === "south" ? "north" : "south";
        onlinePlayerNames[otherId] = data.opponentName;
      }
    }
    onlineUpdatePlayerLabels();
    onlineUpdateBar(data);

    if (window.ONLINE.isHost && data.pendingActions && data.pendingActions.length) {
      const handled = [];
      data.pendingActions.forEach(function (action) {
        onlineExecuteAction(action);
        handled.push(action.id);
      });
      if (handled.length) {
        window.ONLINE.lastHandledActionIds = handled;
        onlinePushState();
      }
    }

    if (data.state && data.stateVersion > onlineStateVersion) {
      onlineStateVersion = data.stateVersion;
      if (!window.ONLINE.isHost) {
        onlineApplyRemoteState(data.state);
      }
    }

    if (window.ONLINE.isHost && data.allJoined && (!state || !state.gameStarted)) {
      setupGame();
    }
  } catch (err) {
    console.warn("online poll", err);
  }
}

function onlinePatchRenderAll() {
  const orig = renderAll;
  renderAll = function () {
    orig();
    if (onlineIsActive() && window.ONLINE.isHost && !onlineApplyingRemote) {
      onlineSchedulePush();
    }
  };
}

function onlineAttackNeedsTarget(atk) {
  const e = atk.effect;
  if (/Boss adverses|Mélangez la pioche|Piochez|Garde sur tous|Soigne.*lui-même|dernier héros|adverses présents|× le nombre|secrètement|tout en bas|30 dégâts de moins|Audimat|Mélangez la défausse/i.test(e)) {
    return false;
  }
  return /Inflige|Soigne|Fatigue|cible|allié|adversaire|joueur/i.test(e);
}

function onlinePatchActions() {
  const origOnDeck = onDeckClick;
  onDeckClick = function (fromRemote) {
    if (!fromRemote && !onlineBeforeAction("deck_click")) return;
    origOnDeck();
  };

  const origPlace = placeHeroAtSlot;
  placeHeroAtSlot = function (card, slotIdx) {
    if (!onlineBeforeAction("place_hero", { cardId: card.id, slotIdx: slotIdx })) return;
    origPlace(card, slotIdx);
  };

  const origBeginPlacement = beginPlacement;
  beginPlacement = function (card) {
    if (!onlineCanAct()) return;
    origBeginPlacement(card);
  };

  const origHeroClick = onHeroBoardClick;
  onHeroBoardClick = function (playerId, slotIdx) {
    if (!onlineCanActAs(playerId)) return;
    origHeroClick(playerId, slotIdx);
  };

  const origTargetClick = onTargetClick;
  onTargetClick = function (playerId, slot) {
    if (!onlineCanAct()) return;
    origTargetClick(playerId, slot);
  };

  const origSkipPlacement = skipOptionalPlacement;
  skipOptionalPlacement = function () {
    if (!onlineCanAct()) return;
    if (!window.ONLINE.isHost) {
      onlineSendAction("skip_placement", {});
      return;
    }
    origSkipPlacement();
  };

  const origDefend = actionDefend;
  actionDefend = function () {
    if (!onlineBeforeAction("defend")) return;
    origDefend();
  };

  const origAttack = actionSelectAttack;
  actionSelectAttack = function (attackIndex) {
    if (!onlineIsActive()) return origAttack(attackIndex);
    if (!onlineCanAct()) return;
    if (window.ONLINE.isHost) return origAttack(attackIndex);
    const hero = currentActionHero();
    if (!hero) return;
    const def = getCardDefinition(hero.card);
    const atk = def && def.attacks && def.attacks[attackIndex];
    if (!atk) return;
    onlineSendAction("attack", { attackIndex: attackIndex });
    if (onlineAttackNeedsTarget(atk)) {
      var kind = /allié/i.test(atk.effect) ? "ally" : (/n'importe quel/i.test(atk.effect) ? "any" : "enemy");
      startTargetMode(kind, function (t) {
        onlineSendAction("target", { playerId: t.playerId, slot: t.slot });
        clearTargetMode();
      });
      showToast("Choisissez une cible");
    }
  };

  const origObject = startObjectUse;
  startObjectUse = function (card) {
    if (!onlineBeforeAction("object_use", { cardId: card.id })) return;
    origObject(card);
  };

  const origReservoir = actionPionReservoir;
  actionPionReservoir = function () {
    if (!onlineIsActive()) {
      origReservoir();
      return;
    }
    const pion = currentActionHero();
    if (!canUsePionReservoir(pion)) return;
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
      const slot = target.slot;
      const allyName = target.hero.card.def.name;
      openPickAmount(
        "Réservoir — marqueurs à prendre sur " + allyName + " (max " + maxTransfer + ")",
        maxTransfer,
        function (amount) {
          if (!onlineBeforeAction("pion_reservoir", { slot: slot, amount: amount })) return;
          transferDamageMarkers(target.hero, pion, amount);
          pion.reservoirUsedThisTurn = true;
          showToast("Réservoir : " + amount + " marqueur(s) transféré(s)");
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
  };
}

function initOnlineGame() {
  const session = readSession();
  if (!session || !session.token || !session.roomId) {
    window.location.href = "/";
    return;
  }
  const maxPlayers = session.maxPlayers || 2;
  window.ONLINE = {
    roomId: session.roomId,
    token: session.token,
    role: session.role,
    name: session.name,
    playerId: session.playerId,
    maxPlayers: maxPlayers,
    isHost: session.role === "host",
    lastHandledActionIds: []
  };
  if (typeof applyPlayerCount === "function") {
    applyPlayerCount(maxPlayers);
  } else {
    PLAYER_COUNT = maxPlayers;
  }
  rebuildViewRotation();
  onlinePatchRenderAll();
  onlinePatchActions();
  onlineSyncTimer = setInterval(onlinePoll, 900);
  onlinePoll();
}

window.initOnlineGame = initOnlineGame;
window.isLocalGame = isLocalGame;
