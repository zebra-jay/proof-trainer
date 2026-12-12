export interface Technique {
  id: string;
  label: string;
}

/** Controlled vocabulary for abstract algebra. */
export const TECHNIQUES: Technique[] = [
  { id: 'subgroup_test', label: 'Subgroup tests' },
  { id: 'well_defined', label: 'Well-definedness of maps' },
  { id: 'hom_iso_construction', label: 'Constructing homomorphisms / isomorphisms' },
  { id: 'orbit_stabilizer', label: 'Orbit-stabilizer and counting' },
  { id: 'sylow', label: 'Sylow arguments' },
  { id: 'quotient', label: 'Quotients and isomorphism theorems' },
  { id: 'normality', label: 'Normal subgroup arguments' },
  { id: 'order_induction', label: 'Induction on order' },
  { id: 'cyclic_order', label: 'Element order and cyclic groups' },
  { id: 'ring_ideal', label: 'Rings and ideals' },
  { id: 'contradiction_counterex', label: 'Contradiction and counterexamples' },
  { id: 'permutations', label: 'Permutation groups' },
];

export function techniqueLabel(id: string): string {
  return TECHNIQUES.find((t) => t.id === id)?.label ?? id;
}
