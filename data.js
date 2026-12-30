// Alle tall, units og waves ligger her, ikke i koden. Endre balanse her.
// model: navnet modellen slås opp på (models/<id>). Finnes ingen ekte modell, brukes placeholder.
var DATA = {
  // Skade-profil (Aron 21.12): to damage-typer, Physical og Spell.
  // Armor (Heavy/Medium/Light) reduserer bare Physical-skade. Spell gjør 100 % mot alle,
  // unntatt units med magic armor (magicArmor: true), som tar 40 % mindre Spell-skade.
  matrix: {
    Physical: { Heavy: 0.5, Medium: 0.7, Light: 0.85 },
    Spell:    { Heavy: 1.0, Medium: 1.0, Light: 1.0 },
    // gamle navn fra lane-spillet (brukes ikke i arena)
    Slashing: { Heavy: 0.5, Medium: 0.7, Light: 0.85 },
    Piercing: { Heavy: 0.5, Medium: 0.7, Light: 0.85 }
  },
  magicArmor: 0.4,                       // magic armor: -40 % Spell-skade (Aron 24.12, før 30 %)
  counter: { Heavy: 'Spell', Medium: 'Spell', Light: 'Spell', Magic: 'Physical' },

  economy: {
    startGold: 250,
    baseIncome: 20,
    incomePerWave: 10,             // prototype uten workers: income vokser litt hver wave i stedet
    kingHp: 50,
    buildTime: 40,
    sellRefund: 0.5,
    sellRefundSameRound: 0.9,
    levelSteps: [50, 100],         // Level 2 = base + 50, Level 3 = Level 2 + 100
    startEssence: 20,
    essencePer10s: 5,              // alle får +5 Essence hvert 10. sekund
    workerCost: 50,                // en worker koster 50 Essence ...
    workerPer10s: 1,               // ... og gir +1 Essence ekstra hvert 10. sekund
    maxWorkers: 12,
    mercScalePerWave: 0.10         // mercenaries får +10 % HP og damage per wave-nummer
  },

  lane: { cols: 9, rows: 10, buildStart: 3, length: 19 },

  factions: [
    { id: 'human', name: 'Iron Clan', locked: false, weak: 'Heavy',
      desc: 'Disciplined and predictable. Strong against Medium and Light, weak against Heavy (only one Spell unit).',
      units: ['shieldbearer', 'crossbowman', 'mortar', 'priest', 'greatsword', 'catapult'] },
    { id: 'villskogen', name: 'Wildwood', locked: false, weak: 'Medium',
      desc: 'Beasts and nature spirits. Strong against Heavy and Light, weak against Medium (no Piercing units).',
      units: ['barkbear', 'gargoyle', 'wolfpack', 'marksman', 'owl'] },
    { id: 'askeordenen', name: 'Ash Order', locked: false, weak: 'Light',
      desc: 'Fire, cults and demons. Strong against Heavy and Medium, weak against Light (no Slashing).',
      units: ['cinderknight', 'dragon', 'flamepriest', 'ogre', 'pitfiend'] }
  ],

  // techs = fire oppgraderinger per unit (Aron 26.12). Hver har sin egen pris, og koster 200 mer for hver oppgradering samme unit alt har (techCost i battle.js).
  // De gjelder alle squads av typen. mul = ting som ganges sammen (hp, dmg, rapid, speed, splash, range, heal, air), resten leses av kampmotoren.
  // Den første i lista er den som gir uniten nytt utseende.
  units: {
    shieldbearer: { name: 'Soldiers', role: 'Tank', dmgType: 'Physical', armor: 'Heavy', cost: 100, xpMult: 1.5, xpNeed: 1.25,
      hp: 183, dmg: 7.5, cd: 1.0, range: 0.9, speed: 2.2, size: 1.1, model: 'shieldbearer', art: 'art/shieldbearer-steel.jpg',   // art = splash art på kortet (kvadratisk bilde i mappen art/)
      techs: [
        { id: 'shieldwall', name: 'Shield Wall', price: 100, short: '-35% projectile damage', desc: '-35% damage from projectiles', projectileResist: 0.35 },
        { id: 'clap', name: 'Thunder Clap', price: 200, short: 'Every 8 s: 3x damage and 30% slow around each Soldier', desc: 'Every 8 s each Soldier claps: 3x its damage as Spell damage to all enemies within 2.5 squares, who move and attack 30% slower for 3 s', clap: 3, clapR: 2.5, clapCd: 8, slow: 0.3, slowT: 3 },
        { id: 'hardened', name: 'Hardened', price: 200, short: '-20% damage taken', desc: 'Takes 20% less damage from everything', less: 0.2 },
        { id: 'bash', name: 'Shield Bash', price: 100, desc: '+50% attack speed', mul: { rapid: 1.5 } }] },
    crossbowman: { name: 'Rangers', role: 'Ranged DPS', dmgType: 'Physical', armor: 'Medium', cost: 100,
      hp: 58, dmg: 10.67, cd: 1.0, range: 7.5, speed: 2.0, size: 0.85, model: 'crossbowman', art: 'art/ranger-bow2.jpg',
      techs: [
        { id: 'pierce', name: 'Piercing Arrows', price: 200, short: 'Every 4th shot: Spell damage + 3% max HP', desc: 'Every 4th shot deals Spell damage, plus 3% of the target\'s max HP', spellEvery: 4, hpShot: 0.03 },
        { id: 'explosive', name: 'Explosive Arrows', price: 300, short: '40% splash damage around the target', desc: 'Arrows explode: other enemies within 1.2 squares of the target take 40% of the damage', blast: 0.4, blastRad: 1.2 },
        { id: 'quickdraw', name: 'Quick Draw', price: 200, desc: '+30% attack speed', mul: { rapid: 1.3 } },
        { id: 'eagleeye', name: 'Eagle Eye', price: 200, desc: '+30% range', mul: { range: 1.3 } }] },
    mortar: { name: 'Mortars', role: 'Ranged AoE DPS (min. range 3, can miss moving enemies)', dmgType: 'Physical', armor: 'Medium', cost: 200, xpNeed: 1.15,
      hp: 210, dmg: 24, cd: 3.0, burst: 3, burstGap: 0.25, range: 9, minRange: 3, speed: 1.6, size: 0.95, splash: 1.5, groundOnly: true, aimed: true, model: 'mortar', art: 'art/mortar-shell2.jpg',
      techs: [
        { id: 'airburst', name: 'Airburst', price: 200, short: 'Every 8 s: 3x damage shell at flying units', desc: 'Every 8 s each mortar also fires a powerful shell at a flying enemy (3x the damage of a normal shell). It hits all flying enemies within 3 squares and has double range', airburst: 3, airburstR: 3, airburstRange: 2, airburstCd: 8 },
        { id: 'napalm', name: 'Napalm', price: 300, short: 'First shell burns the ground for 4 s', desc: 'The first shell of each attack sets the ground on fire for 4 s. Enemies on the ground inside take 25% of a shell\'s damage every second as Spell damage', napalm: 0.25, napalmT: 4 },
        { id: 'heavyshells', name: 'Heavy Shells', price: 200, short: '+30% hit radius', desc: 'Shells hit a 30% larger radius', mul: { splash: 1.3 } },
        { id: 'fastloading', name: 'Fast Loading', price: 200, desc: '+25% attack speed', mul: { rapid: 1.25 } }] },
    priest: { name: 'Field Priest', role: 'Healer', dmgType: 'Spell', armor: 'Light', cost: 100, xpMult: 1.5, xpNeed: 1.25,
      hp: 170, dmg: 22.5, cd: 1.33, range: 6, speed: 2.0, size: 0.75, heal: 50, healCd: 2.08, healRange: 6.75, model: 'priest', art: 'art/priest-cross.jpg',
      techs: [
        { id: 'barrier', name: 'Barrier', price: 200, short: 'Every 7 s: magic armor zone on a hurt ally', desc: 'Every 7 s, places a barrier on the ally with the lowest HP % within 6 squares. It stays in place for 5 s, and allies inside it have magic armor (40% less Spell damage)', barrier: true, barrierR: 3.5, barrierReach: 6, barrierCd: 7, barrierDur: 5 },
        { id: 'angel', name: 'Guardian Angel', price: 200, short: 'Heals as an angel for 5 s after death', desc: 'When a Field Priest dies it becomes an angel for 5 s. The angel cannot be harmed and heals twice as fast, 50% more each time', angel: 1.5, angelT: 5 },
        { id: 'greaterheal', name: 'Greater Healing', price: 200, short: '+50% healing', desc: 'Heals 50% more', mul: { heal: 1.5 } },
        { id: 'holywrath', name: 'Holy Wrath', price: 100, desc: '+100% damage', mul: { dmg: 2 } }] },
    greatsword: { name: 'Slayers', role: 'Melee DPS', dmgType: 'Physical', armor: 'Light', cost: 200,
      hp: 490, dmg: 148, cd: 2.14, range: 1.1, speed: 2.0, size: 1.1, model: 'greatsword', art: 'art/slayer-axe.jpg',
      techs: [
        { id: 'execution', name: 'Execution', price: 300, short: '+50% damage. Charges and spins after a kill', desc: '+50% damage. After a kill, the Slayer charges at the enemy with the lowest HP % within 10 squares and hits every enemy within 2 squares in a full spin. 5 s cooldown', charge: 10, chargeSpeed: 14, chargeCd: 5, whirl: 2, mul: { dmg: 1.5 } },
        { id: 'bleed', name: 'Deep Wounds', price: 200, short: 'Attacks bleed for 50% damage, stacks 3x', desc: 'Every attack makes the target bleed for 50% of the damage over 5 s, up to 3 stacks. Armor does not reduce it', bleed: 0.5, bleedT: 5, bleedMax: 3 },
        { id: 'bloodlust', name: 'Bloodlust', price: 200, short: 'Heals for 25% of damage dealt', desc: 'Heals for 25% of the damage it deals', leech: 0.25 },
        { id: 'fleetfoot', name: 'Fleet Foot', price: 100, short: '+50% move speed', desc: 'Moves 50% faster', mul: { speed: 1.5 } }] },
    // Catapult: beleiringsunit (Aron 23.12). Dobbel skade på borgen, men kan ikke treffe fiender nærmere enn minRange.
    catapult: { name: 'Catapult', role: 'Siege AoE (2x damage to castles, min. range 4, can miss moving enemies)', dmgType: 'Physical', armor: 'Medium', cost: 400,
      hp: 1620, dmg: 300, cd: 3.4, range: 12.75, minRange: 4, castleMult: 2, speed: 0.9, size: 1.1, splash: 2.0, groundOnly: true, aimed: true, model: 'catapult', art: 'art/catapult-boulder.jpg',
      techs: [
        { id: 'shatter', name: 'Shatter', price: 400, short: '+50% damage and removes armor', desc: '+50% damage, boulders fly 50% faster, and they remove all armor from everything they hit for the rest of the battle', shatter: true, shotSpeed: 1.5, mul: { dmg: 1.5 } },
        { id: 'firestorm', name: 'Fire Boulder', price: 300, short: 'Splits into 3 burning pieces, 40% damage each', desc: 'The boulder burns and breaks into 3 pieces on impact. Each one lands 2 squares away and deals 40% of the damage within 1.5 squares', shards: 3, shardDmg: 0.4, shardR: 1.5, shardAt: 2 },
        { id: 'heavyboulders', name: 'Heavy Boulders', price: 200, short: '+35% hit radius', desc: 'Boulders hit a 35% larger radius', mul: { splash: 1.35 } },
        { id: 'fastloading', name: 'Fast Loading', price: 200, desc: '+25% attack speed', mul: { rapid: 1.25 } }] },

    // ---- Wildwood ----
    barkbear: { name: 'Bears', role: 'Tank', dmgType: 'Physical', armor: 'Light', cost: 200, xpMult: 1.5,
      hp: 870, dmg: 49, cd: 1.77, range: 0.9, speed: 2.0, size: 1.15, model: 'barkbear', art: 'art/barkbear-paw.jpg',
      techs: [
        { id: 'roar', name: 'Roar', price: 200, short: 'Every 6 s: taunts enemies, -40% damage taken', desc: 'Taunt: every 6 s the bear roars and forces enemies within 4 squares to attack it for 3 s. It takes 40% less damage meanwhile', taunt: 4, tauntGuard: 0.4, tauntDur: 3, tauntCd: 6 },
        { id: 'slam', name: 'Ground Slam', price: 200, short: 'Every 3rd attack: hits an area and stuns 0.8 s', desc: 'Every 3rd attack slams both paws into the ground: it hits all enemies within 2 squares and stuns them for 0.8 s', slam: 2, slamStun: 0.8 },
        { id: 'thickhide', name: 'Thick Hide', price: 200, desc: '+30% HP', mul: { hp: 1.3 } },
        { id: 'maul', name: 'Maul', price: 200, desc: '+75% damage', mul: { dmg: 1.75 } }] },
    wolfpack: { name: 'Wolves', role: 'Melee DPS', dmgType: 'Physical', armor: 'Light', cost: 100,
      hp: 740, dmg: 77, cd: 0.8, range: 0.9, speed: 3.36, size: 0.75, pack: 6, model: 'wolf', art: 'art/wolfpack-jaws2.jpg',
      techs: [
        { id: 'frenzy', name: 'Frenzy', price: 200, short: 'Per dead wolf: +35% attack speed, +10% damage', desc: 'Each time a wolf dies, the remaining wolves in its squad attack 35% faster and deal 10% more damage. This stacks', packRage: 0.35, packDmg: 0.1 },
        { id: 'pounce', name: 'Pounce', price: 200, short: 'Leaps 6 squares for 2x damage', desc: 'Wolves leap over other units at an enemy up to 6 squares away and bite for 2x damage. 8 s cooldown', pounce: 6, pounceDmg: 2, pounceCd: 8, chargeSpeed: 12 },
        { id: 'tasteofblood', name: 'Taste of Blood', price: 200, short: 'Heals for 25% of damage dealt', desc: 'Heals for 25% of the damage it deals', leech: 0.25 },
        { id: 'elusive', name: 'Elusive', price: 100, short: '-30% projectile damage', desc: '-30% damage from projectiles', projectileResist: 0.3 }] },
    // Gargoyle: tre flygende steinfigurer som skyter rød laser fra øynene (Aron 22.12, erstatter Grove)
    gargoyle: { name: 'Gargoyles', role: 'Flying ranged DPS', dmgType: 'Spell', armor: 'Medium', cost: 200, flying: true,
      hp: 137, dmg: 19.8, cd: 1.2, range: 5.25, speed: 2.4, size: 0.8, splits: true, model: 'gargoyle', art: 'art/gargoyle-head.jpg',
      techs: [
        { id: 'gaze', name: 'Burning Gaze', price: 300, desc: '+50% attack speed', mul: { rapid: 1.5 } },
        { id: 'stoneskin', name: 'Stoneskin', price: 200, short: 'Blocks a hit, returns after 10 s unharmed', desc: 'Blocks the first hit completely. The stone skin grows back after 10 s without taking damage. Burning, bleeding and poison do not break it', stoneskin: 10 },
        { id: 'graniteskin', name: 'Granite Heart', price: 200, desc: '+30% HP', mul: { hp: 1.3 } },
        { id: 'farsight', name: 'Far Sight', price: 100, desc: '+30% range', mul: { range: 1.3 } }] },
    // Marksman: to armbrøstskyttere som skyter sakte, langt og hardt (Aron 23.12, erstatter Berserker). cd 4 = 75 % tregere enn Ranger, range = det dobbelte.
    marksman: { name: 'Marksmen', role: 'Long range DPS', dmgType: 'Physical', armor: 'Medium', cost: 300,
      hp: 300, dmg: 195, cd: 4.01, range: 15, speed: 1.8, spread: true, size: 1.0, model: 'marksman', art: 'art/marksman-crossbow3.jpg',
      techs: [
        { id: 'tipped', name: 'Tipped Arrows', price: 300, short: 'First shot poisons for 125% extra damage', desc: 'The first shot each Marksman fires at a new target poisons it: 125% extra damage as Spell damage over 5 s', poison: 1.25, poisonT: 5 },
        { id: 'skewer', name: 'Skewer', price: 300, short: 'Bolts pierce 3 squares behind the target', desc: 'Bolts go straight through: enemies in a line up to 3 squares behind the target take full damage too', skewer: 3 },
        { id: 'quickreload', name: 'Quick Reload', price: 200, desc: '+25% attack speed', mul: { rapid: 1.25 } },
        { id: 'skyhunter', name: 'Sky Hunter', price: 100, short: '+60% damage to flying', desc: '+60% damage to flying units', mul: { air: 1.6 } }] },
    owl: { name: 'Eagles', role: 'Flying melee DPS (attacks flying units first, +50% damage vs flying)', dmgType: 'Physical', armor: 'Light', cost: 300, flying: true,
      hp: 525, dmg: 54, cd: 0.9, range: 1.0, speed: 3.2, size: 0.9, vsFlying: 1.5, huntsFlying: true, model: 'owl', art: 'art/greateagle-claws.jpg',
      techs: [
        { id: 'vanish', name: 'Vanish', price: 300, short: 'At 25% HP: hides and heals 60%, once', desc: 'At 25% HP the eagle fades and regains 60% of its HP: all enemies lose it as a target and cannot pick it for 5 s. Once per battle', vanish: 0.25, vanishDur: 5, vanishHeal: 0.6 },
        { id: 'dive', name: 'Dive', price: 200, short: 'Every 10 s: dives, then 3 fast, strong attacks', desc: 'Dives at the nearest enemy within 12 squares, flying enemies first. The next 3 attacks are twice as fast and deal 50% more damage. 10 s cooldown', dive: 12, diveCd: 10, diveDmg: 1.5, chargeSpeed: 14 },
        { id: 'razortalons', name: 'Razor Talons', price: 200, desc: '+30% attack speed', mul: { rapid: 1.3 } },
        { id: 'feast', name: 'Feast', price: 200, short: 'Heals for 30% of damage dealt', desc: 'Heals for 30% of the damage it deals', leech: 0.3 }] },

    // ---- Ash Order ----
    cinderknight: { name: 'Cinder Knights', role: 'Tank (thorns: melee attackers take 30% back)', dmgType: 'Spell', armor: 'Heavy', magicArmor: true, cost: 300, xpMult: 1.5,
      hp: 860, dmg: 22, cd: 1.0, range: 0.9, speed: 1.9, size: 1.0, thorns: 0.3, model: 'cinderknight', art: 'art/cinderknight-shield2.jpg',
      techs: [
        { id: 'sunder', name: 'Sunder Armor', price: 300, short: 'Removes armor nearby, returns 90% melee damage', desc: 'Enemies within 5 squares lose all their armor. Melee attackers take 90% of their damage back', sunder: 5, thorns: 0.9 },
        { id: 'lash', name: 'Flame Lash', price: 300, short: '+2 range, +60% damage. Ground only', desc: 'Attacks reach 2 squares farther and deal 60% more damage. Cannot hit flying units', reach: 2, mul: { dmg: 1.6 } },
        { id: 'moltenblade', name: 'Molten Blade', price: 100, desc: '+100% damage', mul: { dmg: 2 } },
        { id: 'everburning', name: 'Everburning', price: 200, short: 'Regains 1% HP per second', desc: 'Regains 1% of its max HP every second', regen: 0.01 }] },
    // Golem (het Ogre til 26.12, id-en er fortsatt ogre): stor og treg, slår i bakken så flere fiender rundt målet blir truffet
    ogre: { name: 'Golem', role: 'Melee AoE DPS', dmgType: 'Physical', armor: 'Medium', cost: 400,
      hp: 2300, dmg: 155, cd: 1.6, range: 1.2, speed: 1.44, size: 1.98, splash: 1.2, radius: 0.8, model: 'ogre', art: 'art/golem-head.jpg',
      techs: [
        { id: 'quake', name: 'Earthshaker', price: 400, short: '+60% damage, +50% hit radius', desc: '+60% damage, and every smash hits a 50% larger radius', mul: { splash: 1.5, dmg: 1.6 } },
        { id: 'spellward', name: 'Spell Ward', price: 200, short: '-75% Spell damage taken', desc: 'Takes 75% less Spell damage. The Golem glows when it blocks', spellWard: 0.75 },
        { id: 'rampage', name: 'Rampage', price: 300, desc: '+25% attack speed', mul: { rapid: 1.25 } },
        { id: 'regeneration', name: 'Regeneration', price: 200, short: 'Regains 1% HP per second', desc: 'Regains 1% of its max HP every second', regen: 0.01 }] },
    flamepriest: { name: 'Mage', role: 'Ranged AoE DPS (attacks slow enemies by 20%)', dmgType: 'Spell', armor: 'Light', cost: 300,
      hp: 720, dmg: 92, chill: 0.2, chillT: 1.5, cd: 1.6, range: 6.75, speed: 1.9, size: 0.95, splash: 1.4, model: 'flamepriest', art: 'art/archmage-staff2.jpg',
      techs: [
        { id: 'beam', name: 'Arcane Beam', price: 300, short: 'Every 6 s: laser through enemies, 120% damage', desc: 'Every 6 s fires a laser at the enemy farthest away. It deals 120% damage to every enemy in its path', beam: 1.2, beamCd: 6, beamFirst: 3, beamW: 0.25 },
        { id: 'paralyze', name: 'Paralyze', price: 300, short: 'Every 8 s: stuns a group for 1.5 s', desc: 'Every 8 s stuns the largest group of enemies in range for 1.5 s (radius 2)', paralyze: 1.5, paralyzeR: 2, paralyzeCd: 8 },
        { id: 'wildfire', name: 'Wildfire', price: 200, short: '+40% hit radius', desc: 'Attacks hit a 40% larger radius', mul: { splash: 1.4 } },
        { id: 'quickcast', name: 'Quick Cast', price: 200, desc: '+25% attack speed', mul: { rapid: 1.25 } }] },
    dragon: { name: 'Dragon', role: 'Flying ranged DPS', dmgType: 'Physical', armor: 'Heavy', cost: 400, flying: true,
      hp: 1900, dmg: 52, maxHpDmg: 0.04, cd: 1.6, range: 5.25, speed: 1.92, size: 1.275, splash: 1.6, radius: 1.3, model: 'dragon', art: 'art/dragon-fire.jpg',
      techs: [
        { id: 'dragonfire', name: 'Scorching Fire', price: 200, short: 'Fire hits a 3 squares wide strip', desc: 'The fire washes over the target: it also hits all enemies in a strip 3 squares wide, reaching 1 square farther behind it', wash: 1, washW: 3 },
        { id: 'stream', name: 'Inferno Breath', price: 400, short: 'Constant fire, up to +100% damage', desc: 'Breathes fire without pause instead of fireballs. The damage grows by 12% every second on the same target, up to +100%, and starts over when the target dies', stream: 4, ramp: 0.12, rampMax: 1 },
        { id: 'scales', name: 'Ancient Scales', price: 200, short: '-40% Spell damage taken', desc: 'Magic armor: takes 40% less Spell damage', magic: true },
        { id: 'fury', name: 'Fury', price: 200, desc: '+20% attack speed', mul: { rapid: 1.2 } }] },   // radius = hitbox (1.3 = ca. 2,6 ruter bred)
    // Pit Fiend: demon som kaster store ildkuler (range magic)
    pitfiend: { name: 'Pit Fiend', role: 'Ranged summoner DPS', dmgType: 'Spell', armor: 'Medium', magicArmor: true, cost: 400,
      hp: 654, dmg: 56, cd: 2.0, range: 8.25, speed: 1.36, size: 1.445, radius: 0.8, model: 'pitfiend', art: 'art/pitfiend-horns.jpg',
      imps: { type: 'imp', count: 3, every: 5, max: 12, hp: 0.18, dmg: 0.2125 },   // hp og dmg er andeler av Pit Fiendens egne, max = levende samtidig per Pit Fiend
      techs: [
        { id: 'infernal', name: 'Infernal Comet', price: 400, short: 'Every 10 s: comet for 8% max HP, leaves an Infernal', desc: 'As soon as an enemy is in range, and then every 10 s, a green comet strikes the largest group of enemies for 8% of their max HP (radius 2.5) and leaves an Infernal for 15 s, which burns all enemies within 2.5 squares',
          comet: 10, cometFall: 0.9, cometR: 2.5, cometHp: 0.08, cometReach: 14 },   // hvert 10. s, den første så snart en fiende er innen rekkevidde (Aron 25.12). cometHp = andel av målets max HP
        { id: 'implosion', name: 'Implosion', price: 200, short: 'Imps and Infernals explode when they die', desc: 'Imps explode when they die for 50% of the Pit Fiend\'s damage within 1.4 squares. Infernals explode for 200% within 2.5 squares', implode: 0.5, implodeR: 1.4, implodeBig: 2, implodeBigR: 2.5 },
        { id: 'fastsummon', name: 'Fast Summoning', price: 200, short: '-25% summon cooldown', desc: '-25% cooldown on summoning Imps and Infernals', haste: 0.25 },
        { id: 'souldrain', name: 'Soul Drain', price: 100, short: 'Pit Fiend and summons heal 30% of damage', desc: 'The Pit Fiend, its Imps and its Infernals heal for 30% of the damage they deal', leech: 0.3 }],   // hvert 10. s, den første så snart en fiende er innen rekkevidde (Aron 25.12). cometHp = andel av målets max HP
      infernal: { hp: 0.5, dmg: 0.2, burn: 0.1, burnR: 2.5 } },   // andeler av Pit Fiendens egne. burn = skade per sekund i auraen
  },

  // ---------- Helter (Aron 26.12) ----------
  // Hver spiller velger én helt før matchen. Helten er en egen figur på banen som kan flyttes gratis hver runde, og den blir sterkere for hver runde (ARENA.heroGrow).
  // base = tallene heltens evner bruker. Talents velges i runde 2, 5 og 8 (tre lister med tre valg): add legges til base og blir sterkere for hver runde, set legges til som det er.
  // {tall} og {tall%} i tekstene fylles inn med talentets styrke i runden man er i.
  // renown = hvordan helten vokser av å gjøre det bra: hvert poeng er 0,1 % sterkere hovedevne, opp til cap prosent. Det varer hele matchen.
  heroes: {
    warlord: { pic: 'art/hero-warlord.webp', name: 'Warlord', hero: true, grow: 0.6, role: 'Melee hero: strengthens melee units near him', dmgType: 'Physical', armor: 'Heavy', cost: 200,
      hp: 1000, dmg: 90, cd: 1.2, range: 1.1, speed: 2.1, size: 1.35, model: 'warlord', color: '#c8553d', icon: 'M4 21 17 8M14 4l6 6M15 9l5-5M4 3l16 18M4 3v5M4 3h5',
      base: { auraR: 5, auraDmg: 0.25 }, skill: 'Battle Aura', skillDesc: 'Melee units within 5 squares deal 25% more damage',
      renown: { cap: 60, kill: 8, desc: 'Every enemy killed by a unit in the aura makes the aura 0.8% stronger' },
      talents: [
        [{ id: 'drums', name: 'War Drums', desc: 'Units in the aura attack {auraRapid%} faster', add: { auraRapid: 0.18 } }, { id: 'ironwill', name: 'Iron Will', desc: 'Units in the aura take {auraLess%} less damage', add: { auraLess: 0.15 } }, { id: 'banner', name: 'Great Banner', desc: 'The aura reaches 3 squares farther and also works on ranged units', set: { auraR: 3, auraAll: 1 } }],
        [{ id: 'cleave', name: 'Cleave', desc: 'His attacks hit all enemies within 2 squares and deal {dmg%} more damage', set: { cleave: 2 }, add: { dmg: 0.25 } }, { id: 'bloodoath', name: 'Blood Oath', desc: 'Units in the aura heal for {auraLeech%} of the damage they deal', add: { auraLeech: 0.15 } }, { id: 'march', name: 'Forced March', desc: 'Units in the aura move {auraSpeed%} faster and attack {auraRapid%} faster', add: { auraSpeed: 0.35, auraRapid: 0.15 } }],
        [{ id: 'warcry', name: 'War Cry', desc: 'Every 10 s he stuns all enemies within 4 squares for {cry} s', set: { cryR: 4 }, add: { cry: 1 } }, { id: 'rally', name: 'Rally', desc: 'Units in the aura regain {auraRegen%} of their max HP every second', add: { auraRegen: 0.012 } }, { id: 'champion', name: 'Champion', desc: '{hp%} more HP and {dmg%} more damage for the Warlord', add: { hp: 0.25, dmg: 0.25 } }]
      ] },
    warden: { pic: 'art/hero-warden.webp', name: 'Warden', hero: true, grow: 0.62, role: 'Tank hero: a moving shield protects units near him', dmgType: 'Physical', armor: 'Heavy', cost: 200, magicArmor: true,
      hp: 790, dmg: 40, cd: 1.2, range: 1.0, speed: 1.9, size: 1.35, model: 'warden', color: '#9aa3ad', icon: 'M12 2l8 3v6c0 6-4 9-8 11-4-2-8-5-8-11V5zM12 6v12M8 10h8',
      base: { shield: 0.4, shieldR: 3, shieldCd: 12 }, skill: 'Aegis', skillDesc: 'A shield around him absorbs damage to all allies within 3 squares, up to 40% of his HP. It returns 12 s after it breaks',
      renown: { cap: 80, absorb: 50, desc: 'Every time the shield has absorbed its full strength, it becomes 5% stronger' },
      talents: [
        [{ id: 'widedome', name: 'Wide Aegis', desc: 'The shield reaches 1.5 squares farther and absorbs {shield%} of his HP more', set: { shieldR: 1.5 }, add: { shield: 0.12 } }, { id: 'tempered', name: 'Tempered', desc: 'The shield absorbs {shield%} of his HP more', add: { shield: 0.25 } }, { id: 'quickward', name: 'Quick Ward', desc: 'The shield returns 5 s sooner', set: { shieldCd: -5 } }],
        [{ id: 'reflect', name: 'Reflection', desc: '{reflect%} of the absorbed damage hits the attacker', add: { reflect: 0.25 } }, { id: 'mending', name: 'Mending Light', desc: 'Allies inside the shield regain {domeRegen%} of their max HP every second', add: { domeRegen: 0.012 } }, { id: 'spellshell', name: 'Spell Shell', desc: 'Allies inside have magic armor (40% less Spell damage), and the shield absorbs {shield%} of his HP more', set: { domeMagic: 1 }, add: { shield: 0.1 } }],
        [{ id: 'burst', name: 'Shatterburst', desc: 'When the shield breaks, enemies within 4 squares take {burst}x his damage as Spell damage and are stunned for 1.5 s', set: { burstR: 4 }, add: { burst: 3 } }, { id: 'second', name: 'Second Aegis', desc: 'The first time the shield breaks in a battle, it returns at once', set: { again: 1 } }, { id: 'colossus', name: 'Colossus', desc: '{hp%} more HP, which also makes the shield stronger', add: { hp: 0.2 } }]
      ] },
    warlock: { pic: 'art/hero-warlock.webp', name: 'Warlock', hero: true, grow: 0.42, role: 'Ranged hero: summons ghouls and raises the dead', dmgType: 'Spell', armor: 'Light', cost: 200,
      hp: 400, dmg: 30, cd: 1.5, range: 7, speed: 1.8, size: 1.15, model: 'warlock', color: '#6fae5c', icon: 'M12 3c-5 0-8 3-8 7 0 3 2 4 2 6h12c0-2 2-3 2-6 0-4-3-7-8-7zM9 11h.5M14.500 11h.5M9 20h6M10 16v4M14 16v4',
      base: { ghouls: 2, ghoulEvery: 8, minion: 0, raise: 1, raiseEvery: 5, raiseHp: 0.22, raiseLife: 12 }, skill: 'Raise the Dead', skillDesc: 'Summons 2 ghouls every 8 s. Every 5 s he raises a unit that died near him, friend or enemy, with 22% of its strength for 12 s',
      renown: { cap: 80, raise: 12, desc: 'Every unit he raises makes all his creatures 1.2% stronger' },
      talents: [
        [{ id: 'pack', name: 'Hungry Pack', desc: 'Summons 1 more ghoul each time', set: { ghouls: 1 } }, { id: 'gravestrength', name: 'Grave Strength', desc: 'All his creatures have {minion%} more HP and damage', add: { minion: 0.3 } }, { id: 'ritual', name: 'Swift Ritual', desc: 'Summons ghouls 3 s sooner and raises the dead 1 s sooner', set: { ghoulEvery: -3, raiseEvery: -1 } }],
        [{ id: 'massgrave', name: 'Mass Grave', desc: 'Raises 2 units at a time', set: { raise: 1 } }, { id: 'longnight', name: 'Long Night', desc: 'Raised units stay 8 s longer and have {raiseHp%} more of their strength', set: { raiseLife: 8 }, add: { raiseHp: 0.08 } }, { id: 'siphon', name: 'Soul Siphon', desc: 'His creatures heal for {minionLeech%} of the damage they deal', add: { minionLeech: 0.5 } }],
        [{ id: 'corpseburst', name: 'Corpse Burst', desc: 'His creatures explode when they die for {corpse}x his damage within 1.8 squares', add: { corpse: 0.8 } }, { id: 'lich', name: 'Lich Form', desc: '{hp%} more HP and {dmg%} more damage for the Warlock', add: { hp: 0.2, dmg: 0.15 } }, { id: 'overlord', name: 'Overlord', desc: 'Raised units have {raiseHp%} more of their strength', add: { raiseHp: 0.2 } }]
      ] },
    assassin: { off: true /* tatt ut for nå (Aron 26.12) */, name: 'Assassin', hero: true, role: 'Melee hero: strikes the enemy back line', dmgType: 'Physical', armor: 'Light', cost: 200,
      hp: 650, dmg: 95, cd: 0.9, range: 0.9, speed: 3.2, size: 1.1, model: 'assassin', color: '#4a4152', icon: 'M14 3l7-1-1 7L8 21l-5-5zM3 13l8 8M2 22l3-3',
      base: { step: 1.2, stepCd: 6 }, skill: 'Shadow Step', skillDesc: 'Starts the battle unseen and appears behind the unit farthest back in the enemy army. When it dies she steps to the next one, at most every 6 s',
      renown: { cap: 100, own: 25, desc: 'Every kill she makes gives her 2.5% more damage' },
      talents: [
        [{ id: 'ambush', name: 'Ambush', desc: 'The first attack after each step deals {ambush%} more damage', add: { ambush: 1.5 } }, { id: 'venom', name: 'Venom', desc: 'Attacks poison the target for {venom%} of the damage over 4 s as Spell damage', add: { venom: 0.35 } }, { id: 'evasion', name: 'Evasion', desc: 'She takes {less%} less damage', add: { less: 0.2 } }],
        [{ id: 'quickshadow', name: 'Quick Shadows', desc: 'Shadow Step is ready 3 s sooner', set: { stepCd: -3 } }, { id: 'smoke', name: 'Smoke Bomb', desc: 'After every kill she cannot be targeted for {smoke} s', add: { smoke: 1.5 } }, { id: 'execute', name: 'Executioner', desc: 'Deals {execute%} more damage to enemies below 40% HP', add: { execute: 0.6 } }],
        [{ id: 'knives', name: 'Fan of Knives', desc: 'Every attack hits all enemies within 2 squares', set: { cleave: 2 } }, { id: 'lifedrink', name: 'Life Drinker', desc: 'Heals for {leech%} of the damage she deals', add: { leech: 0.25 } }, { id: 'deathmark', name: 'Death Mark', desc: '{dmg%} more damage', add: { dmg: 0.45 } }]
      ] },
    wizard: { pic: 'art/hero-wizard.webp', name: 'Wizard', hero: true, grow: 0.45, role: 'Ranged hero: area spells', dmgType: 'Spell', armor: 'Light', cost: 200,
      hp: 520, dmg: 40, cd: 1.4, range: 7.5, speed: 1.8, size: 1.15, model: 'wizard', color: '#7a5cc0', icon: 'M12 2l2.500 6.500L21 11l-6.500 2.500L12 20l-2.500-6.500L3 11l6.500-2.500zM19 16v5M16.500 18.500h5',
      base: { spell: 2.2, spellR: 2, spellEvery: 6, spells: 1 }, skill: 'Meteor', skillDesc: 'Every 6 s a meteor hits the largest group of enemies on the ground: 2.2x his damage within 2 squares. Cannot hit flying units',
      renown: { cap: 80, hit: 5, desc: 'Every enemy hit by his spells makes the spells 0.5% stronger' },
      talents: [
        [{ id: 'frost', name: 'Frostfall', desc: 'Meteors slow enemies by {spellSlow%} for 3 s, both movement and attacks', add: { spellSlow: 0.4 } }, { id: 'bigmeteor', name: 'Great Meteor', desc: 'Meteors hit a {spellWide%} larger radius', add: { spellWide: 0.3 } }, { id: 'focus', name: 'Focus', desc: 'Casts meteors 1.5 s sooner', set: { spellEvery: -1.5 } }],
        [{ id: 'chain', name: 'Chain Lightning', desc: 'Every 5 s lightning jumps between 4 enemies and deals {chain}x his damage to each', set: { chains: 4 }, add: { chain: 0.8 } }, { id: 'scorch', name: 'Scorched Earth', desc: 'Meteors leave a fire for 4 s that deals {scorch%} of the meteor\'s damage every second', add: { scorch: 0.18 } }, { id: 'arcaneskin', name: 'Arcane Skin', desc: '{hp%} more HP, and he takes {less%} less damage', add: { hp: 0.4, less: 0.15 } }],
        [{ id: 'storm', name: 'Meteor Storm', desc: 'Casts 2 more meteors each time, at other groups of enemies. Each deals 25% less damage', set: { spells: 2, spellCut: 0.25 } }, { id: 'overload', name: 'Overload', desc: 'Spells deal {spellUp%} more damage', add: { spellUp: 0.5 } }, { id: 'timestop', name: 'Time Stop', desc: 'Meteors stun enemies for {spellStun} s', add: { spellStun: 1.5 } }]
      ] },
    warmonger: { pic: 'art/hero-warmonger.webp', name: 'Warmonger', hero: true, grow: 0.55, role: 'Melee hero: earns gold from kills', dmgType: 'Physical', armor: 'Medium', cost: 200,
      hp: 1000, dmg: 100, cd: 1.3, range: 1.1, speed: 2.1, size: 1.3, model: 'warmonger', color: '#8a5a32', icon: 'M12 3a9 9 0 1 0 .1 0M12 7v10M15 9c-1-1-6-1.500-6 1s6 1.500 6 4-5 2-6 1',
      base: { bounty: 0.06 }, skill: 'Spoils of War', skillDesc: 'While he is alive, you earn 6% of the price of every enemy your units kill',
      renown: { cap: 100, gold: 0.4, desc: 'Every 25 gold he earns gives him 1% more HP and damage' },
      talents: [
        [{ id: 'plunder', name: 'Plunder', desc: 'His own kills pay {ownBounty%} more of the price', add: { ownBounty: 0.15 } }, { id: 'siegepay', name: 'Siege Pay', desc: 'You earn {siege} gold when your units destroy the enemy castle', add: { siege: 100 } }, { id: 'thickarmor', name: 'Bought Armor', desc: '{hp%} more HP', add: { hp: 0.4 } }],
        [{ id: 'taxes', name: 'War Taxes', desc: 'You earn {tax} gold after every battle', add: { tax: 80 } }, { id: 'greed', name: 'Greed', desc: 'All kills pay {bounty%} more of the price', add: { bounty: 0.03 } }, { id: 'heavyaxe', name: 'Heavy Mace', desc: 'His attacks hit all enemies within 2 squares and deal {dmg%} more damage', set: { cleave: 2 }, add: { dmg: 0.2 } }],
        [{ id: 'warchest', name: 'Bonus Pay', desc: 'All your units deal {armyDmg%} more damage while he is alive', add: { armyDmg: 0.12 } }, { id: 'ransom', name: 'Royal Ransom', desc: 'Kills of enemies at level 2 or higher pay {rich%} more of the price', add: { rich: 0.1 } }, { id: 'bloodmoney', name: 'Blood Money', desc: '{hp%} more HP and {dmg%} more damage', add: { hp: 0.25, dmg: 0.25 } }]
      ] }
  },

  // Imps og Infernals forsvinner etter så mange sekunder (Aron 25.12, varte før hele kampen)
  summonLife: { imp: 15, infernal: 15, ghoul: 20 },
  // Figurer som bare dukker opp i kamp (kan ikke kjøpes)
  summons: {
    imp: { name: 'Imp', role: 'Summoned melee', dmgType: 'Spell', armor: 'Light', cd: 1.0, range: 0.8, speed: 2.8, size: 0.7, model: 'imp' },
    infernal: { name: 'Infernal', role: 'Summoned tank (burning aura)', dmgType: 'Spell', armor: 'Heavy', cd: 1.6, range: 1.0, speed: 1.5, size: 1.4, model: 'infernal' },
    ghoul: { name: 'Ghoul', role: 'Summoned melee', dmgType: 'Physical', armor: 'Light', cd: 1.0, range: 0.8, speed: 2.6, size: 0.85, model: 'ghoul' },
    angel: { name: 'Angel', role: 'Spirit healer', dmgType: 'Spell', armor: 'Light', cd: 1.3, range: 6, speed: 0, size: 0.8, model: 'angel', healRange: 6.75, healCd: 1.04 }
  },

  abilities: {
    none:     { name: 'None',           desc: 'No special ability.' },
    speed:    { name: 'Speed',          desc: 'Moves faster than normal.' },
    flying:   { name: 'Flying',         desc: 'Only ranged units can hit it. Mortars cannot.' },
    swarm:    { name: 'Swarm',          desc: 'Double the count, half the HP. AoE pays off.' },
    swarmfly: { name: 'Flying swarm',   desc: 'Flying, double the count and less HP.' },
    shield:   { name: 'Shield',         desc: 'A shield absorbs the first hits.' },
    stealth:  { name: 'Stealth',        desc: 'Invisible for 2 s after the first hit, unless a Watchtower is near.' },
    split:    { name: 'Split on death', desc: 'Splits into two small enemies when it dies.' },
    charge:   { name: 'Charge',         desc: 'Charges in and stuns the first unit for 1 s.' },
    regen:    { name: 'Regen',          desc: 'Regains HP every second.' },
    burn:     { name: 'Burn aura',      desc: 'Burns all units around it.' },
    rage:     { name: 'Rage',           desc: '+50% damage below half HP.' },
    frontal:  { name: 'Front armor',    desc: 'Takes 50% less damage from units in front of it.' },
    minionheal: { name: 'Minions healer', desc: 'Each living minion heals the boss.' },
    mindcontrol: { name: 'Mind control', desc: 'Takes control of one unit for 5 s, every 10 s.' }
  },

  // Standardverdier per ability. hpMul holder power budget omtrent likt mellom variants.
  abilityDefaults: {
    none: { hpMul: 1 },
    speed: { hpMul: 0.9, speedMul: 1.3 },
    flying: { hpMul: 0.85, flying: true },
    swarm: { hpMul: 0.42, countMul: 2 },
    swarmfly: { hpMul: 0.35, countMul: 2, flying: true },
    shield: { hpMul: 0.9, shieldFrac: 0.36 },
    stealth: { hpMul: 0.9, stealth: true },
    split: { hpMul: 0.7, split: 2, splitFrac: 0.35 },
    charge: { hpMul: 0.95, charge: 1.0 },
    regen: { hpMul: 0.85, regen: 0.02 },
    burn: { hpMul: 0.85, burn: 0.5, burnRadius: 2 },
    rage: { hpMul: 0.9, rage: 1.5 },
    frontal: { hpMul: 1, frontal: 0.5 },
    minionheal: { hpMul: 1, minionHeal: 0.004 },
    mindcontrol: { hpMul: 1, mindControl: true }
  },

  // Mercenaries: kjøpes for Essence i build phase og går inn på motstanderens lane med neste wave.
  // income = ekstra gold i income for avsenderen resten av matchen. leak = King-skade hvis den slipper gjennom.
  mercenaries: {
    snatcher: { name: 'Snatcher', armor: 'Light', dmgType: 'Slashing', cost: 20, income: 2, hp: 180, dmg: 12, cd: 0.9, range: 0.9, speed: 1.8, bounty: 4, leak: 1, size: 0.9 },
    archer:   { name: 'Archer', armor: 'Medium', dmgType: 'Piercing', cost: 30, income: 3, hp: 240, dmg: 18, cd: 1.1, range: 3.2, speed: 1.3, bounty: 6, leak: 1, size: 1 },
    brute:    { name: 'Brute', armor: 'Heavy', dmgType: 'Slashing', cost: 50, income: 5, hp: 600, dmg: 30, cd: 1.3, range: 0.9, speed: 1.2, bounty: 10, leak: 2, size: 1.2 },
    hexer:    { name: 'Hexer', armor: 'Medium', dmgType: 'Spell', cost: 60, income: 6, hp: 520, dmg: 34, cd: 1.2, range: 2.8, speed: 1.2, bounty: 12, leak: 2, size: 1.05 },
    wyvern:   { name: 'Wyvern', armor: 'Light', dmgType: 'Piercing', cost: 80, income: 8, hp: 640, dmg: 32, cd: 1.0, range: 2.5, speed: 1.5, bounty: 16, leak: 2, size: 1.1, flying: true },
    ogre:     { name: 'Ogre', armor: 'Heavy', dmgType: 'Spell', cost: 120, income: 12, hp: 1400, dmg: 70, cd: 1.6, range: 1.2, speed: 1.0, bounty: 24, leak: 4, size: 1.5 }
  },

  // range: Slashing-enemies slår i nærkamp, Piercing og Spell skyter litt.
  enemyRange: { Slashing: 0.9, Piercing: 3, Spell: 2.5 },

  waves: [
    { n: 1, title: 'The Opening', count: 12, hp: 60, dmg: 6, cd: 1.1, speed: 1.3, bounty: 3, leak: 1, variants: [
      { id: 'rats', name: 'Rats', armor: 'Light', dmgType: 'Piercing', ability: 'none' },
      { id: 'beatles', name: 'Beatles', armor: 'Heavy', dmgType: 'Slashing', ability: 'none' },
      { id: 'irrbloss', name: 'Will-o’-Wisps', armor: 'Medium', dmgType: 'Spell', ability: 'none' },
      { id: 'steinkryp', name: 'Stone Crawlers', armor: 'Heavy', dmgType: 'Piercing', ability: 'none' },
      { id: 'wolves', name: 'Wolves', armor: 'Light', dmgType: 'Slashing', ability: 'speed', speedMul: 1.2 }
    ]},
    { n: 2, title: 'Forest Edge', count: 12, hp: 95, dmg: 8, cd: 1.1, speed: 1.3, bounty: 4, leak: 1, variants: [
      { id: 'skogsnisser', name: 'Forest Sprites', armor: 'Medium', dmgType: 'Slashing', ability: 'none' },
      { id: 'myrer', name: 'Ant Swarm', armor: 'Light', dmgType: 'Slashing', ability: 'swarm' },
      { id: 'skallpadder', name: 'Shell Toads', armor: 'Heavy', dmgType: 'Piercing', ability: 'shield' },
      { id: 'gnister', name: 'Sparks', armor: 'Medium', dmgType: 'Spell', ability: 'speed' },
      { id: 'rustgnomer', name: 'Rust Gnomes', armor: 'Heavy', dmgType: 'Slashing', ability: 'none' }
    ]},
    { n: 3, title: 'The Bog', count: 14, hp: 130, dmg: 10, cd: 1.1, speed: 1.3, bounty: 4, leak: 1, variants: [
      { id: 'kraker', name: 'Crows', armor: 'Light', dmgType: 'Piercing', ability: 'flying' },
      { id: 'torvtroll', name: 'Peat Trolls', armor: 'Heavy', dmgType: 'Slashing', ability: 'regen' },
      { id: 'myrlys', name: 'Bog Lights', armor: 'Medium', dmgType: 'Spell', ability: 'stealth' },
      { id: 'bergrotter', name: 'Rock Rats', armor: 'Light', dmgType: 'Slashing', ability: 'split' },
      { id: 'banditter', name: 'Bandits', armor: 'Medium', dmgType: 'Piercing', ability: 'speed' }
    ]},
    { n: 4, title: 'The Scree', count: 10, hp: 240, dmg: 14, cd: 1.1, speed: 1.25, bounty: 6, leak: 1, variants: [
      { id: 'steinvarger', name: 'Stone Wolves', armor: 'Heavy', dmgType: 'Slashing', ability: 'charge' },
      { id: 'gjokeskygger', name: 'Cuckoo Shades', armor: 'Medium', dmgType: 'Spell', ability: 'burn' },
      { id: 'hoggormer', name: 'Vipers', armor: 'Light', dmgType: 'Piercing', ability: 'speed' },
      { id: 'jernbiller', name: 'Iron Beetles', armor: 'Heavy', dmgType: 'Piercing', ability: 'shield' },
      { id: 'rovfugler', name: 'Raptors', armor: 'Medium', dmgType: 'Piercing', ability: 'flying' }
    ]},
    { n: 5, title: 'First Test', count: 16, hp: 220, dmg: 14, cd: 1.1, speed: 1.3, bounty: 6, leak: 1, variants: [
      { id: 'hvepser', name: 'Wasp Swarm', armor: 'Light', dmgType: 'Piercing', ability: 'swarmfly' },
      { id: 'skjoldbiller', name: 'Shield Beetles', armor: 'Heavy', dmgType: 'Slashing', ability: 'shield' },
      { id: 'skyggeharer', name: 'Shadow Hares', armor: 'Medium', dmgType: 'Spell', ability: 'stealth' },
      { id: 'leirmenn', name: 'Clay Men', armor: 'Heavy', dmgType: 'Slashing', ability: 'split' },
      { id: 'villsvin', name: 'Wild Boars', armor: 'Medium', dmgType: 'Slashing', ability: 'charge' }
    ]},
    { n: 6, title: 'Burial Mounds', count: 14, hp: 345, dmg: 20, cd: 1.1, speed: 1.3, bounty: 7, leak: 1, variants: [
      { id: 'gravvakter', name: 'Grave Wardens', armor: 'Heavy', dmgType: 'Slashing', ability: 'regen' },
      { id: 'lyngander', name: 'Heather Spirits', armor: 'Medium', dmgType: 'Spell', ability: 'stealth' },
      { id: 'rottesverm', name: 'Rat Swarm', armor: 'Light', dmgType: 'Piercing', ability: 'swarm' },
      { id: 'basaltkjemper', name: 'Basalt Giants', armor: 'Heavy', dmgType: 'Spell', ability: 'split' },
      { id: 'ravner', name: 'Ravens', armor: 'Light', dmgType: 'Slashing', ability: 'flying' }
    ]},
    { n: 7, title: 'Misty Valley', count: 18, hp: 350, dmg: 20, cd: 1.1, speed: 1.3, bounty: 7, leak: 1, variants: [
      { id: 'myrdrauger', name: 'Bog Draugr', armor: 'Medium', dmgType: 'Slashing', ability: 'rage' },
      { id: 'glassveps', name: 'Glass Wasps', armor: 'Light', dmgType: 'Spell', ability: 'flying' },
      { id: 'stalriddere', name: 'Steel Knights', armor: 'Heavy', dmgType: 'Piercing', ability: 'shield' },
      { id: 'skyggeulver', name: 'Shadow Wolves', armor: 'Light', dmgType: 'Slashing', ability: 'stealth' },
      { id: 'takebjorner', name: 'Mist Bears', armor: 'Medium', dmgType: 'Piercing', ability: 'charge' }
    ]},
    { n: 8, title: 'Frozen Plateau', count: 12, hp: 660, dmg: 28, cd: 1.1, speed: 1.25, bounty: 9, leak: 1, variants: [
      { id: 'isjotner', name: 'Frost Giants', armor: 'Heavy', dmgType: 'Spell', ability: 'burn' },
      { id: 'flaggermus', name: 'Night Bats', armor: 'Light', dmgType: 'Piercing', ability: 'flying' },
      { id: 'myrkjemper', name: 'Bog Giants', armor: 'Medium', dmgType: 'Slashing', ability: 'regen' },
      { id: 'leirgolemer', name: 'Clay Golems', armor: 'Heavy', dmgType: 'Slashing', ability: 'split' },
      { id: 'villkatter', name: 'Wildcats', armor: 'Light', dmgType: 'Slashing', ability: 'speed' }
    ]},
    { n: 9, title: 'Burning Forest', count: 18, hp: 545, dmg: 27, cd: 1.1, speed: 1.3, bounty: 9, leak: 1, variants: [
      { id: 'ormesverm', name: 'Serpent Swarm', armor: 'Light', dmgType: 'Piercing', ability: 'swarm' },
      { id: 'panserbukker', name: 'Armored Rams', armor: 'Heavy', dmgType: 'Slashing', ability: 'charge' },
      { id: 'gjenferd', name: 'Revenants', armor: 'Medium', dmgType: 'Spell', ability: 'stealth' },
      { id: 'brannhunder', name: 'Fire Hounds', armor: 'Medium', dmgType: 'Spell', ability: 'burn' },
      { id: 'kobolder', name: 'Kobolds', armor: 'Heavy', dmgType: 'Piercing', ability: 'shield' }
    ]},
    { n: 10, title: 'Mini-boss', boss: true, count: 6, hp: 560, dmg: 28, cd: 1.1, speed: 1.2, bounty: 10, leak: 1,
      bossHp: 18000, bossDmg: 100, bossCd: 1.4, bossSpeed: 0.9, bossBounty: 120, bossLeak: 15, variants: [
      { id: 'jernbjelle', name: 'Iron Bell', armor: 'Heavy', dmgType: 'Slashing', ability: 'regen', regen: 0.02, bossHpMul: 0.8 },
      { id: 'ildvette', name: 'Fire Wight', armor: 'Medium', dmgType: 'Spell', ability: 'burn', burnDps: 15, bossHpMul: 0.9 },
      { id: 'steinkolossen', name: 'Stone Colossus', armor: 'Heavy', dmgType: 'Piercing', ability: 'frontal', bossHpMul: 0.85 },
      { id: 'hjortekongen', name: 'Stag King', armor: 'Light', dmgType: 'Piercing', ability: 'minionheal', bossHpMul: 0.95 },
      { id: 'myrheksa', name: 'Bog Witch', armor: 'Medium', dmgType: 'Spell', ability: 'mindcontrol', bossHpMul: 1 }
    ]}
  ]
};
// Heltene slås opp som vanlige units, men står ikke i noen faction og kan derfor ikke kjøpes
Object.assign(DATA.units, DATA.heroes);
