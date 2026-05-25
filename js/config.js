/* 3x Cristal — config.js */
const GRID_COLS = 3;
const GRID_ROWS = 3;
const TERRAIN_SLOTS = 3;
const ALL_PLAYER_IDS = ["north", "east", "south", "west"];
const PLAYER_IDS = ALL_PLAYER_IDS;
const PLAYER_LABELS = { north: "Nord", east: "Est", south: "Sud", west: "Ouest" };
const PHASE_LABELS = { draw: "Pioche", place: "Placement", actions: "Actions", setup: "Mulligan" };
const WIN_CRYSTALS = 3;

let PLAYER_COUNT = 2;
let TURN_ORDER = ["south", "north"];

const DISPLAY_SLOT_ORDER_2 = ["south", "north"];
const DISPLAY_SLOT_ORDER_3 = ["south", "west", "north"];
const DISPLAY_SLOT_ORDER_4 = ["south", "west", "north", "east"];

let VIEWER_LOGICAL_TO_DISPLAY = null;
let VIEWER_DISPLAY_TO_LOGICAL = null;

function getDisplaySlotOrder() {
  if (PLAYER_COUNT === 2) return DISPLAY_SLOT_ORDER_2.slice();
  if (PLAYER_COUNT === 3) return DISPLAY_SLOT_ORDER_3.slice();
  return DISPLAY_SLOT_ORDER_4.slice();
}

function getViewerPlayerId() {
  if (typeof onlineIsActive === "function" && onlineIsActive() && window.ONLINE && window.ONLINE.playerId) {
    return window.ONLINE.playerId;
  }
  if (state && typeof isLocalGame === "function" && isLocalGame()) {
    return state.activePlayer;
  }
  return null;
}

function rebuildViewRotation() {
  const viewer = getViewerPlayerId();
  if (!viewer) {
    VIEWER_LOGICAL_TO_DISPLAY = null;
    VIEWER_DISPLAY_TO_LOGICAL = null;
    return;
  }
  const slots = getDisplaySlotOrder();
  const seats = TURN_ORDER.slice();
  const idx = seats.indexOf(viewer);
  if (idx < 0) {
    VIEWER_LOGICAL_TO_DISPLAY = null;
    VIEWER_DISPLAY_TO_LOGICAL = null;
    return;
  }
  VIEWER_LOGICAL_TO_DISPLAY = {};
  VIEWER_DISPLAY_TO_LOGICAL = {};
  for (let i = 0; i < seats.length; i++) {
    const logical = seats[(idx + i) % seats.length];
    const display = slots[i];
    VIEWER_LOGICAL_TO_DISPLAY[logical] = display;
    VIEWER_DISPLAY_TO_LOGICAL[display] = logical;
  }
}

function toDisplayZone(logicalId) {
  if (!VIEWER_LOGICAL_TO_DISPLAY) return logicalId;
  return VIEWER_LOGICAL_TO_DISPLAY[logicalId] || logicalId;
}

function toLogicalPlayer(displayZoneId) {
  if (!VIEWER_DISPLAY_TO_LOGICAL) return displayZoneId;
  return VIEWER_DISPLAY_TO_LOGICAL[displayZoneId] || displayZoneId;
}

function applyPlayerCount(count) {
  count = Math.max(2, Math.min(4, parseInt(count, 10) || 2));
  PLAYER_COUNT = count;
  if (count === 2) TURN_ORDER = ["south", "north"];
  else if (count === 3) TURN_ORDER = ["south", "west", "north"];
  else TURN_ORDER = ["north", "east", "south", "west"];
  if (typeof gameBoardEl !== "undefined" && gameBoardEl) {
    gameBoardEl.classList.remove("players-2", "players-3", "players-4");
    gameBoardEl.classList.add("players-" + count);
  }
  try {
    sessionStorage.setItem("3xcristal.playerCount", String(count));
  } catch (e) {}
  return count;
}

function initGameConfig() {
  const params = new URLSearchParams(window.location.search);
  let count = parseInt(params.get("players") || "0", 10);
  if (!count || count < 2 || count > 4) {
    try {
      count = parseInt(sessionStorage.getItem("3xcristal.playerCount") || "2", 10);
    } catch (e) {
      count = 2;
    }
  }
  applyPlayerCount(count);
}

function isActivePlayer(playerId) {
  return TURN_ORDER.indexOf(playerId) >= 0;
}

function canViewPlayerHand(logicalPlayerId) {
  if (!state) return false;
  if (typeof onlineIsActive === "function" && onlineIsActive() && window.ONLINE) {
    return logicalPlayerId === window.ONLINE.playerId;
  }
  const viewer = getViewerPlayerId();
  if (viewer) return logicalPlayerId === viewer;
  return logicalPlayerId === state.activePlayer;
}

function retreatSurviveTurns() {
  return TURN_ORDER.length;
}

const pageImages = [
  "images/Page 1.jpg",
  "images/Page 2.jpg",
  "images/Page 3.jpg",
  "images/Page 4.jpg",
  "images/Page 5.jpg",
  "images/Page 6.jpg",
  "images/Page 7.jpg",
  "images/Page 8.jpg",
  "images/Page 9.jpg",
  "images/Page 10.jpg",
  "images/Page 11.jpg",
  "images/Page 12.jpg"
];

const DECK_BACK = { page: 12, row: 0, col: 0 };

initGameConfig();
