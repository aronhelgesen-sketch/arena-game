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

  units: {
    shieldbearer: { name: 'Soldiers', role: 'Tank', dmgType: 'Physical', armor: 'Heavy', cost: 100, xpMult: 1.5,
      hp: 183, dmg: 7.5, cd: 1.0, range: 0.9, speed: 2.2, size: 1.1, model: 'shieldbearer', art: 'art/shieldbearer-steel.jpg',   // art = splash art på kortet (kvadratisk bilde i mappen art/)
      // perks = effektene man velger mellom på level 4 (Aron 25.12), regnes ut i Battle.reset.
      // Oppgraderinger (tech) som kjøpes én gang og gjelder alle squads av denne typen. Prisen følger prisen på uniten, se techCost i battle.js. Legg gjerne til flere.
      perks: [{ name: 'Hardened', desc: 'Takes 20% less damage from everything', less: 0.2 }, { name: 'Shield Bash', desc: '+50% attack speed', rapid: 1.5 }],
      techs: [{ id: 'shieldwall', name: 'Shield Wall', desc: '-35% damage from projectiles', projectileResist: 0.35 }] },
    crossbowman: { name: 'Rangers', role: 'Ranged DPS', dmgType: 'Physical', armor: 'Medium', cost: 100,
      hp: 58, dmg: 9.7, cd: 1.0, range: 7.5, speed: 2.0, size: 0.85, model: 'crossbowman', art: 'art/ranger-bow2.jpg',
      perks: [{ name: 'Quick Draw', desc: '+30% attack speed', rapid: 1.3 }, { name: 'Eagle Eye', desc: '+30% range', range: 1.3 }],
      techs: [{ id: 'pierce', name: 'Piercing Arrows', desc: 'Every 4th shot deals Spell damage and bounces on to the nearest other enemy', spellEvery: 4 }] },
    mortar: { name: 'Mortars', role: 'Ranged AoE DPS (can miss moving enemies)', dmgType: 'Physical', armor: 'Medium', cost: 200,
      hp: 180, dmg: 18, cd: 3.0, burst: 3, burstGap: 0.25, range: 9, speed: 1.6, size: 0.95, splash: 1.5, groundOnly: true, aimed: true, model: 'mortar', art: 'art/mortar-shell2.jpg',
      perks: [{ name: 'Heavy Shells', desc: 'Shells hit a 30% larger radius', splash: 1.3 }, { name: 'Fast Loading', desc: '+25% attack speed', rapid: 1.25 }],
      techs: [{ id: 'airburst', name: 'Airburst', desc: 'Every 8 s each mortar also fires a powerful shell at a flying enemy (3x the damage of a normal shell). It hits all flying enemies within 3 squares and has double range', airburst: 3, airburstR: 3, airburstRange: 2, airburstCd: 8 }] },
    priest: { name: 'Field Priest', role: 'Healer', dmgType: 'Spell', armor: 'Light', cost: 100, xpMult: 1.5,
      hp: 150, dmg: 22.5, cd: 1.33, range: 6, speed: 2.0, size: 0.75, heal: 44.4, healCd: 2.08, healRange: 6.75, model: 'priest', art: 'art/priest-cross.jpg',
      perks: [{ name: 'Greater Healing', desc: 'Heals 50% more', heal: 1.5 }, { name: 'Holy Wrath', desc: '+100% damage', dmg: 2 }],
      techs: [{ id: 'barrier', name: 'Barrier', desc: 'Every 5 s, places a barrier on the ally with the lowest HP % within 6 squares. It stays in place for 5 s, and allies inside it have magic armor (40% less Spell damage)', barrier: true, barrierR: 3.5, barrierReach: 6, barrierCd: 5, barrierDur: 5 }] },
    greatsword: { name: 'Slayers', role: 'Melee DPS', dmgType: 'Physical', armor: 'Light', cost: 200,
      hp: 525, dmg: 157, cd: 2.14, range: 1.1, speed: 2.0, size: 1.1, model: 'greatsword', art: 'art/slayer-axe.jpg',
      perks: [{ name: 'Bloodlust', desc: 'Heals for 25% of the damage it deals', leech: 0.25 }, { name: 'Fleet Foot', desc: 'Moves 50% faster', speed: 1.5 }],
      techs: [{ id: 'execution', name: 'Execution', desc: '+50% damage. After a kill, the Slayer charges at the enemy with the lowest HP % within 10 squares and hits every enemy within 2 squares in a full spin. 5 s cooldown', charge: 10, chargeSpeed: 14, chargeCd: 5, whirl: 2, dmgMult: 1.5 }] },
    // Catapult: beleiringsunit (Aron 23.12). Dobbel skade på borgen, men kan ikke treffe fiender nærmere enn minRange.
    catapult: { name: 'Catapult', role: 'Siege AoE (2x damage to castles, min. range 4, can miss moving enemies)', dmgType: 'Physical', armor: 'Medium', cost: 400,
      hp: 1620, dmg: 300, cd: 4.0, range: 12.75, minRange: 4, castleMult: 2, speed: 0.9, size: 1.1, splash: 2.0, groundOnly: true, aimed: true, model: 'catapult', art: 'art/catapult-boulder.jpg',
      perks: [{ name: 'Heavy Boulders', desc: 'Boulders hit a 25% larger radius', splash: 1.25 }, { name: 'Fast Loading', desc: '+25% attack speed', rapid: 1.25 }],
      techs: [{ id: 'shatter', name: 'Shatter', desc: '+50% damage, boulders fly 50% faster, and they remove all armor from everything they hit for the rest of the battle', shatter: true, shotSpeed: 1.5, dmgMult: 1.5 }] },

    // ---- Wildwood ----
    barkbear: { name: 'Bears', role: 'Tank', dmgType: 'Physical', armor: 'Light', cost: 200, xpMult: 1.5,
      hp: 940, dmg: 52, cd: 1.77, range: 0.9, speed: 2.0, size: 1.15, model: 'barkbear', art: 'art/barkbear-paw.jpg',
      perks: [{ name: 'Thick Hide', desc: '+30% HP', hp: 1.3 }, { name: 'Maul', desc: '+75% damage', dmg: 1.75 }],
      techs: [{ id: 'roar', name: 'Roar', desc: 'Taunt: every 6 s the bear roars and forces enemies within 4 squares to attack it for 3 s. It takes 40% less damage meanwhile', taunt: 4, tauntGuard: 0.4, tauntDur: 3, tauntCd: 6 }] },
    wolfpack: { name: 'Wolves', role: 'Melee DPS', dmgType: 'Physical', armor: 'Light', cost: 100,
      hp: 800, dmg: 75, cd: 0.8, range: 0.9, speed: 3.36, size: 0.75, pack: 6, model: 'wolf', art: 'art/wolfpack-jaws2.jpg',
      perks: [{ name: 'Taste of Blood', desc: 'Heals for 25% of the damage it deals', leech: 0.25 }, { name: 'Elusive', desc: '-30% damage from projectiles', resist: 0.3 }],
      techs: [{ id: 'frenzy', name: 'Frenzy', desc: 'Each time a wolf dies, the remaining wolves in its squad attack 35% faster and deal 10% more damage. This stacks', packRage: 0.35, packDmg: 0.1 }] },
    // Gargoyle: tre flygende steinfigurer som skyter rød laser fra øynene (Aron 22.12, erstatter Grove)
    gargoyle: { name: 'Gargoyles', role: 'Flying ranged DPS', dmgType: 'Spell', armor: 'Medium', cost: 200, flying: true,
      hp: 137, dmg: 18, cd: 1.2, range: 5.25, speed: 2.4, size: 0.8, splits: true, model: 'gargoyle', art: 'art/gargoyle-head.jpg',
      perks: [{ name: 'Granite Skin', desc: '+30% HP', hp: 1.3 }, { name: 'Far Sight', desc: '+30% range', range: 1.3 }],
      techs: [{ id: 'gaze', name: 'Burning Gaze', desc: '+50% attack speed', rapid: 1.5 }] },
    // Marksman: to armbrøstskyttere som skyter sakte, langt og hardt (Aron 23.12, erstatter Berserker). cd 4 = 75 % tregere enn Ranger, range = det dobbelte.
    marksman: { name: 'Marksmen', role: 'Long range DPS', dmgType: 'Physical', armor: 'Medium', cost: 300,
      hp: 300, dmg: 195, cd: 4.01, range: 15, speed: 1.8, spread: true, size: 1.0, model: 'marksman', art: 'art/marksman-crossbow3.jpg',
      perks: [{ name: 'Quick Reload', desc: '+25% attack speed', rapid: 1.25 }, { name: 'Sky Hunter', desc: '+60% damage to flying units', air: 1.6 }],
      techs: [{ id: 'tipped', name: 'Tipped Arrows', desc: 'The first shot each Marksman fires at a new target poisons it: 125% extra damage as Spell damage over 5 s', poison: 1.25, poisonT: 5 }] },
    owl: { name: 'Eagles', role: 'Flying melee DPS (attacks flying units first, +50% damage vs flying)', dmgType: 'Physical', armor: 'Light', cost: 300, flying: true,
      hp: 525, dmg: 54, cd: 0.9, range: 1.0, speed: 3.2, size: 0.9, vsFlying: 1.5, huntsFlying: true, model: 'owl', art: 'art/greateagle-claws.jpg',
      perks: [{ name: 'Razor Talons', desc: '+30% attack speed', rapid: 1.3 }, { name: 'Feast', desc: 'Heals for 30% of the damage it deals', leech: 0.3 }],
      techs: [{ id: 'vanish', name: 'Vanish', desc: 'At 25% HP the eagle fades and regains 60% of its HP: all enemies lose it as a target and cannot pick it for 5 s. Once per battle', vanish: 0.25, vanishDur: 5, vanishHeal: 0.6 }] },

    // ---- Ash Order ----
    cinderknight: { name: 'Cinder Knights', role: 'Tank (thorns: melee attackers take 30% back)', dmgType: 'Spell', armor: 'Heavy', magicArmor: true, cost: 300, xpMult: 1.5,
      hp: 860, dmg: 22, cd: 1.0, range: 0.9, speed: 1.9, size: 1.0, thorns: 0.3, model: 'cinderknight', art: 'art/cinderknight-shield2.jpg',
      perks: [{ name: 'Molten Blade', desc: '+100% damage', dmg: 2 }, { name: 'Everburning', desc: 'Regains 1% of its max HP every second', regen: 0.01 }],
      techs: [{ id: 'sunder', name: 'Sunder Armor', desc: 'Enemies within 5 squares lose all their armor. Melee attackers take 90% of their damage back', sunder: 5, thorns: 0.9 }] },
    // Ogre: stor og treg, svinger en kølle som treffer flere fiender rundt målet
    ogre: { name: 'Ogre', role: 'Melee AoE DPS', dmgType: 'Physical', armor: 'Medium', cost: 400,
      hp: 2070, dmg: 140, cd: 1.6, range: 1.2, speed: 1.44, size: 1.98, splash: 1.2, radius: 0.8, model: 'ogre', art: 'art/ogre-club.jpg',
      perks: [{ name: 'Rampage', desc: '+25% attack speed', rapid: 1.25 }, { name: 'Regeneration', desc: 'Regains 1% of its max HP every second', regen: 0.01 }],
      techs: [{ id: 'quake', name: 'Earthshaker', desc: '+60% damage, and every smash hits a 50% larger radius', splashMult: 1.5, dmgMult: 1.6 }] },
    flamepriest: { name: 'Mage', role: 'Ranged AoE DPS', dmgType: 'Spell', armor: 'Light', cost: 300,
      hp: 630, dmg: 80.3, cd: 1.6, range: 6.75, speed: 1.9, size: 0.95, splash: 1.4, model: 'flamepriest', art: 'art/archmage-staff2.jpg',
      perks: [{ name: 'Wildfire', desc: 'Attacks hit a 30% larger radius', splash: 1.3 }, { name: 'Quick Cast', desc: '+25% attack speed', rapid: 1.25 }],
      techs: [{ id: 'beam', name: 'Arcane Beam', desc: 'Every 6 s fires a laser at the enemy farthest away. It deals 120% damage to every enemy in its path', beam: 1.2, beamCd: 6, beamFirst: 3, beamW: 0.25 }] },
    dragon: { name: 'Dragon', role: 'Flying ranged DPS', dmgType: 'Physical', armor: 'Heavy', cost: 400, flying: true,
      hp: 1680, dmg: 45, maxHpDmg: 0.04, cd: 1.6, range: 5.25, speed: 1.92, size: 1.275, splash: 1.6, radius: 1.3, model: 'dragon', art: 'art/dragon-fire.jpg',
      perks: [{ name: 'Ancient Scales', desc: 'Magic armor: takes 40% less Spell damage', magic: true }, { name: 'Fury', desc: '+20% attack speed', rapid: 1.2 }],
      techs: [{ id: 'dragonfire', name: 'Splitting Fire', desc: 'Fireballs split in 3 on impact. Each one bounces to its own nearest enemy 4 to 10 squares away for 70% damage (no max HP damage)', bounce: 3, bounceMin: 4, bounceMax: 10, bounceDmg: 0.7 }] },   // radius = hitbox (1.3 = ca. 2,6 ruter bred)
    // Pit Fiend: demon som kaster store ildkuler (range magic)
    pitfiend: { name: 'Pit Fiend', role: 'Ranged summoner DPS', dmgType: 'Spell', armor: 'Medium', magicArmor: true, cost: 400,
      hp: 654, dmg: 56, cd: 2.0, range: 8.25, speed: 1.36, size: 1.445, radius: 0.8, model: 'pitfiend', art: 'art/pitfiend-horns.jpg',
      imps: { type: 'imp', count: 3, every: 5, max: 12, hp: 0.18, dmg: 0.2125 },   // hp og dmg er andeler av Pit Fiendens egne, max = levende samtidig per Pit Fiend
      perks: [{ name: 'Fast Summoning', desc: '-25% cooldown on summoning Imps and Infernals', haste: 0.25 }, { name: 'Soul Drain', desc: 'The Pit Fiend, its Imps and its Infernals heal for 30% of the damage they deal', leech: 0.3 }],
      techs: [{ id: 'infernal', name: 'Infernal Comet', desc: 'As soon as an enemy is in range, and then every 10 s, a green comet strikes the largest group of enemies for 8% of their max HP (radius 2.5) and leaves a strong Infernal for 15 s, which burns all enemies within 2.5 squares. The Pit Fiend no longer summons Imps',
        noImps: true, comet: 10, cometFall: 0.9, cometR: 2.5, cometHp: 0.08, cometReach: 14 }],   // hvert 10. s, den første så snart en fiende er innen rekkevidde (Aron 25.12). cometHp = andel av målets max HP
      infernal: { hp: 0.867, dmg: 0.3, burn: 0.162, burnR: 2.5 } },   // andeler av Pit Fiendens egne. burn = skade per sekund i auraen
  },

  // Imps og Infernals forsvinner etter så mange sekunder (Aron 25.12, varte før hele kampen)
  summonLife: { imp: 15, infernal: 15 },
  // Figurer som bare dukker opp i kamp (kan ikke kjøpes)
  summons: {
    imp: { name: 'Imp', role: 'Summoned melee', dmgType: 'Spell', armor: 'Light', cd: 1.0, range: 0.8, speed: 2.8, size: 0.7, model: 'imp' },
    infernal: { name: 'Infernal', role: 'Summoned tank (burning aura)', dmgType: 'Spell', armor: 'Heavy', cd: 1.6, range: 1.0, speed: 1.5, size: 1.4, model: 'infernal' }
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
