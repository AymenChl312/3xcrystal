const fs = require("fs");
const path = require("path");

const root = path.join(__dirname, "..");
const htmlPath = path.join(root, "index.html");
const lines = fs.readFileSync(htmlPath, "utf8").split(/\r?\n/);

const cssStart = lines.findIndex((l) => l.trim() === "<style>") + 1;
const cssEnd = lines.findIndex((l) => l.trim() === "</style>");
const css = lines.slice(cssStart, cssEnd).join("\n");

const scriptTagLine = lines.findIndex((l) => l.trim() === "<script>");
const scriptStart = scriptTagLine + 1;
const scriptEnd = lines.findIndex((l, i) => i > scriptStart && l.trim() === "</script>");
const jsLines = lines.slice(scriptStart, scriptEnd);

function stripIndent(codeLines) {
  return codeLines.map((l) => l.replace(/^    /, "")).join("\n");
}

const sections = [
  { file: "js/config.js", start: 0, end: jsLines.findIndex((l) => l.includes("function buildFullDeck")) },
  { file: "js/cards-data.js", start: jsLines.findIndex((l) => l.includes("function buildFullDeck")), end: jsLines.findIndex((l) => l.includes("function getCardDefinition")) },
  { file: "js/cards.js", start: jsLines.findIndex((l) => l.includes("function getCardDefinition")), end: jsLines.findIndex((l) => l.includes("let pendingPlacement")) },
  { file: "js/state.js", start: jsLines.findIndex((l) => l.includes("let pendingPlacement")), end: jsLines.findIndex((l) => l.includes("function onDeckClick")) },
  { file: "js/turn.js", start: jsLines.findIndex((l) => l.includes("function onDeckClick")), end: jsLines.findIndex((l) => l.includes("function finishHeroAction")) },
  { file: "js/combat.js", start: jsLines.findIndex((l) => l.includes("function finishHeroAction")), end: jsLines.findIndex((l) => l.includes("function resolveEffect")) },
  { file: "js/effects.js", start: jsLines.findIndex((l) => l.includes("function resolveEffect")), end: jsLines.findIndex((l) => l.includes("function confirmRetreatBackup")) },
  { file: "js/actions.js", start: jsLines.findIndex((l) => l.includes("function confirmRetreatBackup")), end: jsLines.findIndex((l) => l.includes("function isHeroTurnActive")) },
  { file: "js/render.js", start: jsLines.findIndex((l) => l.includes("function isHeroTurnActive")), end: jsLines.findIndex((l) => l.includes("function resetGame")) },
  { file: "js/main.js", start: jsLines.findIndex((l) => l.includes("function resetGame")), end: jsLines.length },
];

fs.mkdirSync(path.join(root, "css"), { recursive: true });
fs.mkdirSync(path.join(root, "js"), { recursive: true });
fs.writeFileSync(path.join(root, "css", "styles.css"), css);

for (const s of sections) {
  const chunk = stripIndent(jsLines.slice(s.start, s.end));
  const header = "/* 3x Cristal — " + path.basename(s.file) + " */\n";
  fs.writeFileSync(path.join(root, s.file), header + chunk + "\n");
  console.log(s.file, s.end - s.start, "lines");
}

const bodyStart = lines.findIndex((l) => l.trim() === "<body>");
const bodyEnd = scriptTagLine - 1;
const headBeforeStyle = lines.slice(0, cssStart - 1);
const bodyHtml = lines.slice(bodyStart, bodyEnd + 1);

const newHtml = [
  ...headBeforeStyle,
  '  <link rel="stylesheet" href="css/styles.css">',
  "</head>",
  ...bodyHtml,
  '  <script src="js/config.js"></script>',
  '  <script src="js/cards-data.js"></script>',
  '  <script src="js/cards.js"></script>',
  '  <script src="js/state.js"></script>',
  '  <script src="js/turn.js"></script>',
  '  <script src="js/combat.js"></script>',
  '  <script src="js/effects.js"></script>',
  '  <script src="js/actions.js"></script>',
  '  <script src="js/render.js"></script>',
  '  <script src="js/main.js"></script>',
  "</body>",
  "</html>",
  "",
].join("\n");

fs.writeFileSync(htmlPath, newHtml);
console.log("index.html updated");
