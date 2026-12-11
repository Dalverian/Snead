export type RadiationKind =
  | 'alpha'
  | 'beta'
  | 'gamma'
  | 'fast_neutron'
  | 'thermal_neutron';

export type GameStatus = 'menu' | 'playing' | 'criticality';

export interface RadiationSpec {
  kind: RadiationKind;
  family: 'Alpha' | 'Beta' | 'Gamma' | 'Neutron';
  label: string;
  shortLabel: string;
  symbol: string;
  points: number;
  hexColor: string;
  threeColor: number;
  description: string;
}

export type RadiationCounts = Record<RadiationKind, number>;

export interface HudSnapshot {
  score: number;
  targetScore: number;
  counts: RadiationCounts;
  cpm: number;
  kEff: number;
  elapsedSeconds: number;
  nearestKind: RadiationKind | null;
  lastPickup: {
    id: number;
    kind: RadiationKind;
    points: number;
    label: string;
    symbol: string;
    hexColor: string;
  } | null;
}

export interface RunSummary {
  score: number;
  elapsedSeconds: number;
  counts: RadiationCounts;
  totalCollected: number;
  isNewBestTime: boolean;
}

export interface MobileInputState {
  moveX: number; // -1..1
  moveZ: number; // -1..1 (forward is -1)
  jump: boolean;
  turnDelta: number;
}
