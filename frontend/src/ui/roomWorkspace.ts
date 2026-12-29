/**
 * Room-only UI cluster: HUD, replay/timeline, network map, device details, figures and event export.
 * Loaded only when a room opens so local 2D routes do not download or parse it.
 */
export { createHud } from './hud';
export { mountFeedControl } from './feedControl';
export { mountReplay } from './replay';
export { mountTimeline } from './timeline';
export { createFigureTools, downloadBlob, figureFileName } from './figures';
export { openDeviceDetails } from './deviceDetails';
export { eventsToCsv } from './eventExport';
export { openNetworkMap } from './networkMap';
export { openRoomDirectory } from './roomDirectoryPanel';
export { collectPages } from './replayMath';
export { mountDockSync } from './dock';
