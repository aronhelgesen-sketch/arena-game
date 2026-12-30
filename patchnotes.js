// Patch notes som vises i spillet (knappen «Patch notes» i menyen). Nyeste øverst.
// Nye endringer legges i en blokk med versjon NEXT. release.sh bytter NEXT ut med versjonsnummeret.
window.PATCH_NOTES = [
  { v: '30.12 17:32', title: 'Rangers, Wolves and Gargoyles hit harder', items: [
    ['Rangers', '+10% damage (9.7 -> 10.7).'],
    ['Wolves', '+10% damage (70 -> 77 for the whole pack).'],
    ['Gargoyles', '+10% damage (18 -> 19.8).'],
    ['Mortars', 'Need 15% more XP for each level (level 2: 800 -> 920 XP).'],
    ['Field Priest', 'Barrier is placed every 7 seconds instead of every 5.']
  ] },
  { v: '29.12 16:22', title: 'Soldiers and Field Priests level up slower', items: [
    ['Soldiers', 'Need 25% more XP for each level (level 2: 400 -> 500 XP).'],
    ['Field Priest', 'Needs 25% more XP for each level (level 2: 400 -> 500 XP).']
  ] },
  { v: '28.12 22:34', title: 'Faster finish after a castle falls, clearer clock', items: [
    ['Castles', 'When a castle is destroyed, at most 40 seconds are left on the clock, and the rest of the battle plays at 4x speed or faster.'],
    ['Clock', 'The clock is now at the top middle of the battlefield. It turns red and gets bigger when 10 seconds or less are left.'],
    ['Wizard', 'His meteors can no longer hit flying units. Chain Lightning still can.']
  ] },
  { v: '27.12 13:31', title: 'New stone floors, Level up all and a weaker Warden', items: [
    ['Battlefield', 'Each map has its own new stone floor: a star on Open Field, herringbone on The Pass and rough stones on River. The steps and walls match it.'],
    ['Placement grid', 'A new grid shows the squares on your side while you deploy, and gets clearer when you hold a unit.'],
    ['Level up all', 'New button next to the zoom buttons. It levels up every squad with full XP, cheapest first if you cannot afford them all.'],
    ['Warden', 'HP 850 -> 790. His shield gets weaker too, because its strength follows his HP.'],
    ['Graphics', 'The grass around the battlefield is gone, which makes the game run smoother.']
  ] },
  { v: '27.12 11:25', title: 'Online matches keep going, easier to select units', items: [
    ['Online', 'Matches no longer pause when a player switches to another tab or window.'],
    ['Flying units', 'Fly 25% lower, so they hide less of the units behind them.'],
    ['Selecting units', 'Clicks and taps now pick the unit you are closest to on the screen, also behind flying units. Tap the same spot again to switch between a flying unit and the one behind it.'],
    ['Graphics', 'A short stutter at the start of a match no longer lowers the graphics quality, and the quality goes back up when the game runs well.']
  ] },
  { v: '27.12 01:58', title: 'No round limit', items: [
    ['Matches', 'Matches no longer end after round 12. You play until one team is out.']
  ] },
  { v: '27.12 01:19', title: 'Heroes, talents and four upgrades per unit', items: [
    ['Heroes', 'New: choose one of five heroes before round 1: Warlord, Warden, Warlock, Wizard or Warmonger. The hero fights in every battle, comes back each round and gets stronger every round. You can move it for free.'],
    ['Talents', 'Your hero learns one of three talents in rounds 2, 5 and 8, and earns renown by doing its job well.'],
    ['Upgrades', 'Every unit now has four upgrades to buy, for 100 to 400 gold each. Each one costs 200 gold more for every upgrade that unit already has. The effects you chose at level 4 are now upgrades, and level 4 only gives stats.'],
    ['Commander HP', '300 in 1 vs 1 (was 150) and 600 per team in 2 vs 2 (was 300).'],
    ['Gold', 'You get 150 more gold each round instead of 200 more: 200, 350, 500, 650 and so on.'],
    ['Battlefield', 'The empty middle is half as long, so both players have more room to deploy.'],
    ['Rotate', 'Press R or the Rotate button to turn a squad 90 degrees.'],
    ['Movement', 'Melee units find their way around each other better and stand still less.'],
    ['Castles', 'Destroying a castle gives 400 XP, shared by the units that attacked it.'],
    ['Cards', 'Trade Route gives 100 gold per round (was 60). The first squad from Recruiter is 50 gold cheaper (was 100).'],
    ['Golem', 'The Ogre is now a stone Golem. HP 2070 -> 2300, damage 140 -> 155.'],
    ['Mortars', 'HP 180 -> 210, damage 18 -> 24 per shell. They cannot hit enemies closer than 3 squares.'],
    ['Mage', 'HP 630 -> 720, damage 80 -> 92. Attacks slow enemies by 20%.'],
    ['Dragon', 'HP 1680 -> 1900, damage 45 -> 52.'],
    ['Field Priest', 'HP 150 -> 170, healing 44 -> 50.'],
    ['Catapult', 'Reloads faster (4 s -> 3.4 s) and boulders fly 50% faster.'],
    ['Slayers', 'HP 525 -> 490, damage 157 -> 148.'],
    ['Bears', 'HP 940 -> 870, damage 52 -> 49.'],
    ['Wolves', 'HP and damage about 7% lower.'],
    ['Pit Fiend', 'Infernals have about 40% less HP and deal about a third less damage.'],
    ['Win rates', 'All win rates are reset, so they only count matches from this version on.'],
    ['Look', 'Low sun from behind the enemy castle, darker surroundings, flags, castles with flat roofs, and smaller unit cards.']
  ] },
  { v: '26.12 20:14', title: 'Zoom fix on phones', items: [
    ['Phones', 'Fixed a bug where the battlefield could suddenly zoom when you used only one finger.']
  ] },
  { v: '26.12 20:03', title: 'Last chance', items: [
    ['Commander HP', 'A team that drops to 1 HP or less now gets a last chance: it stays at 1 HP and is out the next time it loses a battle. If time runs out, the team that took the most damage has lost. In 2v2 this counts for the whole team.']
  ] },
  { v: '26.12 17:09', title: 'Smarter AI', items: [
    ['AI', 'The AI now plans its whole round: it tries many combinations of units, upgrades and positions in quick test battles and keeps the best one.'],
    ['AI', 'It also expects you to buy more units, considers every unit in the game, and can use Training and Reinforced Walls from the shop.']
  ] },
  { v: '26.12 12:36', title: 'Shots that can miss', items: [
    ['Mortars', 'Shells now land where they were aimed, so moving enemies can dodge them. Damage 17 -> 18 per shell. Airburst still follows its target.'],
    ['Catapult', 'Boulders now land where they were aimed, so moving enemies can dodge them. Damage 260 -> 300.'],
    ['Catapult: Shatter', 'Boulders also fly 50% faster.']
  ] },
  { v: '26.12 01:27', title: 'The previous menu is back', items: [
    ['Menu', 'The green main menu is taken out for now, and the previous menu is back. Online matches from the queue are played on a random map again.']
  ] },
  { v: '26.12 00:16', title: 'New menu art', items: [
    ['Menu', 'New battle artwork behind the buttons on the start page.']
  ] },
  { v: '25.12 22:47', title: 'Pit Fiend: less HP, hotter summons', items: [
    ['Pit Fiend', '25% less HP: 654 instead of 872 at level 1.'],
    ['Pit Fiend', 'Infernal Comet deals 8% of max HP (was 6%), and the burning aura of Infernals deals 50% more damage. Infernals keep their HP.'],
    ['Pit Fiend', 'Imps have 20% more HP: 118 instead of 98 at level 1.']
  ] },
  { v: '25.12 19:42', title: 'Faster, weaker Infernals', items: [
    ['Pit Fiend', 'The first Infernal Comet comes as soon as an enemy is in range, then every 10 s (was 12 s).'],
    ['Pit Fiend', 'Infernals have about 20% less HP: 567 instead of 719 at level 1.'],
    ['Win rates', 'Fixed: having the game open in two tabs could delete saved matches from the list.']
  ] },
  { v: '25.12 15:21', title: 'Infernal Comet starts on cooldown', items: [
    ['Pit Fiend', 'The Infernal Comet cooldown now starts when the battle begins, so the first comet comes after 12 s instead of 4 s.']
  ] },
  { v: '25.12 15:18', title: 'Infernal Comet', items: [
    ['Pit Fiend', 'Infernal Comet has a 12 s cooldown instead of 10 s, and Infernals last 15 s again.']
  ] },
  { v: '25.12 15:14', title: 'Airburst and Pit Fiend', items: [
    ['Mortars', 'Airburst now deals 3x the damage of a normal shell instead of 4x, every 8 s instead of every 5 s.'],
    ['Pit Fiend', 'Infernals last 12 s instead of 15 s. Imps still last 15 s.'],
    ['Pit Fiend', 'Fast Summoning now cuts the summoning cooldown by 25% instead of 2 s.']
  ] },
  { v: '25.12 14:34', title: 'New unit names', items: [
    ['Soldiers', 'Was called Shieldbearer.'],
    ['Slayers', 'Was called Slayer.'],
    ['Gargoyles', 'Was called Gargoyle.'],
    ['Rangers', 'Was called Ranger.'],
    ['Marksmen', 'Was called Marksman.'],
    ['Cinder Knights', 'Was called Cinder Knight.'],
    ['Bears', 'Was called Barkbear.'],
    ['Wolves', 'Was called Wolf Pack.'],
    ['Eagles', 'Was called Great Eagle.'],
    ['Mage', 'Was called Archmage.'],
    ['Mortars', 'Was called Mortar Team.']
  ] },
  { v: '25.12 14:10', title: 'Shorter summons, wider bridges', items: [
    ['Pit Fiend', 'Imps and Infernals now last 15 s instead of the whole battle.'],
    ['River', 'Both bridges are 2 squares wider on each side.'],
    ['Menu', 'The unit cards moved from the front page to the Units button.']
  ] },
  { v: '25.12 13:06', title: 'Units page', items: [
    ['Units', 'New button in the menu: all units with their stats, upgrade and level 4 effects.'],
    ['Phones', 'Unit panels have a big close button. Menus and panels also close when you tap outside them.'],
    ['Marksman', 'Longer trail behind the shots. It is green with the upgrade.'],
    ['Cinder Knight', 'The Sunder Armor circle is 75% thinner and filled with a faint orange glow.']
  ] },
  { v: '25.12 12:27', title: 'Win rates order', items: [
    ['Win rates', 'Match wins now comes before Used.']
  ] },
  { v: '25.12 12:04', title: 'Simpler win rates', items: [
    ['Win rates', 'The Battle wins column is gone.'],
    ['Unit cards', 'The price borders have softer colors.']
  ] },
  { v: '25.12 11:41', title: 'Thinner card borders', items: [
    ['Unit cards', 'The price borders are half as thick.']
  ] },
  { v: '25.12 11:40', title: 'Card borders by price', items: [
    ['Unit cards', 'The border shows the price: gray for 100 gold, green for 200, blue for 300 and purple for 400.']
  ] },
  { v: '25.12 11:38', title: 'More gold every round', items: [
    ['Gold', 'You start with 200 gold instead of 375. Every round now gives 200 more than the last: 400 for round 2, 600 for round 3, 800 for round 4 and so on.']
  ] },
  { v: '25.12 11:20', title: 'New Execution for the Slayer', items: [
    ['Slayer', 'Execution: after a kill, the Slayer charges at the enemy with the lowest HP % within 10 squares and spins, hitting every enemy within 2 squares. 5 s cooldown. It replaces the leap. The +50% damage stays.']
  ] },
  { v: '25.12 11:02', title: 'Level 4 and Open Field', items: [
    ['Levels', 'Squads can now reach level 4. You choose the effect at level 4 instead of level 3.'],
    ['Stars', 'Level 1 has no star, level 2 has one, level 3 has two and level 4 has three.'],
    ['Open Field', 'The original map without obstacles is back. Pick it in the menu or the lobby. It is also part of Random map.'],
    ['Archmage', 'The upgraded staff and the Arcane Beam glow 25% less.']
  ] },
  { v: '25.12 10:52', title: 'Dragon damage', items: [['Dragon', 'Attack damage raised from 30 to 45. Each attack still deals 4% of the target\'s max HP on top.']] },
  { v: '25.12 10:41', title: 'Dragon damage', items: [['Dragon', 'Attack damage lowered from 60 to 30. Each attack still deals 4% of the target\'s max HP on top.']] },
  { v: '25.12 02:06', title: 'Stronger Dragon and Soul Drain', items: [
    ['Dragon', 'Each attack now deals 4% of the target\'s max HP on top of its damage (was 2%).'],
    ['Pit Fiend', 'Soul Drain (level 3): Imps and Infernals now also heal for 30% of the damage they deal.']
  ] },
  { v: '25.12 01:50', title: 'Choose an effect at level 3', items: [
    ['Level 3', 'When a squad reaches level 3, you choose one of two effects for it. Every unit has its own two.'],
    ['Pit Fiend', 'With Infernal Comet it no longer summons Imps, but the Infernal is three times as strong.']
  ] },
  { v: '25.12 01:10', title: 'Max 3 levels and simple stars', items: [
    ['Levels', 'Squads can now reach level 3 instead of rank 9. Each level still adds +100% HP and damage, and costs the same as before.'],
    ['Stars', 'One small yellow star per level replaces the rank names and badges.'],
    ['The Pass', 'The ruins are 3 squares shorter on each side, so the opening in the middle is wider.'],
    ['Ruins', 'This map is removed.']
  ] },
  { v: '25.12 01:01', title: 'New map: The Pass', items: [['The Pass', 'Ruins stand on both sides, so ground units meet in the opening in the middle. Flying units and shots go over the ruins.']] },
  { v: '25.12 00:49', title: 'Ruins and a new map: River', items: [
    ['Ruins', 'The original map now has a ruined wall in the middle. Ground units walk around it. Flying units and shots go over.'],
    ['River', 'New map. A river crosses the field, and ground units have to use one of the two bridges. Flying units and shots go straight over.'],
    ['Choose a map', 'Pick a map or Random map in the menu, or as host in the lobby. Matches found through the queue get a random map.']
  ] },
  { v: '25.12 00:34', title: 'Three new things in the shop', items: [
    ['Reposition', '50 gold, no cooldown. Move one of your old squads to another place in your half. You can adjust the same squad again for free that round.'],
    ['Training', '100 gold, 1 round cooldown. Fills the XP bar of one squad, so you can rank it up right away. The rank up itself still costs gold.'],
    ['Reinforced Walls', '100 gold. Your castle has twice as much HP in the next battle.']
  ] },
  { v: '25.12 00:15', title: 'Sound removed for now', items: [['Sound', 'The first sound effects are taken out again. Better ones will come later.']] },
  { v: '25.12 00:13', title: 'Gargoyle look', items: [['Gargoyle', 'With the ability bought, its stone is now a bit darker.']] },
  { v: '24.12 23:59', title: 'Sound', items: [
    ['Sound effects', 'Attacks, explosions, spells, healing, castles, buttons and the end of a battle now have sound. This is a first version.'],
    ['Mute and volume', 'Use the speaker button in the menu or in the bottom right corner during a match, or press M. Your choice is remembered.']
  ] },
  { v: '24.12 23:40', title: 'New: the shop', items: [
    ['Shop', 'A new button to the right of your units opens a shop with things to buy between battles.'],
    ['Sell Order', 'Costs 100 gold. Sell one of your squads for its full price, plus all the gold you have spent on ranking it up. After buying it, you have to skip one round before you can buy it again.']
  ] },
  { v: '24.12 23:24', title: 'Barrier gives magic armor', items: [
    ['Field Priest', 'Barrier now gives allies inside it magic armor (40% less Spell damage) instead of 25% less damage from everything. Its radius is 3.5 squares (was 2.5).']
  ] },
  { v: '24.12 22:17', title: 'Field Priest: Barrier', items: [
    ['Field Priest', 'New ability: Barrier, replaces Holy Ward. Every 5 seconds the priest places a blue barrier on the ally with the lowest HP % within 6 squares. It stays in place for 5 seconds, and allies inside it take 25% less damage.'],
    ['Field Priest', '10% less damage. Healing is unchanged.']
  ] },
  { v: '24.12 20:40', title: 'Marksmen pick their shots', items: [
    ['Marksman', 'No longer shoots at a target that is already about to die from other bolts or poison. It shoots at the nearest other enemy in range instead.'],
    ['Marksman', 'Damage lowered by 20% (245 to 195), because far fewer shots are wasted now.']
  ] },
  { v: '24.12 15:49', title: 'Dragon burns big targets', items: [
    ['Dragon', '20% less damage per attack, but every attack now also deals 2% of the target\'s max HP, ignoring armor. The bouncing fireballs from Splitting Fire do not deal max HP damage.']
  ] },
  { v: '24.12 15:30', title: 'Slayer axe swings', items: [
    ['Slayer', 'Both axes are 20% smaller and held with the blade facing forward. Attacks now vary between diagonal, straight down and sideways cuts.']
  ] },
  { v: '24.12 14:20', title: 'Stronger Frenzy', items: [
    ['Wolf Pack', 'Frenzy now also gives the remaining wolves 10% more damage for each dead wolf in the squad. This stacks.']
  ] },
  { v: '24.12 12:57', title: 'Wolf Pack: Frenzy', items: [
    ['Wolf Pack', 'Blood Hunt is now called Frenzy, and gives the remaining wolves 35% faster attacks for each dead wolf in the squad (was 15%). This stacks. The wolves pulse with a small red glow while it is active.'],
    ['Win rates', 'The column for abilities is removed.']
  ] },
  { v: '24.12 12:50', title: 'Slayer wields an axe', items: [
    ['Slayer', 'New card art, and the sword is replaced by a big axe. With Execution, the Slayer gets a larger double-bladed axe.']
  ] },
  { v: '24.12 12:45', title: 'New abilities for Slayer and Wolf Pack', items: [
    ['Slayer', 'New ability: Execution, replaces Giant Slayer. +50% damage, and after a kill the Slayer leaps to the enemy with the lowest HP within 10 squares, sword raised overhead. The leap deals up to 4x damage the lower the HP, and a kill triggers a new leap.'],
    ['Wolf Pack', 'Blood Hunt is changed: each time a wolf dies, the remaining wolves in its squad attack 15% faster. This stacks.'],
    ['Win rates', 'New column: battles won with the ability bought. Counts matches from now on.']
  ] },
  { v: '24.12 12:32', title: 'Balance changes', items: [
    ['Marksman', 'Shoots 5% more often, and the bolts fly twice as fast, so the damage lands sooner.'],
    ['Archmage', '10% more damage.'],
    ['Battle Fury', 'Melee units now attack 40% faster (was 35%).'],
    ['Titan Contract', 'Units that cost 400 gold now cost 325 (was 300).']
  ] },
  { v: '24.12 03:05', title: 'More Spell damage', items: [
    ['Marksman', 'Opening Shot is replaced by Tipped Arrows: the first shot each Marksman fires at a new target poisons it for 125% extra damage as Spell damage over 5 seconds. With Twin Shot the extra arrow poisons a second target.'],
    ['Ranger', 'Piercing Arrows: every 4th shot now deals Spell damage instead of ignoring armor. It still bounces to another enemy.'],
    ['Pit Fiend', '20% less HP. Imps and Infernals keep the same HP as before.']
  ] },
  { v: '24.12 02:47', title: 'Unit menu order', items: [
    ['Unit menu', 'Barkbear and Slayer have swapped places. Cinder Knight is now first in its row and Archmage last.']
  ] },
  { v: '24.12 02:40', title: 'Stronger Magic armor', items: [
    ['Magic armor', 'Now reduces Spell damage taken by 40% (was 30%). Cinder Knight and Pit Fiend have it.'],
    ['Unit menu', 'Cinder Knight and Great Eagle have swapped places.']
  ] },
  { v: '24.12 02:29', title: 'Full comets again', items: [
    ['Infernal Comet', 'Full fire and sparks are back, also when many comets fall at the same time.']
  ] },
  { v: '24.12 02:17', title: 'Pit Fiend freeze fixed', items: [
    ['Pit Fiend', 'The game no longer freezes when a Pit Fiend of rank 2 or higher summons Imps or an Infernal.'],
    ['Stability', 'If one figure cannot be drawn, everything else keeps moving.']
  ] },
  { v: '24.12 01:53', title: 'Freeze fix', items: [
    ['AI', 'The game no longer freezes after a battle in the later rounds. The AI now plans its army little by little while you deploy.'],
    ['Infernal Comet', 'Lighter on the graphics card when many comets fall at the same time.'],
    ['Stability', 'An error in a visual effect no longer stops the game, and the game tries to recover if the graphics card stops responding.']
  ] },
  { v: '24.12 01:20', title: 'Infernal attack', items: [
    ['Infernal', 'New attack animation: a heavy right fist, a heavy left fist, then both fists into the ground. Damage and attack speed are unchanged.']
  ] },
  { v: '24.12 00:49', title: 'Damage when projectiles land', items: [
    ['Big Blast', 'The larger radius now also works on Airburst (Mortar Team), Infernal Comet (Pit Fiend) and Sunder Armor (Cinder Knight).'],
    ['Projectiles', 'Arrows, bolts, fireballs, shells and boulders now deal their damage when they land, not when they are fired.'],
    ['Catapult', 'Shatter now removes all armor instead of half, and gives +50% damage instead of +75%.'],
    ['Cards', 'Smaller pictures for Mortar Team, Marksman and Wolf Pack.'],
  ] },
  { v: '24.12 00:26', title: 'Hide the bonus cards', items: [
    ['Cards', 'Hide cards lets you look at your units before you choose. Choose a card brings them back.'],
    ['Cards', 'Bonus cards now look like the unit cards.'],
    ['Win rates', 'Back button at the top right.'],
  ] },
  { v: '24.12 00:20', title: 'Card picture sizes', items: [
    ['Cards', 'Smaller pictures for Wolf Pack and Cinder Knight, larger for Slayer and Archmage.'],
  ] },
  { v: '24.12 00:15', title: 'Main menu and card pictures', items: [
    ['Main menu', 'Play 1 vs 1, Find 1 vs 1 and Find 2 vs 2 are side by side at the top.'],
    ['Great Eagle, Cinder Knight', 'The pictures on the cards match the size of the others.'],
  ] },
  { v: '24.12 00:11', title: 'New Gargoyle picture', items: [
    ['Gargoyle', 'Another new picture on the unit card, lighter and easier to see.'],
  ] },
  { v: '24.12 00:08', title: 'New unit pictures', items: [
    ['Gargoyle, Great Eagle', 'New pictures on the unit cards.'],
    ['Gargoyle', 'Gargoyles is now called Gargoyle.'],
  ] },
  { v: '24.12 00:00', title: 'Find a match', items: [
    ['Queue', 'Find 1 vs 1 match and Find 2 vs 2 match in the main menu put you together with others who are waiting.'],
    ['Play again', 'After an online match, Play again takes everyone back to the same lobby, already set to ready.'],
    ['Ranger, Marksman', 'Carry their weapons lowered while walking and raise them when they are about to shoot.'],
    ['Field Priest', 'Healing no longer draws a green beam from the staff.'],
    ['Rank badges', 'Brighter yellow, easier to see.'],
    ['Damage types', 'Spell shows a dash against Heavy, Medium and Light, because that armor does not affect it.'],
  ] },
  { v: '23.12 23:46', title: 'Trade Route only in round 3', items: [
    ['Trade Route', 'Can only show up in round 3, when it still has time to pay off.'],
  ] },
  { v: '23.12 23:45', title: 'New card: Titan Contract', items: [
    ['Titan Contract', 'Units that cost 400 gold cost 300 instead. Replaces War Chest.'],
  ] },
  { v: '23.12 23:26', title: 'Weaker Recruiter', items: [
    ['Recruiter', 'The unlock is still free, but the first squad now costs 100 less gold instead of being free.'],
  ] },
  { v: '23.12 23:24', title: 'Twin Shot hits a second enemy', items: [
    ['Twin Shot', 'The extra arrow now goes to the nearest other enemy in range, never the same target.'],
  ] },
  { v: '23.12 22:14', title: 'Cards', items: [
    ['Cards', 'In rounds 3, 6, 9 and 12 you choose one of three random cards. It lasts for the rest of the match.'],
    ['Economy', 'War Chest, Trade Route, Recruiter, Bulk Orders and Master Smith.'],
    ['Combat', 'Twin Shot, Tailwind, Big Blast, Battle Fury and Iron Discipline.'],
    ['Fixed', 'Mud no longer shows through the stone floor on small screens.'],
    ['Your cards', 'Shown in the damage box. You see what the enemy chose when the battle starts.'],
  ] },
  { v: '23.12 21:11', title: 'Back button in patch notes', items: [
    ['Patch notes', 'A Back button at the top right stays in view while you scroll.'],
  ] },
  { v: '23.12 20:45', title: 'Narrower 2v2 field', items: [
    ['2v2', 'The field is 36 squares wide instead of 48, so each player has 18. 1v1 is unchanged.'],
  ] },
  { v: '23.12 20:03', title: 'Same speed for everyone online', items: [
    ['Online', 'The speed buttons are gone in online matches. Battles still speed up on their own near the end.'],
  ] },
  { v: '23.12 19:56', title: 'More time to deploy', items: [
    ['Deploy', 'You get 55 seconds to deploy instead of 45.'],
    ['Deploy', 'A warning shows when 10 seconds are left, and the clock turns red.'],
  ] },
  { v: '23.12 17:15', title: 'Black horns, less glow', items: [
    ['Fixed', 'Units no longer keep flashing gold after you upgrade them, or during battle.'],
    ['Dragon', 'Black horns, tail spikes and wing claws. No glow on the head.'],
    ['Pit Fiend', 'Black wing claws and no glow on the head.'],
    ['Slayer', 'Slightly lighter armor.'],
    ['Marksman', 'Slightly lighter cape.']
  ] },
  { v: '23.12 17:07', title: 'Dragon and Ogre touch-up', items: [
    ['Dragon', 'The head no longer glows. It still breathes fire when it attacks.'],
    ['Ogre', 'Flatter upper back.']
  ] },
  { v: '23.12 17:04', title: 'Small touch-ups', items: [
    ['Wolf Pack', 'Normal wolves have a faint glow in the eyes again. The upgraded claws glow half as much as before.'],
    ['Marksman', 'Cleaner upgraded crossbow without spikes and blades.']
  ] },
  { v: '23.12 17:00', title: 'Easier to click flyers', items: [
    ['Flying units', 'Click the figure itself to select it, not only the square below it.']
  ] },
  { v: '23.12 16:57', title: 'White longbows', items: [
    ['Ranger', 'The upgraded bow is all white and a bit taller.'],
    ['Wolf Pack', 'Wolves without the upgrade no longer glow.']
  ] },
  { v: '23.12 16:55', title: 'Ogre and Pit Fiend touch-up', items: [
    ['Ogre', '10% larger with the same club, and a smooth neck. Looks only.'],
    ['Pit Fiend', 'Calmer horns with fewer spikes and less lava.']
  ] },
  { v: '23.12 16:52', title: 'Higher flight, hotter fire', items: [
    ['Flying units', 'Fly twice as high. Range is unchanged.'],
    ['Dragon', '15% smaller, and dark red instead of black when upgraded.'],
    ['Dragon fire', 'Bigger fire breath, and the flames keep burning where it hits. Looks only, same damage.']
  ] },
  { v: '23.12 16:45', title: 'Smaller Pit Fiend', items: [
    ['Pit Fiend', '15% smaller, with horns 20% smaller on top of that. Looks only, same stats.']
  ] },
  { v: '23.12 16:43', title: 'Ogre warpaint', items: [
    ['Ogre', 'No hair, no fur collar, necklace or shoulder pad, and orange warpaint on the body.'],
    ['All units', 'Blue and gold details are gone, except the gold on Field Priest.']
  ] },
  { v: '23.12 16:39', title: 'Dragon shape', items: [
    ['Dragon', 'Smaller head and narrower wings with the same span.'],
    ['Ranks', 'The badges are smaller again and sit to the left of the HP bar.']
  ] },
  { v: '23.12 16:33', title: 'Cleaner healing', items: [
    ['Healing', 'The crosses are gone, both above the unit and on the HP bar.'],
    ['Great Eagle', 'The upgraded eagle is a bit darker.']
  ] },
  { v: '23.12 16:30', title: 'Less glow', items: [
    ['Barkbear and Great Eagle', 'No longer glow.'],
    ['Wolf Pack', 'The upgraded claws glow half as much.']
  ] },
  { v: '23.12 16:28', title: 'Smaller rank badges', items: [
    ['Ranks', 'The badges above units are smaller, without the black outline.'],
    ['Mortar Team', 'The upgraded cannon has more detail and a wider muzzle.']
  ] },
  { v: '23.12 16:23', title: 'Faster endings', items: [
    ['Shieldbearer', 'The upgraded shield is 15% larger.'],
    ['Upgrade button', 'Darker blue.'],
    ['Battle', 'The automatic speed-up for the last 35 s of a battle is now 4x instead of 2x.']
  ] },
  { v: '23.12 16:19', title: 'Unit and upgrade looks', items: [
    ['Pit Fiend', 'Cracked lava horns like on its card, and slightly lighter red skin. With Infernal Comet the horns are smaller and black.'],
    ['Dragon', 'Even slimmer body.'],
    ['Marksman', 'Shoots from the shoulder with much more recoil. The upgraded crossbow is 15% smaller, with grey details.'],
    ['Shieldbearer', 'Shield Wall gives a rectangular steel shield, the same size as the normal one.'],
    ['Wolf Pack', 'Blood Hunt makes the claws glow red too.'],
    ['Ranger', 'The upgraded longbow is 15% larger.'],
    ['Mortar Team', 'The upgraded cannon is a simple grey cone.'],
    ['Great Eagle', 'Fewer gold details when upgraded.'],
    ['Ogre', 'The upgraded club is the same size as the normal one.']
  ] },
  { v: '23.12 16:06', title: 'Clearer healing and Slayer thrusts', items: [
    ['Slayer', 'With Giant Slayer, every attack is now a thrust.'],
    ['Healing', 'A green beam from the Field Priest, a stronger light and green crosses on the healed unit.'],
    ['HP bars', 'A healed unit shows its HP bar with a green cross and glow, and the healed part lights up as the bar fills.'],
    ['Upgrade button', 'Back at the bottom of the squad panel, and blue when you can afford it.']
  ] },
  { v: '23.12 15:58', title: 'Military ranks and a new Ogre', items: [
    ['Ranks', 'Military badges replace the yellow dots: chevrons for Private to Sergeant, stars for officers, and a star in a wreath for General.'],
    ['Ogre', 'Rebuilt with much more detail: a new face with tusks, fur collar, tooth necklace, studded bracers and proper hands.'],
    ['Slayer', 'Dark grey cloth instead of blue.'],
    ['Cinder Knight', 'Dark grey shield that matches the armor.']
  ] },
  { v: '23.12 15:45', title: 'Field Priest XP and slimmer monsters', items: [
    ['Field Priest', 'Earns 50% more XP, so it ranks up faster.'],
    ['Ogre', 'Layered leather shoulder pad instead of iron, and no more blue on the loincloth.'],
    ['Dragon', 'Much slimmer body and head.'],
    ['Pit Fiend', 'Slimmer again.']
  ] },
  { v: '23.12 15:29', title: 'Win rates', items: [
    ['New', 'Win rates in the main menu: how often each unit is used and how often it wins in online matches.'],
    ['Sharing', 'Results are saved in your browser and shared with friends in the same lobby. Matches from before this update are not included.']
  ] },
  { v: '23.12 15:12', title: 'New looks and patch notes', items: [
    ['New', 'This page: every update is now listed here.'],
    ['Dragon', 'Rebuilt as a heavy proto-drake with a massive jaw, two legs and a spiked tail.'],
    ['Slayer', 'Dark grey armor without gold, a new closed helmet and smaller shoulder plates.'],
    ['Marksman', 'Dark leather armor without shoulder plates.'],
    ['Pit Fiend', 'Slimmer body.'],
    ['Cinder Knight', 'Black shield.'],
    ['Shieldbearer', 'Grey details instead of gold.'],
    ['Colors', 'No more blue on Archmage\'s staff, Gargoyles, Barkbear, Mortar Team and Great Eagle. Field Priest wears white.']
  ] },
  { v: '23.12 15:07', title: 'Upgrades change how units look', items: [
    ['Shieldbearer', 'Shield Wall gives a larger shield in solid steel.'],
    ['Ranger', 'Piercing Arrows gives a large white longbow.'],
    ['Field Priest', 'Holy Ward gives a taller sun staff.'],
    ['Wolf Pack', 'Blood Hunt gives longer claws and glowing red eyes.'],
    ['Mortar Team', 'Airburst gives a longer cannon with gold bands.'],
    ['Slayer', 'Carries a plain steel greatsword, and gets the jagged blade with Giant Slayer.'],
    ['Barkbear', 'Roar gives darker fur and antlers.'],
    ['Gargoyles', 'Burning Gaze gives glowing green eyes and green lasers.'],
    ['Marksman', 'Opening Shot gives a heavy crossbow with larger bolts.'],
    ['Great Eagle', 'Vanish turns it white and gold.'],
    ['Archmage', 'Arcane Beam gives a glowing white staff with floating crystals.'],
    ['Dragon', 'Splitting Fire turns it black, with red fire.'],
    ['Catapult', 'Shatter turns it into a trebuchet.'],
    ['Ogre', 'Earthshaker gives a larger, spiked iron club.'],
    ['Pit Fiend', 'Infernal Comet gives larger horns and a glowing green skull in its hand.']
  ] },
  { v: '23.12 14:44', title: 'Great Eagle and Field Priest', items: [
    ['Great Eagle', 'Attacks flying enemies first, anywhere on the field.'],
    ['Field Priest', 'Heals 20% more often (every 2.08 s, was 2.5 s).']
  ] },
  { v: '23.12 14:33', title: 'Elo', items: [
    ['Online', 'Elo rating shared by 1 vs 1 and 2 vs 2. Only matches with a real player in every place count.']
  ] },
  { v: '23.12 14:21', title: 'Tanks, castles and battle speed', items: [
    ['Tanks', 'Shieldbearer, Barkbear and Cinder Knight earn 50% more XP.'],
    ['Castles', 'The penalty for losing your castle is 25% weaker.'],
    ['Battle', 'Double speed starts 20 s earlier, with 35 s left on the clock.'],
    ['Interface', 'Clearer Upgrade and Rank up buttons.']
  ] },
  { v: '23.12 13:36', title: 'Online lobby', items: [
    ['Online', 'Create a lobby, pick teams and names, and return to the same lobby after a match.'],
    ['2 vs 2', 'You see your teammate\'s plan while you both deploy.'],
    ['2 vs 2', 'Each team has 300 HP.']
  ] },
  { v: '23.12 12:41', title: 'Slayer, Wolf Pack and Archmage', items: [
    ['Slayer', '15% slower attacks. Giant Slayer adds 10% of the target\'s max HP on every hit.'],
    ['Wolf Pack', 'Blood Hunt gives +50% damage and leaps of up to 10 squares.'],
    ['Archmage', 'Long white hair instead of the hat.']
  ] },
  { v: '23.12 12:12', title: 'Balance', items: [
    ['Shieldbearer', '10% less HP.'],
    ['Barkbear', '25% slower attacks, 25% more damage per hit.'],
    ['Marksman', '5% slower attacks.'],
    ['Cinder Knight', '10% less HP. Sunder Armor removes all armor.'],
    ['Mortar Team', 'Airburst hits all flying enemies within 3 squares.'],
    ['Slayer', '10% more damage per hit and 10% faster attacks.'],
    ['Wolf Pack', '15% more damage per hit. New look earlier the same day.'],
    ['Great Eagle', '10% more HP and damage.'],
    ['Field Priest', '20% more healing.']
  ] },
  { v: '23.12 03:55', title: 'Marksman and siege weapons', items: [
    ['Marksman', 'New unit, replaces Berserker.'],
    ['Catapult', 'Double damage to castles, but cannot hit enemies within 4 squares.'],
    ['Mortar Team', 'Fires three quick shells per attack.'],
    ['Ranger', 'Five figures per squad. Piercing Arrows bounces to one more enemy on every 4th shot.'],
    ['Teams', 'Each team has 150 HP in 1 vs 1.']
  ] },
  { v: '23.12 02:25', title: 'Match rules', items: [
    ['Start', 'Choose one of two pairs of units in round 1, for free.'],
    ['Gold', 'Start with 375 gold and earn 50 more per round.'],
    ['Battle', 'Battles last 60 s in round 1 and 10 s longer each round. Surviving squads then attack the enemy HP bar.'],
    ['Movement', 'Units find their way around each other.']
  ] }
];
