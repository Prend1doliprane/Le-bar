// Build Vercel (lancé par "buildCommand" dans vercel.json).
// La page est servie depuis public/ : on y copie simplement index.html.
// (Avant, ce script patchait index.html ; ces patchs sont maintenant intégrés directement dans index.html.)
import fs from 'node:fs';
const h = fs.readFileSync('index.html', 'utf8');
if (!h.includes('function serveDeltas') || !h.includes('function askChoices')) throw new Error('index.html incomplet');
fs.mkdirSync('public', { recursive: true });
fs.writeFileSync('public/index.html', h);
console.log('public/index.html prêt');
