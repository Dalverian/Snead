export type RadiationKind =
  | 'alpha'
  | 'beta'
  | 'gamma'
  | 'fast_neutron'
  | 'thermal_neutron';

export type GameStatus = 'menu' | 'playing' | 'win' | 'death';

export type DecayStage =
  | 'Nominal'
  | 'Contaminated'
  | 'Degraded'
  | 'Severe Decay'
  | 'Fatal Criticality';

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

export interface HudEvent {
  id: number;
  type: 'ram' | 'radiation';
  label: string;
  detail: string;
  hexColor: string;
}

export interface HudSnapshot {
  level: number;
  ramCollected: number;
  ramTarget: number;
  dose: number;
  maxDose: number;
  decayStage: DecayStage;
  counts: RadiationCounts;
  cpm: number;
  kEff: number;
  elapsedSeconds: number;
  damageFlashId: number;
  lastEvent: HudEvent | null;
}

export interface RunSummary {
  outcome: 'win' | 'death';
  level: number;
  ramCollected: number;
  ramTarget: number;
  dose: number;
  elapsedSeconds: number;
  counts: RadiationCounts;
  totalExposures: number;
  isNewBestLevel: boolean;
  zeroRamFailure: boolean;
}

export interface MobileInputState {
  moveX: number; // -1..1
  moveZ: number; // -1..1 (forward is -1)
  jump: boolean;
  turnDelta: number;
  recenterCamera: boolean;
}
