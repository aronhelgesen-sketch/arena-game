// Sender de patch notes som er kommet til siden forrige push, til Discord. Kjøres av .github/workflows/discord.yml.
// Startes den for hånd (MANUAL), sendes den nyeste oppføringen på nytt.
const { execFileSync } = require('child_process'), fs = require('fs'), vm = require('vm');
const read = src => { const w = {}; vm.runInNewContext(src, { window: w }); return w.PATCH_NOTES || []; };
const url = process.env.DISCORD_WEBHOOK, site = 'https://aronhelgesen-sketch.github.io/arena-game/';
(async () => {
  if (!url) { console.log('DISCORD_WEBHOOK is not set, nothing to do.'); return; }
  const now = read(fs.readFileSync('patchnotes.js', 'utf8')); let fresh = now.slice(0, 1);
  if (process.env.MANUAL !== 'true') {
    let old = []; try { old = read(execFileSync('git', ['show', process.env.BEFORE + ':patchnotes.js'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })); } catch (e) {}
    if (old.length) { const seen = new Set(old.map(p => p.v)); fresh = now.filter(p => !seen.has(p.v)); }
  }
  for (const p of fresh.slice(0, 5).reverse()) {
    const text = p.items.map(([a, t]) => `**${a}:** ${t}`).join('\n');
    const body = { username: 'Arena patch notes', allowed_mentions: { parse: [] }, embeds: [{ title: p.title.slice(0, 250), url: site, description: text.length > 4000 ? text.slice(0, 3990) + '…' : text, color: 0xf2c14e, footer: { text: 'Version ' + p.v } }] };
    const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    if (!r.ok) throw new Error(`Discord answered ${r.status}`);
    console.log('Posted', p.v); await new Promise(f => setTimeout(f, 1000));
  }
})().catch(e => { console.error(e.message); process.exit(1); });
