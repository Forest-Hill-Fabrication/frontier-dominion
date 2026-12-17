'use strict';
// ===== Static game data for DnA Industries: Frontier Dominion =====
const DAY_SECONDS = 1.5; // real seconds per in-game day at 1x

const RANKS = [
  { g: 'O-1', t: 'Nova Cadet', merit: 0, cap: 8, img: 'o1' },
  { g: 'O-2', t: 'Nova Astral', merit: 120, cap: 12, img: 'o2' },
  { g: 'O-3', t: 'Nova Ascendant', merit: 350, cap: 16, img: 'o3' },
  { g: 'O-4', t: 'Nova Reagent', merit: 800, cap: 22, img: 'o4' },
  { g: 'O-5', t: 'Nova Sovereign', merit: 1500, cap: 28, img: 'o5' },
  { g: 'O-6', t: 'Nova Archon', merit: 2600, cap: 34, img: 'o6' },
  { g: 'O-7', t: 'Terra Nova', merit: 4200, cap: 42, img: 'o7' },
];

// ---- Space units. Player uses DnA codenames; rivals use generic hulls with the same stat lines.
const SHIPS = {
  firefly:   { name: 'Fire Fly', cls: 'Scout Fighter', serial: 'DAI-690', hp: 60, dmg: 4, rof: 0.5, range: 150, spd: 160, cost: 60, cp: 1, yard: 1, build: 2, size: 7, shape: 'dart', tech: null,
    desc: 'Fast scout fighter. Cheap, quick, and it sees further than anything else in the fleet. Fleets with a Fire Fly reveal planets two jumps out.' },
  wasp:      { name: 'Wasp', cls: 'Fighter', serial: 'DAI-231', hp: 95, dmg: 6, rof: 0.45, range: 160, spd: 125, cost: 90, cp: 1, yard: 1, build: 3, size: 8, shape: 'fighter', tech: null,
    desc: 'The standard Company fighter. Flies in squads of five under a Nova Cadet. Good against other fighters and in numbers against anything.' },
  hornet:    { name: 'Hornet', cls: 'Heavy Fighter', serial: 'DAI-815', hp: 160, dmg: 9, rof: 0.5, range: 175, spd: 105, cost: 150, cp: 1, yard: 2, build: 4, size: 10, shape: 'heavy', tech: 'hornet', rockets: true,
    desc: 'Heavy fighter with a rocket rack. Hits gunboats and frigates hard on its strafing runs.' },
  tarantula: { name: 'Tarantula', cls: 'Gunboat / Corvette', serial: 'DAI-201', hp: 480, dmg: 14, rof: 0.8, range: 240, spd: 72, cost: 320, cp: 2, yard: 2, build: 6, size: 16, shape: 'gunboat', tech: 'tarantula',
    desc: 'Gunboat with point-defense turrets. Shreds fighters and screens the bigger hulls.', flak: true },
  cicada:    { name: 'Cicada', cls: 'Frigate', serial: 'DAI-391', hp: 950, dmg: 24, rof: 1.0, range: 290, spd: 56, cost: 620, cp: 3, yard: 3, build: 9, size: 24, shape: 'frigate', tech: 'cicada',
    desc: 'Frigate. The backbone of a Flotilla, with long guns and a field repair bay that slowly patches nearby ships.', repair: true },
  scarab:    { name: 'Scarab', cls: 'Destroyer', serial: 'DAI-193', hp: 1900, dmg: 44, rof: 1.4, range: 340, spd: 42, cost: 1100, cp: 5, yard: 4, build: 13, size: 34, shape: 'destroyer', tech: 'scarab',
    desc: 'Destroyer. Heavy plasma batteries that outrange everything but a carrier group. One per Task Group by doctrine.' },
  monarch:   { name: 'Monarch', cls: 'Carrier', serial: 'DAI-135', hp: 3200, dmg: 18, rof: 0.6, range: 270, spd: 32, cost: 2100, cp: 8, yard: 5, build: 18, size: 48, shape: 'carrier', tech: 'monarch', carrier: true,
    desc: 'Carrier. Launches Wasp wings during battle and anchors a Carrier Fleet under a Nova Archon.' },
};
const ENEMY_SHIP_NAMES = { firefly: 'Picket', wasp: 'Interceptor', hornet: 'Raider', tarantula: 'Corvette', cicada: 'Cruiser', scarab: 'Battleship', monarch: 'Dreadnought' };

const GROUND = {
  rifle:    { name: 'Rifle Fire Team', size: 5, hp: 42, dmg: 6, rof: 0.75, range: 125, spd: 46, cost: 80, cp: 1, barracks: 1, build: 3, tech: null, ability: 'grenade',
    desc: 'A Vanguard fire-team lead and four troopers with Plasma Rifles, Sidearms, Blades, one Frag and one Smoke grenade each, and two Trauma Kits.' },
  spotter:  { name: 'Spotter Team', size: 2, hp: 36, dmg: 20, rof: 1.9, range: 250, spd: 44, cost: 95, cp: 1, barracks: 1, build: 3, tech: null, ability: 'mark',
    desc: 'Spotter / recon troopers. Long-range scopes, rangefinders, camo covering. Out-range everything on the ground.' },
  medic:    { name: 'Medic', size: 1, hp: 44, dmg: 4, rof: 0.9, range: 110, spd: 48, cost: 70, cp: 1, barracks: 1, build: 2, tech: null, heal: 9, ability: 'heal',
    desc: 'Combat medic with a full trauma bag. Heals Company troops, and can treat passive natives and wildlife, which turns them friendly.' },
  heavy:    { name: 'Heavy Weapons Team', size: 2, hp: 58, dmg: 5, rof: 0.16, range: 160, spd: 38, cost: 150, cp: 1, barracks: 2, build: 4, tech: 'heavy',
    desc: 'Heavy repeating plasma weapon with an assistant carrying spare cells. Suppressing fire that melts packs and swarms.', ability: 'demo' },
  engineer: { name: 'Engineer Team', size: 2, hp: 42, dmg: 5, rof: 0.8, range: 120, spd: 44, cost: 110, cp: 1, barracks: 2, build: 3, tech: 'engineer', ability: 'turret',
    desc: 'Engineer / comms troopers with breaching kits and a portable relay. Can deploy a plasma sentry turret and repair it.' },
  command:  { name: 'Command Element', size: 2, hp: 70, dmg: 8, rof: 0.7, range: 140, spd: 44, cost: 220, cp: 2, barracks: 3, build: 5, tech: 'command', aura: true, ability: 'rally',
    desc: 'A Nova Cadet with a System Sentinel advisor. Nearby troops fight harder; can call a rally that heals and speeds everyone around them.' },
};
const ENEMY_GROUND_NAMES = { rifle: 'Infantry Squad', spotter: 'Marksmen', medic: 'Field Medic', heavy: 'Heavy Gunners', engineer: 'Sappers', command: 'Warlord Guard' };

const STRUCTS = {
  mine:     { name: 'Mining Complex', max: 3, cost: [200, 420, 750], days: [6, 9, 12], desc: '+15 credits per day per level.' },
  yard:     { name: 'Shipyard', max: 5, cost: [300, 520, 850, 1250, 1800], days: [8, 10, 13, 16, 20], desc: 'Builds ships. Level sets the biggest hull: 1 Fire Fly/Wasp, 2 Hornet/Tarantula, 3 Cicada, 4 Scarab, 5 Monarch. Repairs ships in orbit.' },
  barracks: { name: 'Barracks', max: 3, cost: [200, 450, 800], days: [5, 8, 11], desc: 'Trains ground squads. Level 2 for heavy weapons and engineers, level 3 for command elements. Refills squads stationed here.' },
  defense:  { name: 'Defense Platform', max: 3, cost: [260, 520, 900], days: [7, 10, 13], desc: 'Orbital gun platform. Fights in every space battle at this planet. More levels, more platforms.' },
  lab:      { name: 'Research Lab', max: 3, cost: [260, 520, 900], days: [7, 10, 13], desc: 'Development research station. +2 research per day per level.' },
  bunker:   { name: 'Garrison Bunker', max: 2, cost: [220, 480], days: [6, 9], desc: 'Hardened plasma turrets that fight in ground battles here.' },
  shield:   { name: 'Planetary Shield', max: 1, cost: [650], days: [14], desc: 'Halves damage taken by defense platforms and bunkers, and blocks orbital bombardment.' },
};

const TECHS = [
  { id: 'hornet', name: 'Hornet Heavy Fighter', cost: 50, req: [], desc: 'Unlocks the Hornet (needs Shipyard 2).' },
  { id: 'heavy', name: 'Heavy Repeating Plasma', cost: 60, req: [], desc: 'Unlocks Heavy Weapons Teams (Barracks 2).' },
  { id: 'survey', name: 'Survey Doctrine', cost: 50, req: [], desc: 'Navigation survey charts: reveal every planet within two jumps of your territory.' },
  { id: 'mining', name: 'Mining Drones', cost: 80, req: [], desc: '+30% income from Mining Complexes.' },
  { id: 'tarantula', name: 'Tarantula Gunboat', cost: 90, req: ['hornet'], desc: 'Unlocks the Tarantula (Shipyard 2).' },
  { id: 'engineer', name: 'Breaching and Relays', cost: 70, req: [], desc: 'Unlocks Engineer Teams (Barracks 2).' },
  { id: 'medicine', name: 'Field Medicine', cost: 80, req: [], desc: 'Medics heal 50% faster; Trauma Kits heal twice as much.' },
  { id: 'xeno', name: 'Frontier Liaison Office', cost: 80, req: [], desc: 'Aid and annexation of natives cost 40% less.' },
  { id: 'plasma1', name: 'Plasma Cell Mk II', cost: 110, req: [], desc: '+15% ground weapon damage.' },
  { id: 'hull1', name: 'Modular Hull Plating', cost: 110, req: [], desc: '+15% ship hull.' },
  { id: 'lanes', name: 'Convoy Lane Beacons', cost: 120, req: ['survey'], desc: 'Fleets travel 30% faster.' },
  { id: 'orbital', name: 'Orbital Defense Grid', cost: 120, req: [], desc: 'Defense platforms and bunkers +50% strength.' },
  { id: 'cicada', name: 'Cicada Frigate', cost: 170, req: ['tarantula'], desc: 'Unlocks the Cicada (Shipyard 3).' },
  { id: 'command', name: 'Command Element Doctrine', cost: 150, req: ['heavy'], desc: 'Unlocks Command Elements (Barracks 3).' },
  { id: 'deflector', name: 'Deflector Screens', cost: 180, req: ['hull1'], desc: 'Ships regenerate hull slowly in battle.' },
  { id: 'plasma2', name: 'Plasma Cell Mk III', cost: 230, req: ['plasma1'], desc: 'Another +15% ground weapon damage.' },
  { id: 'hull2', name: 'Reactive Hull Plating', cost: 230, req: ['hull1'], desc: 'Another +15% ship hull.' },
  { id: 'scarab', name: 'Scarab Destroyer', cost: 290, req: ['cicada'], desc: 'Unlocks the Scarab (Shipyard 4).' },
  { id: 'terraform', name: 'Terraforming Rigs', cost: 260, req: ['mining'], desc: 'Lets you spend 800 credits to remove the danger from a planet you own.' },
  { id: 'monarch', name: 'Monarch Carrier', cost: 460, req: ['scarab'], desc: 'Unlocks the Monarch (Shipyard 5). Needs an Exotic Matter world to build.' },
];

const PLANET_TYPES = {
  terran:   { name: 'Terran', c1: '#5fa86a', c2: '#2f5f8f', ground: '#3d5a37', g2: '#4c6b40' },
  desert:   { name: 'Desert', c1: '#d9b26a', c2: '#a8743a', ground: '#8a6b3e', g2: '#9c7a48' },
  ice:      { name: 'Ice', c1: '#e3f1fb', c2: '#8fb7d6', ground: '#9fb6c6', g2: '#b4c9d6' },
  volcanic: { name: 'Volcanic', c1: '#e0573a', c2: '#3b1d1a', ground: '#3a2622', g2: '#4b2e27' },
  jungle:   { name: 'Jungle', c1: '#3e9a4a', c2: '#1d4d2a', ground: '#25432a', g2: '#2f5334' },
  ocean:    { name: 'Ocean', c1: '#3f8fd6', c2: '#193e78', ground: '#3b5b6e', g2: '#46697c' },
  barren:   { name: 'Barren', c1: '#9c958c', c2: '#59544e', ground: '#5d5852', g2: '#6a645d' },
  toxic:    { name: 'Toxic', c1: '#b8d24a', c2: '#4e6a1c', ground: '#4c5a2a', g2: '#5a6a30' },
  gas:      { name: 'Gas Giant', c1: '#e0a36b', c2: '#8a5aa8', ground: '#4b4058', g2: '#574a66' },
  crystal:  { name: 'Crystal', c1: '#b9a6f0', c2: '#4a3c8a', ground: '#43406b', g2: '#504b7c' },
};

const RESOURCES = {
  alloy:    { name: 'Alloy Veins', icon: '⛏', desc: 'Rich metal seams. +30 credits per day.', w: 3 },
  exchange: { name: 'Credit Exchange', icon: '¤', desc: 'Old trade hub with live markets. +50 credits per day.', w: 2 },
  relics:   { name: 'Precursor Relics', icon: '✦', desc: 'Alien ruins Development wants to reverse-engineer. +4 research per day.', w: 2 },
  yards:    { name: 'Shipyard Ruins', icon: '⚓', desc: 'A wrecked orbital yard. Ships built here cost 25% less and build faster.', w: 2 },
  fertile:  { name: 'Fertile Biome', icon: '❦', desc: 'Food and recruits. Ground squads built here cost 25% less; squads here refill fast.', w: 2 },
  crystal:  { name: 'Lattice Crystals', icon: '◆', desc: 'Shield-grade crystal. Every one you hold gives all your ships +5% hull.', w: 2 },
  flora:    { name: 'Medicinal Flora', icon: '✚', desc: 'Every one you hold heals your troops faster in battle (+20% medic healing).', w: 2 },
  array:    { name: 'Listening Array', icon: '◉', desc: 'Deep-space sensor dish. Reveals every planet within three jumps.', w: 2 },
  fuel:     { name: 'Deuterium Seas', icon: '⛽', desc: 'Fleet fuel. Every one you hold makes your fleets 10% faster.', w: 2 },
  exotic:   { name: 'Exotic Matter', icon: '✺', desc: 'Required to build Monarch carriers. +2 research per day.', w: 1 },
  fortress: { name: 'Ancient Fortress', icon: '♜', desc: 'A buried fortress. The holder gets a free level 2 bunker strength and +1 defense platform.', w: 1 },
  wormhole: { name: 'Wormhole Anchor', icon: '◎', desc: 'A stable wormhole. Adds a lane to a distant planet. Navigation would kill for it.', w: 1 },
};

const DANGERS = {
  none:      { name: 'None', desc: 'Nothing unusual.', w: 5 },
  ionstorm:  { name: 'Ion Storms', icon: '⚡', desc: 'Fleets in orbit lose hull every day. Space battles here have lightning strikes.', w: 2 },
  predators: { name: 'Apex Predators', icon: '☠', desc: 'A Thornback Behemoth lives here and joins every ground battle. It is always hostile.', w: 2 },
  radiation: { name: 'Radiation Belt', icon: '☢', desc: 'Ground troops slowly lose health in battle. Garrisons lose strength over time.', w: 2 },
  asteroids: { name: 'Asteroid Field', icon: '☄', desc: 'Space battles are full of drifting rock that smashes small craft.', w: 2 },
  flares:    { name: 'Solar Flares', icon: '☀', desc: 'Flares blind targeting systems in space battles every few seconds.', w: 2 },
  plague:    { name: 'Blight', icon: '☣', desc: 'Income from this planet is halved.', w: 1 },
  quakes:    { name: 'Seismic Activity', icon: '≋', desc: 'Earthquakes hit random spots during ground battles.', w: 2 },
  haven:     { name: 'Pirate Haven', icon: '⚑', desc: 'Raiders drift in. Every so often a pirate band attacks whoever holds this planet.', w: 1 },
};

const NATIVES = {
  colonists: { name: 'Holdout Colonists', desc: 'Settlers from a failed charter who stayed. Rifle militia behind barricades.', unit: { hp: 40, dmg: 6, rof: 0.9, range: 130, spd: 42, look: 'human', col: '#c9b48a' } },
  ssari:     { name: 'Ssari Clans', desc: 'Tall, quick natives who throw crystal-tipped javelins and know every ridge.', unit: { hp: 50, dmg: 9, rof: 1.3, range: 140, spd: 55, look: 'ssari', col: '#7fd0b8' } },
  caretakers:{ name: 'Caretaker Drones', desc: 'Precursor machines that still tend their ruins. They fire arc beams at anything that threatens the site.', unit: { hp: 70, dmg: 7, rof: 0.8, range: 150, spd: 36, look: 'drone', col: '#a9c4ff' } },
  mirefolk:  { name: 'Mirefolk', desc: 'Amphibious natives who fight in packs with bone harpoons. Slow on land, very tough.', unit: { hp: 80, dmg: 8, rof: 1.1, range: 90, spd: 34, look: 'mire', col: '#8aa86a' } },
};

const FAUNA = {
  hounds:   { name: 'Gravel Hounds', desc: 'Pack hunters with stone-plated hides. Fast and bite hard.', unit: { hp: 45, dmg: 7, rof: 0.7, range: 18, spd: 85, look: 'hound', col: '#9a8468' }, pack: [4, 8] },
  skyrays:  { name: 'Skyrays', desc: 'Gliding rays that spit caustic slime from above.', unit: { hp: 35, dmg: 6, rof: 1.0, range: 110, spd: 70, look: 'ray', col: '#d9a6e8' }, pack: [3, 6] },
  crawlers: { name: 'Glass Crawlers', desc: 'Armored silica beetles the size of a truck. Slow, very hard to kill.', unit: { hp: 160, dmg: 14, rof: 1.4, range: 22, spd: 30, look: 'crawler', col: '#b8e6f0' }, pack: [2, 4] },
  stalkers: { name: 'Mire Stalkers', desc: 'Ambush predators that hide in mud and lunge.', unit: { hp: 70, dmg: 12, rof: 1.0, range: 20, spd: 60, look: 'stalker', col: '#6d8a4a' }, pack: [3, 5] },
};
const BEHEMOTH = { name: 'Thornback Behemoth', unit: { hp: 1400, dmg: 40, rof: 1.6, range: 34, spd: 26, look: 'behemoth', col: '#7a5a3a' } };

const FACTIONS = [
  { name: 'Ashkar Knives', short: 'Ashkar', color: '#e0574c', trait: 'raiders', traitDesc: 'Pirate clans. Small craft cost 25% less and they attack often.',
    desc: 'The Ashkar Knives started as a smuggler crew and grew into a pirate confederacy. They hit convoys, burn what they cannot carry, and answer to no charter.' },
  { name: 'Hollow Reach Raiders', short: 'Hollow Reach', color: '#ef8f35', trait: 'plunder', traitDesc: 'Every planet they take pays them a looting bonus.',
    desc: 'Raiders from the dead mining belts of the Hollow Reach. They strip worlds to the bedrock and move on.' },
  { name: 'Veyra Combine', short: 'Veyra', color: '#a873e8', trait: 'rich', traitDesc: 'A rival corporation with 30% more income.',
    desc: 'A core-world corporation that wants the frontier charters DnA Industries holds. Polished, rich, and patient.' },
  { name: 'Kethari Brood', short: 'Kethari', color: '#c9d13b', trait: 'swarm', traitDesc: 'Alien swarm. Ground forces cost 35% less.',
    desc: 'An insectile species that expands by seeding worlds. Their ground waves are endless; their ships are grown, not built.' },
  { name: 'Iron Covenant', short: 'Covenant', color: '#9aa3ad', trait: 'armored', traitDesc: 'Ships have 25% more hull.',
    desc: 'A militant order of foundry worlds. They build heavy and slow and believe the frontier owes them tribute.' },
  { name: 'Solace Collective', short: 'Solace', color: '#38c7d6', trait: 'fortified', traitDesc: 'Defenses are 50% stronger; slower to attack.',
    desc: 'A federation of habitat worlds who claim to want only peace and build walls to prove it.' },
  { name: 'Thorn Mandate', short: 'Thorn', color: '#e0508f', trait: 'militarist', traitDesc: 'Ground troops hit 20% harder and they attack often.',
    desc: 'A military junta that took a whole sector by force. Everything is a campaign to them.' },
  { name: 'Obsidian Cartel', short: 'Obsidian', color: '#7c68c9', trait: 'smugglers', traitDesc: 'Fleets move 30% faster.',
    desc: 'Smugglers who run dark lanes Navigation has never charted. Fast ships, no flags.' },
  { name: 'Grey Tide', short: 'Grey Tide', color: '#d8dce3', trait: 'machines', traitDesc: 'Machine remnant. Units repair themselves after battle.',
    desc: 'A swarm of self-repairing war machines left over from some forgotten war. Nobody has talked to them; nobody is sure they can talk.' },
  { name: 'Vaunt Dominion', short: 'Vaunt', color: '#d6a23a', trait: 'imperial', traitDesc: 'Starts with an extra fortified world.',
    desc: 'A minor empire with old money and older grudges. They consider every frontier world theirs by right.' },
];
const PLAYER_COLOR = '#3faa5c';

const DIFFICULTY = {
  cadet:     { name: 'Cadet', ai: 0.7, aggro: 0.6, start: 2000 },
  officer:   { name: 'Officer', ai: 1.0, aggro: 1.0, start: 1500 },
  sovereign: { name: 'Sovereign', ai: 1.35, aggro: 1.3, start: 1200 },
  terranova: { name: 'Terra Nova', ai: 1.75, aggro: 1.6, start: 1000 },
};

const NAME_A = ['Ka', 'Ve', 'Or', 'Thal', 'Mi', 'Sar', 'Dra', 'Ny', 'Eo', 'Cor', 'Vash', 'Il', 'Tor', 'Bel', 'Que', 'Zan', 'Ash', 'Hel', 'Rho', 'Ty', 'Kel', 'Mor', 'Ae', 'Lyr', 'Fen', 'Gal', 'Os', 'Pra', 'Ux', 'Ys'];
const NAME_B = ['ri', 'lo', 'thi', 'ma', 'ne', 'ra', 'vo', 'ce', 'du', 'xa', 'na', 'te', 'mi', 'sa', 'ga', 'lu', 'ki', 'ro', 'phe', 'qua'];
const NAME_C = ['on', 'is', 'ar', 'us', 'ia', 'or', 'ex', 'um', 'es', 'ae', 'oth', 'an', 'ix', 'el', 'ys', ''];
const NAME_SUF = ['', '', '', '', ' Prime', ' II', ' III', ' IV', ' Minor', ' Reach', ' Deep', "'s Rest", ' Station'];

// What each unit is for: shown in the recruit lists and the encyclopedia
const ROLES = {
  firefly:   { role: 'Scout', strong: 'Spotting. A fleet with one sees planets two jumps away', weak: 'Any real fight. Thin hull, light guns', pick: 'Cheap eyes early on, or to see what a rival has parked next door before you commit.' },
  wasp:      { role: 'Fighter', strong: 'Enemy fighters and scouts. Cheap enough to mass', weak: 'Gunboats with flak, which deal almost double damage to small craft. Does 30% less damage to frigates and bigger', pick: 'Your opening fleet, and the cheap screen around your bigger ships.' },
  hornet:    { role: 'Strike fighter', strong: 'Gunboats and corvettes. Its homing rockets hit for over twice a normal shot', weak: 'Flak gunboats, and it struggles against capital hulls', pick: 'To kill enemy gunboats so your Wasps survive, or to add punch to a fighter group.' },
  tarantula: { role: 'Anti-fighter gunboat', strong: 'Fighters and scouts. Flak deals 1.8× damage to small craft', weak: 'Frigates and destroyers, which outrange and outlast it', pick: 'When the enemy fields lots of fighters, or to escort troop fleets cheaply.' },
  cicada:    { role: 'Line frigate', strong: 'Gunboats and holding a line. Long guns, and it repairs nearby ships during battle', weak: 'Destroyers outrange it. Fighter swarms can wear it down', pick: 'The backbone of a real fleet. Two or three Cicadas keep everything around them alive.' },
  scarab:    { role: 'Destroyer', strong: 'Frigates, gunboats and orbital platforms. Longest guns in the fleet', weak: 'Slow and expensive. Hornet rockets and swarms can catch it alone', pick: 'To crack defended worlds and enemy capital ships. Escort it with fighters.' },
  monarch:   { role: 'Carrier', strong: 'Staying power. Huge hull, and it launches Wasp wings mid-battle (E)', weak: 'Its own guns are weak, and it is very slow and costly', pick: 'As the flagship of a late-game fleet, where free fighters every battle add up.' },
  rifle:     { role: 'Line infantry', strong: 'Everything a little. Five troopers per team and a frag grenade (Q)', weak: 'Heavy weapons and turrets at close range. Spotters outrange it', pick: 'The bulk of every landing. Cheap, sturdy in numbers, never a bad buy.' },
  spotter:   { role: 'Sniper / recon', strong: 'Heavy weapons, turrets and big beasts. Longest range on the ground, hard-hitting shots', weak: 'Anything that closes the distance. Only two troopers and slow to fire', pick: 'To pick off dangerous targets from behind your riflemen.' },
  medic:     { role: 'Support', strong: 'Keeping squads alive. Also treats passive natives and wildlife until they turn friendly', weak: 'Fighting. Barely armed', pick: 'One or two per landing, and always for planets with passive natives you want on your side.' },
  heavy:     { role: 'Heavy weapons', strong: 'Groups and swarms. Highest sustained damage on the ground, plus a demo charge (F) for bunkers', weak: 'Slow, and spotters outrange it', pick: 'Against wildlife packs, dug-in garrisons and bunker lines.' },
  engineer:  { role: 'Combat engineer', strong: 'Holding ground. Deploys a plasma sentry turret (F) that keeps firing on its own', weak: 'Light weapons, only two troopers', pick: 'To defend a captured position, or when you need extra guns without extra command points.' },
  command:   { role: 'Officer', strong: 'Buffing others. Nearby troops deal +20% damage, and Rally (F) heals and speeds everyone around', weak: 'Costs 2 command points, and losing it removes the bonus', pick: 'For big landings, where +20% on every squad is worth far more than one more team.' },
};

// Codex: how every item, ability and mechanic works. cat groups entries in the Codex list.
const CODEX = [
  // ----- ground kit and abilities
  { cat: 'Battle Kit & Abilities', title: 'Frag Grenade', key: 'Q (ground)', who: 'Rifle Fire Teams. One per trooper.', body: 'Select rifle troopers and press Q with the cursor on the target. Up to three troopers within 220 range of the cursor throw at once. Each grenade lands after a short flight and blasts a 46-unit radius for 34 damage, less toward the edge. It hits anything in the blast except your own troops, so do not throw into a melee.', tip: 'Best against clumped wildlife packs and troops hiding behind a bunker or sandbags, where rifle fire keeps missing.' },
  { cat: 'Battle Kit & Abilities', title: 'Smoke Grenade', key: 'E (ground)', who: 'Rifle Fire Teams. One per team.', body: 'Drops an 85-radius smoke cloud at the cursor for 12 seconds. Any shot fired into, out of or through the cloud has a 65% chance to miss. It works both ways, so your own troops inside it shoot badly too.', tip: 'Throw it between your troops and a turret or a bunker line, then cross the open ground under it.' },
  { cat: 'Battle Kit & Abilities', title: 'Trauma Kit', key: 'R (ground)', who: 'Every trooper carries two.', body: 'Press R with troops selected. Every selected trooper under 75% health uses a kit and heals 35% of max health (70% with the Field Medicine research). Troopers above 75% keep their kits.', tip: 'Use it after a fight, not during. A medic heals for free, but kits are instant.' },
  { cat: 'Battle Kit & Abilities', title: 'Sentry Turret', key: 'F (ground)', who: 'Engineer Teams. One per team.', body: 'The engineer deploys an automated plasma turret at the cursor: 260 health, 200 range, fires twice a second. It stays for the rest of the battle and keeps shooting on its own.', tip: 'Place it covering the way the enemy will come, or behind your line so it shoots over your riflemen.' },
  { cat: 'Battle Kit & Abilities', title: 'Rally', key: 'F (ground)', who: 'Command Elements. Once per battle.', body: 'Every friendly trooper within 260 of the officer heals 25% and gets the Rally bonus for 8 seconds: 40% faster movement, 25% more damage and faster firing.', tip: 'Save it for the push across open ground, or to save a squad that is about to break.' },
  { cat: 'Battle Kit & Abilities', title: 'Demo Charge', key: 'F (ground)', who: 'Heavy Weapons Teams. One per team.', body: 'The team sets a charge at the cursor, which must be within 120 of them. Two seconds later it blows for 120 damage in a 70-unit radius. Big enough to crack a bunker or a turret.', tip: 'Move the heavy team up to the wall under smoke, set the charge, and pull back.' },
  { cat: 'Battle Kit & Abilities', title: 'Command Aura', key: 'Passive', who: 'Command Elements.', body: 'While a Command Element is alive, every friendly trooper within 180 of it deals 20% more damage.', tip: 'Keep the officer one rank behind the front line. If it dies the bonus is gone.' },
  { cat: 'Battle Kit & Abilities', title: 'Medic Healing', key: 'Passive', who: 'Medics.', body: 'Twice a second a medic heals the most wounded friendly trooper within 140 (more with the Field Medicine research and Flora resources). Medics also treat passive natives and wildlife: three treatments turn their whole group friendly.', tip: 'Medics have weak guns. Put them in the back rank, which formations do automatically.' },
  // ----- space abilities
  { cat: 'Battle Kit & Abilities', title: 'Overcharge', key: 'Q (space)', who: 'Every selected ship. 25-second recharge.', body: 'Selected ships deal 50% more damage for 6 seconds.', tip: 'Fire it when your capital ships are in range of theirs, not while closing.' },
  { cat: 'Battle Kit & Abilities', title: 'Launch Wasps', key: 'E (space)', who: 'Monarch carriers. 30-second recharge.', body: 'Each selected carrier launches a wing of four Wasp fighters that fight for the rest of the battle. They are not added to your fleet afterward.', tip: 'Launch early so the wing is already fighting when the enemy fighters arrive.' },
  { cat: 'Battle Kit & Abilities', title: 'Damage Control', key: 'R (space)', who: 'Every selected ship. 40-second recharge.', body: 'Selected ships repair 20% of their hull at once.', tip: 'Select only the ships that are hurt so the recharge is not wasted on healthy ones.' },
  // ----- mechanics
  { cat: 'How Combat Works', title: 'Veterans and Green Armor', body: 'New troopers wear white armor. A squad earns green armor after it actually fights in a battle (it fires or gets hit) and survives. Veterans have 25% more health and damage. Ships earn half a step of veterancy per space battle they fight in, for up to 15% more hull and damage. Units that sat out a battle stay as they were, even if they were in the same fleet.', tip: '' },
  { cat: 'How Combat Works', title: 'Command Points', body: 'Every unit costs command points (CP). A fleet can hold as many CP as your rank allows, shown as "cap" next to your rank. Earn merit by winning battles and taking planets to raise your rank and cap.', tip: 'Split big fleets to move more total force than one fleet can carry.' },
  { cat: 'How Combat Works', title: 'Formations', key: 'Z / right-drag', body: 'Line, Column, Wedge, Block and Spread set how selected units stand when they reach a move order. Right-click and drag on the ground to set the formation\'s width and facing: units face away from where they are now. Medics, officers and capital ships take the rear slots. Formation slots avoid rocks.', tip: 'Line to bring every rifle to bear, Column to move through gaps, Spread against grenades and artillery.' },
  { cat: 'How Combat Works', title: 'Attack-Move', key: 'X', body: 'Press X (or the Attack-move button), then click a spot. Units walk there but stop to fight anything hostile they meet. A normal move order makes them walk past enemies, only returning fire.', tip: 'Use attack-move when advancing, and plain move to retreat.' },
  { cat: 'How Combat Works', title: 'Hold and Stop', key: 'H', body: 'Hold makes units stay where they are and engage only what comes into range. Stop cancels orders, and the units pick targets on their own again.', tip: '' },
  { cat: 'Bases and Fortifications', title: 'Fortified Bases', body: 'Every owned planet has a fortified base on the ground: an outer ring of sandbags, an inner wall line (with Defense or Bunker upgrades, or a Barracks), a command post, and bunkers and gun towers depending on the planet\'s Bunker and Defense levels. Rivals\' bases and your own work the same way.', tip: 'Scout the base before landing: the number of bunkers and towers tells you how hard it will be.' },
  { cat: 'Bases and Fortifications', title: 'Sandbags and Walls', body: 'A trooper standing right behind a sandbag line or wall is in cover. Shots from the far side miss 40% of the time against sandbags and 55% against walls. Troopers dug in at a cover spot also see and shoot 10% further and take half damage from grenades. Shots from the same side, or from the flank past the end of a line, ignore the cover. Units walk around the lines through the gaps.', tip: 'Flank a defended line instead of charging it head on, or smoke it first.' },
  { cat: 'Bases and Fortifications', title: 'Using Cover Yourself', body: 'Move troopers up to a sandbag line or wall and they take the nearest free cover spot when they stop. When you defend your own planet, your garrison starts in the fortifications on Hold, already in cover.', tip: 'A Hold order keeps your troopers in cover instead of chasing enemies into the open.' },
  { cat: 'Bases and Fortifications', title: 'How Defenders Fight', body: 'Enemy defenders man the outer sandbags first and stay in cover, firing at whatever comes in range. They only leave cover to fight intruders that are already inside the base. They throw frag grenades at clumped attackers, pop smoke when they are pinned down, and use trauma kits when badly hurt.', tip: 'Spread out (formation Spread) when you close in, so one grenade cannot hit a whole squad.' },
  { cat: 'Bases and Fortifications', title: 'Command Post, Bunkers and Towers', body: 'The command post is the heart of the base and fights back with a light gun. Bunkers (one per Bunker level, up to 4) have heavy guns at 200 range. Gun towers (one per Defense level, up to 3) rotate and fire at 220 range. Walls and sandbags cannot be destroyed.', tip: 'Heavy troopers and demo charges take down buildings fastest.' },
  { cat: 'Bases and Fortifications', title: 'Barracks Reinforcements', body: 'A planet with a Barracks sends out a fresh team of three rifle troopers every 40 seconds during a ground battle, for 2 waves plus one per Barracks level. Destroying the barracks stops the waves.', tip: 'Hit the barracks early in a long siege.' },
  { cat: 'Bases and Fortifications', title: 'Winning a Ground Assault', body: 'A ground battle is won when every enemy trooper is dead AND every enemy building (command post, bunkers, gun towers, barracks) is destroyed, whichever comes last. Walls and sandbags do not count. You lose if all your troops are gone.', tip: '' },
  { cat: 'Space Tactics', title: 'Capital Ship Tactics', body: 'Corvettes, frigates, destroyers and carriers close to about 80% of their gun range, then stop and turn their broadside to the enemy. A ship firing broadside deals 20% more damage. If an enemy gets too close they back off slowly. Big ships turn slowly, so plan their angle. The enemy fleet advances together at the pace of its slowest capital ship.', tip: 'Park your big ships at long range and let the enemy come to you.' },
  { cat: 'Space Tactics', title: 'Fighter Tactics', body: 'Fighters fly strafing runs: they dive at a target, fire, break off past it and come around again, so they are hard to pin down. With nothing to attack, fighters form up around the nearest friendly capital ship and escort it.', tip: 'Gunboats with flak (Tarantula) are the best answer to enemy fighters.' },
  { cat: 'Space Tactics', title: 'Hardpoints', body: 'Frigates and bigger have four hardpoints, shown as small icons on the hull: Engines (E), two Gun batteries (G) and a Shield generator (S). Right-click a hardpoint to focus fire on it. Aimed shots hit the hardpoint and pass half their damage to the hull. Stray shots sometimes hit a hardpoint too. Engines destroyed: the ship moves at 40% speed. Each gun battery destroyed: the ship deals 35% less damage. Shield generator: while it works the ship takes 25% less damage.', tip: 'Knock out the shield generator first, then the hull goes down much faster. Kill the guns on a ship you cannot finish quickly.' },
  { cat: 'How Combat Works', title: 'Cover and Misses', body: 'Shots at a target standing next to a rock miss 25% of the time. Smoke makes shots miss 65% of the time. Shields halve damage. Small fighters deal 30% less damage to frigates and bigger, and flak gunboats deal 1.8 times damage to small craft.', tip: '' },
  { cat: 'How Combat Works', title: 'Orbit and Landings', body: 'Troops can only land freely once orbit is clear. Enemy warships or orbital defense platforms block landings: send a fleet with warships to win the space battle first. A fleet of only troops can Run the Blockade instead, but the platforms shoot down 10 to 45% of the dropships on the way in, depending on their strength.', tip: 'Always send at least a few warships with a troop fleet.' },
  { cat: 'How Combat Works', title: 'Natives and Wildlife', body: 'Natives and wildlife start hostile, passive or friendly. Passive groups turn hostile if you hurt them, and friendly if you help them (medic treatment, aid, or killing what attacks them). Friendly natives fight beside you and can be annexed peacefully.', tip: '' },
];
