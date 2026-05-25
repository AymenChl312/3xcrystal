/* 3x Cristal — cards.js */
function getCardDefinition(card) {
  const cellKey = card.page === 12 ? "12-0-1" : card.page + "-" + card.row + "-" + card.col;
  if (CARD_DEFS[cellKey]) return CARD_DEFS[cellKey];
  const rowKey = card.page + "-" + card.row;
  if (CARD_DEFS[rowKey]) return CARD_DEFS[rowKey];
  return null;
}

function getCardDefKey(card) {
  const def = getCardDefinition(card);
  if (!def) return card.page + "-" + card.row + "-" + card.col;
  const cellKey = card.page === 12 ? "12-0-1" : card.page + "-" + card.row + "-" + card.col;
  if (CARD_DEFS[cellKey]) return cellKey;
  return card.page + "-" + card.row;
}

function enrichCard(card) {
  const def = getCardDefinition(card);
  return def ? Object.assign({}, card, { def: def, defKey: getCardDefKey(card) }) : card;
}

const CARD_CATALOG = FULL_DECK.map(enrichCard);

function shuffleArray(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = a[i];
    a[i] = a[j];
    a[j] = tmp;
  }
  return a;
}

function spriteStyles(card) {
  const cols = card.gridCols !== undefined ? card.gridCols : GRID_COLS;
  const rows = card.gridRows !== undefined ? card.gridRows : GRID_ROWS;
  const colMax = cols - 1;
  const rowMax = rows - 1;
  const x = colMax === 0 ? 0 : (card.col / colMax) * 100;
  const y = rowMax === 0 ? 0 : (card.row / rowMax) * 100;
  return {
    backgroundImage: 'url("' + pageImages[card.page - 1] + '")',
    backgroundSize: (cols * 100) + "% " + (rows * 100) + "%",
    backgroundPosition: x + "% " + y + "%",
    backgroundRepeat: "no-repeat"
  };
}

function applySpriteToElement(el, card) {
  const s = spriteStyles(card);
  el.style.backgroundImage = s.backgroundImage;
  el.style.backgroundSize = s.backgroundSize;
  el.style.backgroundPosition = s.backgroundPosition;
  el.style.backgroundRepeat = s.backgroundRepeat;
}

function createCardElement(card, className, clickable, options) {
  const el = document.createElement("div");
  el.className = "card-slot card-face" + (className ? " " + className : "");
  if (clickable) el.classList.add("card-clickable");
  applySpriteToElement(el, card);
  el.dataset.cardId = String(card.id);
  if (!options || options.preview !== false) bindCardPreview(el, card);
  return el;
}

let cardPreviewTimer = null;
const CARD_PREVIEW_DELAY_MS = 580;
const cardPreviewLayerEl = document.getElementById("cardPreviewLayer");
const cardPreviewCardEl = document.getElementById("cardPreviewCard");
const cardPreviewNameEl = document.getElementById("cardPreviewName");

function isDeckBackCard(card) {
  return !!(card && card.page === 12 && card.row === 0 && card.col === 0);
}

function isHeroTurnStageVisible() {
  return typeof isHeroTurnDockVisible === "function" && isHeroTurnDockVisible();
}

function hideCardPreview() {
  clearTimeout(cardPreviewTimer);
  if (cardPreviewLayerEl) cardPreviewLayerEl.classList.remove("visible");
}

function showCardPreview(card) {
  if (!cardPreviewLayerEl || !cardPreviewCardEl) return;
  if (isDeckBackCard(card) || isHeroTurnStageVisible()) return;
  applySpriteToElement(cardPreviewCardEl, card);
  const def = getCardDefinition(card);
  if (cardPreviewNameEl) {
    cardPreviewNameEl.textContent = def && def.name ? def.name : "";
    cardPreviewNameEl.style.display = def && def.name ? "block" : "none";
  }
  cardPreviewLayerEl.classList.add("visible");
}

function bindCardPreview(el, card) {
  if (!card || el.dataset.previewBound) return;
  if (isDeckBackCard(card)) return;
  if (el.classList.contains("deck-back") || el.classList.contains("retreat-back")) return;
  if (el.classList.contains("pick-card") || el.closest(".pick-overlay")) return;
  el.dataset.previewBound = "1";
  el.addEventListener("mouseenter", function () {
    if (isHeroTurnStageVisible() || el.closest("#heroTurnStage")) return;
    clearTimeout(cardPreviewTimer);
    cardPreviewTimer = setTimeout(function () { showCardPreview(card); }, CARD_PREVIEW_DELAY_MS);
  });
  el.addEventListener("mouseleave", hideCardPreview);
  el.addEventListener("mousedown", hideCardPreview);
}

let heroUidCounter = 0;
