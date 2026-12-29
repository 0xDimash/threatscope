/**
 * Build-time discovery of the optional worker modules. Each `import.meta.glob` uses one exact
 * path: while a worker's module is not on this branch the record is empty and its route renders
 * the honest "module not available in this build" page instead of a stub.
 */
import { loadOptionalModule, type ModuleLoad } from './shellModules';

const LOG_MODULES = import.meta.glob('../import/index.ts');
const AI_MODULES = import.meta.glob('./aiWorkspace.ts');
const CITY_MODULES = import.meta.glob('./cityWorkspace.ts');
const BUILDING_MODULES = import.meta.glob('../scene/building.ts');

export function loadLogImport(): Promise<ModuleLoad> {
  return loadOptionalModule(LOG_MODULES, '../import/index.ts');
}

export function loadAiWorkspace(): Promise<ModuleLoad> {
  return loadOptionalModule(AI_MODULES, './aiWorkspace.ts');
}

export function loadCityWorkspace(): Promise<ModuleLoad> {
  return loadOptionalModule(CITY_MODULES, './cityWorkspace.ts');
}

export function loadBuildingScene(): Promise<ModuleLoad> {
  return loadOptionalModule(BUILDING_MODULES, '../scene/building.ts');
}
