// prints the champion table for README.md: npx vite-node gemini/road/table.ts
import { CHAMPIONS, DISTRICTS, rewardFor, totals, CHEST_NAMES } from './data';

const all = CHAMPIONS;
const rows = all.map((c) => {
  const d = DISTRICTS.find((x) => x.n === Math.floor(c.index / 5) + 1);
  const r = rewardFor(c, c.index);
  const chest = r.chest ? `${CHEST_NAMES[r.chest.tier]}: ${r.chest.coins} coins, ${r.chest.cosmetic.name}` : '';
  return `| ${c.index + 1} | ${c.name}${c.boss ? ' (boss)' : ''} | ${c.role} | ${d ? d.name : 'The Summit'} | ${c.el ?? 'copies'} | ${c.level} | ${c.ai.toFixed(2)} | ${r.coins} | ${r.xp} | ${chest} |`;
});
console.log('| # | Champion | Role | District | Element | Lv | AI | Coins | XP | Chest |');
console.log('| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |');
console.log(rows.join('\n'));
console.log(JSON.stringify(totals()));
