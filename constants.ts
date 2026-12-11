import type { DecayStage, RadiationCounts, RadiationKind, RadiationSpec } from './types';

export const CRITICALITY_TARGET = 100;

export function getRamTargetForLevel(level: number): number {
  const safeLevel = Math.max(1, Math.floor(level));
  return 6 + (safeLevel - 1) * 2;
}

export function getMaxActiveRamForLevel(level: number): number {
  const safeLevel = Math.max(1, Math.floor(level));
  return Math.min(6, 4 + Math.floor((safeLevel - 1) / 2));
}

export const ARENA_RADIUS = 25.5;
export const REACTOR_CORE_RADIUS = 4.55;
export const PLAYER_COLLISION_RADIUS = 0.55;
export const RAM_PICKUP_RADIUS = 1.75;
export const HAZARD_HIT_RADIUS = 1.12;

export const PLAYER_RUN_SPEED = 6.2;
export const PLAYER_JUMP_VELOCITY = 8.4;
export const GRAVITY = 22.0;

export function getPlayerSpeedForLevel(level: number): number {
  const safeLevel = Math.max(1, Math.floor(level));
  return PLAYER_RUN_SPEED * (1 + Math.min(0.45, (safeLevel - 1) * 0.055));
}

export const RADIATION_SPECS: Record<RadiationKind, RadiationSpec> = {
  alpha: {
    kind: 'alpha',
    family: 'Alpha',
    label: 'Alpha Particle',
    shortLabel: 'Alpha',
    symbol: 'α',
    points: 20,
    hexColor: '#FB7185',
    threeColor: 0xfb7185,
    description: 'Heavy helium nucleus (2p⁺ 2n⁰)',
  },
  fast_neutron: {
    kind: 'fast_neutron',
    family: 'Neutron',
    label: 'Fast Neutron',
    shortLabel: 'Fast n⁰',
    symbol: 'nᶠ',
    points: 10,
    hexColor: '#F59E0B',
    threeColor: 0xf59e0b,
    description: 'High-velocity unmoderated neutron',
  },
  thermal_neutron: {
    kind: 'thermal_neutron',
    family: 'Neutron',
    label: 'Thermal Neutron',
    shortLabel: 'Therm n⁰',
    symbol: 'nᵗʰ',
    points: 2,
    hexColor: '#22D3EE',
    threeColor: 0x22d3ee,
    description: 'Slowed moderator-equilibrium neutron',
  },
  beta: {
    kind: 'beta',
    family: 'Beta',
    label: 'Beta Particle',
    shortLabel: 'Beta',
    symbol: 'β⁻',
    points: 1,
    hexColor: '#3B82F6',
    threeColor: 0x3b82f6,
    description: 'High-speed energetic electron',
  },
  gamma: {
    kind: 'gamma',
    family: 'Gamma',
    label: 'Gamma Ray',
    shortLabel: 'Gamma',
    symbol: 'γ',
    points: 1,
    hexColor: '#C084FC',
    threeColor: 0xc084fc,
    description: 'High-frequency photon wave packet',
  },
};

export const RADIATION_ORDER: RadiationKind[] = [
  'alpha',
  'fast_neutron',
  'thermal_neutron',
  'beta',
  'gamma',
];

export const PARTICLE_POOL_QUOTA: Record<RadiationKind, number> = {
  alpha: 3,
  fast_neutron: 4,
  thermal_neutron: 5,
  beta: 8,
  gamma: 8,
};

export function createEmptyCounts(): RadiationCounts {
  return {
    alpha: 0,
    fast_neutron: 0,
    thermal_neutron: 0,
    beta: 0,
    gamma: 0,
  };
}

export function getDecayStage(dose: number): DecayStage {
  if (dose >= CRITICALITY_TARGET) return 'Fatal Criticality';
  if (dose >= 75) return 'Severe Decay';
  if (dose >= 45) return 'Degraded';
  if (dose >= 20) return 'Contaminated';
  return 'Nominal';
}

export const STORAGE_HIGHEST_LEVEL_KEY = 'radcon_3d_highest_level';
export const STORAGE_WINS_KEY = 'radcon_3d_ram_levels_cleared';