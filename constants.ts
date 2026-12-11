import type { RadiationCounts, RadiationKind, RadiationSpec } from './types';

export const CRITICALITY_TARGET = 100;

export const ARENA_RADIUS = 25.5;
export const REACTOR_CORE_RADIUS = 4.55;
export const PLAYER_COLLISION_RADIUS = 0.55;
export const PICKUP_RADIUS = 1.65;

export const PLAYER_RUN_SPEED = 9.2;
export const PLAYER_JUMP_VELOCITY = 8.4;
export const GRAVITY = 22.0;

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
  alpha: 2,
  fast_neutron: 3,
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

export const STORAGE_BEST_TIME_KEY = 'radcon_3d_best_time_sec';
export const STORAGE_RUNS_COMPLETED_KEY = 'radcon_3d_criticalities';