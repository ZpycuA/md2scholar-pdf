import fs from 'node:fs';

const base = '/storage/Users/currentUser/dsh/md2scholar-pdf-main/merge';

function stripPatchImports(text, lines) {
  let out = text;
  for (const line of lines) {
    out = out.split(line).join('');
  }
  return out;
}

const gameCore = fs.readFileSync(base + '/game.core.js', 'utf8');
let gamePatch = fs.readFileSync(base + '/game.patch.js', 'utf8');
gamePatch = stripPatchImports(gamePatch, [
  "import * as THREE from 'three';\n",
  "import { GameApp } from './game.core.js';\n",
  'export { GameApp };\n',
]);
const game = gameCore + '\n\n/* ============================================================\n   merged patch section (曳光 / 热像 / 枪线)\n   ============================================================ */\n' + gamePatch;
fs.writeFileSync(base + '/game.js', game);

const aiCore = fs.readFileSync(base + '/ai.core.js', 'utf8');
let aiPatch = fs.readFileSync(base + '/ai.patch.js', 'utf8');
aiPatch = stripPatchImports(aiPatch, [
  "import { AISystem } from './ai/core.js';\n",
  'export { AISystem };\n',
]);
const ai = aiCore + '\n\n/* ============================================================\n   merged patch section (AI 仲裁 / 反光 / 枪线 / 姿态)\n   ============================================================ */\n' + aiPatch;
fs.writeFileSync(base + '/ai.js', ai);

console.log('game.js bytes', game.length);
console.log('ai.js bytes', ai.length);
