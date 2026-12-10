/**
 * Patent System
 * 
 * Patents generate passive income from research breakthroughs
 */
export interface Patent {
  id: string;
  technologyId: string;
  name: string;
  filedWeek: number;
  weeklyIncome: number;
  duration: number; // weeks remaining
  totalDuration: number; // total weeks when filed
}

export function createPatent(
  technologyId: string,
  technologyName: string,
  week: number,
  labType: 'basic' | 'advanced' | 'cutting_edge'
): Patent {
  // Base patent values
  const baseValues: Record<string, { income: number; duration: number }> = {
    automation_lvl1: { income: 500, duration: 20 },
    automation_lvl2: { income: 1500, duration: 30 },
    quality_systems: { income: 800, duration: 25 },
    supply_chain: { income: 2000, duration: 35 },
    ml_models: { income: 1000, duration: 25 },
    neural_networks: { income: 3000, duration: 40 },
    quantum_computing: { income: 5000, duration: 50 },
    molecular_gastronomy: { income: 1200, duration: 30 },
    sustainable_sourcing: { income: 600, duration: 20 },
    delivery_optimization: { income: 400, duration: 20 },
  };

  const base = baseValues[technologyId] || { income: 500, duration: 20 };
  
  // Lab type multipliers
  const multipliers = {
    basic: 1.0,
    advanced: 1.5,
    cutting_edge: 2.0,
  };

  const weeklyIncome = Math.floor(base.income * multipliers[labType]);
  const duration = base.duration;

  return {
    // Deterministic, like RDActions' research id (`research_<tech>_<weeksLived>`).
    // It used a `Date.now()` suffix; no roll reads the id, and it is still
    // unique within a company: filing refuses while a patent for the same
    // technology is active, and one can only expire on a later week's tick, so
    // a refiled patent always carries a later `week`.
    id: `patent_${technologyId}_${week}`,
    technologyId,
    name: `${technologyName} Patent`,
    filedWeek: week,
    weeklyIncome,
    duration,
    totalDuration: duration,
  };
}

export function calculatePatentIncome(patents: Patent[] | undefined | null): number {
  // BUGFIX: callers sometimes pass `company.patents` which is undefined on
  // fresh companies before any R&D - `.reduce` of undefined crashes.
  if (!Array.isArray(patents)) return 0;
  return patents.reduce((sum, patent) => {
    if (!patent || typeof patent.duration !== 'number') return sum;
    if (patent.duration > 0) {
      const inc = typeof patent.weeklyIncome === 'number' && Number.isFinite(patent.weeklyIncome)
        ? patent.weeklyIncome
        : 0;
      return sum + inc;
    }
    return sum;
  }, 0);
}

export function updatePatents(patents: Patent[] | undefined | null): Patent[] {
  if (!Array.isArray(patents)) return [];
  return patents
    .filter(p => p && typeof p.duration === 'number')
    .map(patent => ({
      ...patent,
      duration: Math.max(0, patent.duration - 1),
    }))
    .filter(patent => patent.duration > 0); // Remove expired patents
}

