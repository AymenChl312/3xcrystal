/* 3x Cristal — passive & ongoing field bonuses */
function heroOnFieldByName(name) {
  let found = false;
  forEachHeroOnField(function (h) {
    if (found) return;
    const d = getCardDefinition(h.card);
    if (d && d.name === name) found = true;
  });
  return found;
}

function getHeroBaseMaxPv(hero) {
  const def = getCardDefinition(hero.card);
  if (!def) return hero.maxPv;
  if (hero.baseMaxPv === undefined) hero.baseMaxPv = def.pv;
  let total = hero.baseMaxPv;
  if (hero.stack) {
    hero.stack.forEach(function (layer) {
      total += layer.maxPv || 0;
    });
  }
  return total;
}

function syncHeroPassiveStats(hero) {
  const def = getCardDefinition(hero.card);
  if (!def) return;
  let targetMax = getHeroBaseMaxPv(hero);
  if (def.name === "Chevalier Blanc" && heroOnFieldByName("Chevalier Noir")) targetMax += 50;
  if (def.name === "Chevalier Noir" && heroOnFieldByName("Chevalier Blanc")) targetMax += 50;
  if ((def.name === "Zip" || def.name === "SPaMViRUs") && getEquipmentName(hero) === "Cable") {
    targetMax *= 2;
  }
  const prevMax = hero.maxPv || targetMax;
  if (targetMax !== prevMax) {
    const ratio = prevMax > 0 ? hero.currentPv / prevMax : 1;
    hero.maxPv = targetMax;
    hero.currentPv = Math.min(targetMax, Math.max(1, Math.round(ratio * targetMax)));
  }
}

function syncAllTerrainPassives() {
  if (!state) return;
  TURN_ORDER.forEach(function (pid) {
    state.players[pid].terrain.forEach(function (h) {
      if (h) syncHeroPassiveStats(h);
    });
  });
}

function countStarAlliesForDraw(playerId) {
  let n = 0;
  state.players[playerId].terrain.forEach(function (h) {
    if (!h) return;
    const d = getCardDefinition(h.card);
    if (d && d.type === "Star" && d.name !== "Showbizz") n += 1;
  });
  return n;
}
