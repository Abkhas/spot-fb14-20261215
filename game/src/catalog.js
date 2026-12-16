// The ten sets, their three scenes each, the frame colours and the palette names.
// Differences per scene are fixed here (set.diffs); each scene's records are generated
// from this catalogue by layout.js and counted at runtime by scale.js.

export const SETS = [
  {
    id: 'dawn-camp',
    name: 'Dawn Oasis Camp',
    frame: '#C4602E',
    palette: 'warm sand, turquoise water, terracotta',
    diffs: 20,
    scenes: ['Dawn Oasis Camp', 'Tabby Tents at First Light', 'Milking Pens by the Water'],
  },
  {
    id: 'dune-crossing',
    name: 'Dune Caravan Crossing',
    frame: '#A9762F',
    palette: 'amber dunes, indigo shadow, teal',
    diffs: 22,
    scenes: ['Dune Caravan Crossing', 'Ridge Line Rope Walk', 'Saddle Repair Yard'],
  },
  {
    id: 'palm-well',
    name: 'Palm Well Market',
    frame: '#2B8C84',
    palette: 'palm green, turquoise well, terracotta',
    diffs: 23,
    scenes: ['Palm Well Market', 'Well Curb Bargaining', 'Datetent Lane'],
  },
  {
    id: 'salt-mirage',
    name: 'Salt-Flat Mirage Fair',
    frame: '#3D6FA8',
    palette: 'salt white, sky blue, ochre',
    diffs: 24,
    scenes: ['Salt-Flat Mirage Fair', 'Brine Pool Banners', 'Whirl Booth Row'],
  },
  {
    id: 'canyon-rest',
    name: 'Canyon Caravanserai',
    frame: '#B8452F',
    palette: 'red rock, cream walls, turquoise',
    diffs: 25,
    scenes: ['Canyon Caravanserai', 'Courtyard Water Clock', 'Gatekeepers Arcade'],
  },
  {
    id: 'lantern-wells',
    name: 'Night Lantern Wells',
    frame: '#3A3F86',
    palette: 'indigo night, lantern gold, turquoise',
    diffs: 26,
    scenes: ['Night Lantern Wells', 'Lantern Rope Ferry', 'Well-Side Lamps'],
  },
  {
    id: 'aqueduct',
    name: 'Sandstone Aqueduct',
    frame: '#C08A3E',
    palette: 'sandstone, turquoise water, terracotta',
    diffs: 27,
    scenes: ['Sandstone Aqueduct', 'Arch Waterfall Steps', 'Cistern Ledges'],
  },
  {
    id: 'spice-tents',
    name: 'Spice-Bazaar Tents',
    frame: '#C8452A',
    palette: 'saffron, paprika red, indigo',
    diffs: 28,
    scenes: ['Spice-Bazaar Tents', 'Pepper Scale Aisle', 'Indigo Dye Yard'],
  },
  {
    id: 'falcon-roost',
    name: 'Falcon Roost Cliffs',
    frame: '#8A6A2E',
    palette: 'ochre cliff, sky turquoise, rust',
    diffs: 29,
    scenes: ['Falcon Roost Cliffs', 'Nest Ledge Watch', 'Aviary Cages'],
  },
  {
    id: 'moon-reservoir',
    name: 'Moonlit Reservoir',
    frame: '#3E4E8F',
    palette: 'moonlight blue, turquoise water, indigo',
    diffs: 32,
    scenes: ['Moonlit Reservoir', 'Spillway Lanterns', 'Night Watch Tower'],
  },
];

/** Every difference record's hide class: eight kinds, named for how a traveller loses it. */
export const HIDE_CLASSES = [
  { id: 'sand-veil', name: 'Sand Veil', note: 'buried in the same dune colour' },
  { id: 'shadow-drift', name: 'Shadow Drift', note: 'hidden in a shadow edge' },
  { id: 'caravan-line', name: 'Caravan Line', note: 'lost in the row of camels' },
  { id: 'pattern-weave', name: 'Pattern Weave', note: 'a weave changed one stitch' },
  { id: 'well-glint', name: 'Well Glint', note: 'a glint moved on the water' },
  { id: 'palm-cluster', name: 'Palm Cluster', note: 'a palm frond folded differently' },
  { id: 'lantern-glow', name: 'Lantern Glow', note: 'a lamp halo shifted' },
  { id: 'mirage-edge', name: 'Mirage Edge', note: 'an edge blurred into the sky' },
];

/**
 * Change types, each with the words the finale medallion uses.
 * kind: gone | moved | colour | turned | size | extra | swap
 */
export const CHANGE_TYPES = [
  { id: 'gone', name: 'Gone', verb: 'vanished from the copy' },
  { id: 'moved', name: 'Moved', verb: 'shifted its place' },
  { id: 'colour', name: 'Recoloured', verb: 'changed hue' },
  { id: 'turned', name: 'Turned', verb: 'turned about' },
  { id: 'size', name: 'Resized', verb: 'grew or shrank' },
  { id: 'extra', name: 'Extra', verb: 'appeared only in the copy' },
  { id: 'swap', name: 'Swapped', verb: 'exchanged with a neighbour' },
];

export function changeType(id) {
  return CHANGE_TYPES.find((type) => type.id === id);
}

/** The points table (base tiers and streak multipliers), printed in the footer and settled by scoring.js. */
export const POINTS = {
  tiers: [
    { name: 'first ten', base: 50 },
    { name: 'past ten', base: 75 },
    { name: 'past twenty', base: 100 },
  ],
  tierAt: [10, 20],
  multipliers: [
    { streak: 2, x: 2 },
    { streak: 5, x: 3 },
  ],
  wrongClick: 5,
};

export const ROUTES = {
  dune: { id: 'dune', name: 'DUNE PASS', points: 1.2, rival: 1.2, hintCost: 2 },
  well: { id: 'well', name: 'WELL ROAD', points: 1, rival: 0.8, hintCost: 1 },
};

export const TOOLS = [
  { id: 'hint', name: 'HINT', price: 40, charges: 3 },
  { id: 'lens', name: 'LENS', price: 60, charges: 2 },
  { id: 'freeze', name: 'FREEZE', price: 90, charges: 1 },
];

export const STAKES = [0, 50, 100];
