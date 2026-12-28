/** Room layout component kinds and sizes. Pure data (no Three) so 2D screens can import it. */
export type ComponentKind = 'rack' | 'switch' | 'pc' | 'monitor' | 'nas' | 'cam' | 'iot';

/** One placed component in a room layout, in room metres. */
export interface RoomComponent {
  /** Stable id; component ids are unique per space. */
  id: string;
  kind: ComponentKind;
  x: number;
  z: number;
  /** Inventory binding, or null when the device is not bound to an asset. */
  asset_id: string | null;
}

export const COMPONENT_KINDS: Record<ComponentKind, { label: string; size: { x: number; y: number; z: number }; y: number }> = {
  rack: { label: 'Server Rack', size: { x: 1.6, y: 3.2, z: 1.2 }, y: 0 },
  switch: { label: 'Switch', size: { x: 1.6, y: 0.4, z: 1.2 }, y: 0 },
  pc: { label: 'Workstation', size: { x: 1.0, y: 0.6, z: 0.8 }, y: 0 },
  monitor: { label: 'Monitor', size: { x: 1.6, y: 1.0, z: 0.15 }, y: 0 },
  nas: { label: 'NAS', size: { x: 1.2, y: 0.8, z: 1.0 }, y: 0 },
  cam: { label: 'Camera', size: { x: 0.5, y: 0.5, z: 0.5 }, y: 3.6 },
  iot: { label: 'IoT Hub', size: { x: 0.7, y: 0.4, z: 0.7 }, y: 0 },
};
