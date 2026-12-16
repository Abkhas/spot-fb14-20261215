// Every scale figure on screen comes from here, counted over the built world's records:
// sets, scenes, differences, per-set and per-scene totals, and per-class and per-type counts.
import { HIDE_CLASSES } from './catalog.js';

export function countScale(world) {
  const perSet = world.map((entry) => ({
    id: entry.set.id,
    name: entry.set.name,
    scenes: entry.scenes.length,
    differences: entry.scenes.reduce((sum, scene) => sum + scene.records.length, 0),
  }));
  const scenes = world.reduce((sum, entry) => sum + entry.scenes.length, 0);
  const differences = perSet.reduce((sum, entry) => sum + entry.differences, 0);
  return { sets: world.length, scenes, differences, perSet };
}

/** Counts by hide class and change type over a set of records. */
export function countRecords(records, classes) {
  const byClass = new Map(classes.map((entry) => [entry.id, 0]));
  const byType = new Map();
  for (const record of records) {
    byClass.set(record.hideClass, (byClass.get(record.hideClass) ?? 0) + 1);
    byType.set(record.changeType, (byType.get(record.changeType) ?? 0) + 1);
  }
  return { byClass, byType };
}

/** Per hide-class totals over the whole world, for the atlas. */
export function classTotals(world) {
  const all = world.flatMap((entry) => entry.scenes.flatMap((scene) => scene.records));
  const { byClass } = countRecords(all, HIDE_CLASSES);
  return HIDE_CLASSES.map((entry) => ({ ...entry, count: byClass.get(entry.id) ?? 0 }));
}
