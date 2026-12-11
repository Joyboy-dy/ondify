// Writes icons.contract from the Phosphor package the web installs:
//   node tools/icons.mjs <@phosphor-icons/react>/dist/defs icons.contract
import { readFileSync, writeFileSync } from 'node:fs';
const [dir, out] = process.argv.slice(2);
const want = {
  House: ['regular','fill'], MagnifyingGlass: ['regular','bold'], Compass: ['regular','fill'], Books: ['regular','fill'],
  DownloadSimple: ['regular','bold'], WifiSlash: ['regular'], Heart: ['regular','fill'], Play: ['fill'], Pause: ['fill'],
  SkipBack: ['fill'], SkipForward: ['fill'], Shuffle: ['regular'], Repeat: ['regular'], RepeatOnce: ['regular'],
  Queue: ['regular'], Quotes: ['regular'], DotsThree: ['bold'], DotsThreeVertical: ['bold'], Plus: ['regular','bold'],
  Check: ['bold'], CheckCircle: ['fill'], X: ['regular','bold'], CaretDown: ['regular'], CaretLeft: ['regular'], CaretRight: ['regular'],
  Trash: ['regular'], PencilSimple: ['regular'], LinkSimple: ['regular'], Users: ['regular'], User: ['regular'], SignOut: ['regular'],
  MusicNotesSimple: ['regular'], Eye: ['regular'], EyeSlash: ['regular'], LockSimple: ['regular'], ArrowUp: ['regular'], ArrowDown: ['regular'],
  ImageSquare: ['regular'], Copy: ['regular'], SpeakerHigh: ['regular'], SpeakerSlash: ['regular'], CheckSquare: ['fill'], Square: ['regular'],
  ListChecks: ['regular'], ShareNetwork: ['regular'], Minus: ['regular'], Waveform: ['regular'], Shapes: ['regular'],
  ArrowsOutSimple: ['regular'], ArrowCircleDown: ['fill'],
};
const lines = ['// Phosphor icons (MIT, phosphoricons.com), the ones the web uses; generated, viewBox 0 0 256 256.', 'fn iconPath(name: string): string = match name {'];
const arms = [];
for (const [icon, weights] of Object.entries(want)) {
  const src = readFileSync(`${dir}/${icon}.es.js`, 'utf8');
  for (const w of weights) {
    const block = src.split(`"${w}",`)[1].split(/\n  \],?\n/)[0];
    const ds = [...block.matchAll(/d: "([^"]+)"/g)].map((m) => m[1]);
    const opac = /opacity/.test(block);
    if (opac) throw new Error(icon + w);
    const key = (icon + (w === 'regular' ? '' : '-' + w)).replace(/([a-z])([A-Z])/g, '$1-$2').toLowerCase();
    arms.push(`  case "${key}" => "${ds.join(' ')}",`);
  }
}
writeFileSync(out, lines.join('\n') + '\n' + arms.join('\n') + '\n  else => ""\n}\n');
console.log(arms.length);
