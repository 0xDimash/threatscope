import type { BuildingModel } from './buildingModel';

/** One storey mark on the tower elevation ruler (world y follows floor elevation). */
export interface TowerStageTick {
  level: number;
  y: number;
  /** Every fifth floor (and the top) gets a longer tick. */
  major: boolean;
  /** Sparse floor codes keep the scale readable at small sizes. */
  label: boolean;
  text: string;
}

/**
 * Deterministic elevation-ruler ticks for the tower overview: one tick per floor, longer ticks
 * every five floors, and floor-code labels on L0, every tenth floor, and the top floor.
 */
export function towerStageTicks(model: BuildingModel): TowerStageTick[] {
  const floors = model.floors;
  if (floors.length === 0) return [];
  const first = floors[0];
  const last = floors[floors.length - 1];
  const labeled = new Set<number>([first.level, last.level]);
  for (const floor of floors) {
    if (floor.level > first.level && floor.level < last.level && floor.level % 10 === 0) labeled.add(floor.level);
  }
  return floors.map((floor) => ({
    level: floor.level,
    y: floor.elevation,
    major: floor.level === last.level || floor.level % 5 === 0,
    label: labeled.has(floor.level),
    text: floor.shortName,
  }));
}
