export const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'] as const;
export type BloodGroup = (typeof BLOOD_GROUPS)[number];

export const COMPONENTS = ['WB', 'PRBC', 'FFP', 'PLATELETS'] as const;
export type BloodComponent = (typeof COMPONENTS)[number];

const RED_CELL_COMPATIBLE: Record<BloodGroup, BloodGroup[]> = {
  'O-': ['O-'],
  'O+': ['O+', 'O-'],
  'A-': ['A-', 'O-'],
  'A+': ['A+', 'A-', 'O+', 'O-'],
  'B-': ['B-', 'O-'],
  'B+': ['B+', 'B-', 'O+', 'O-'],
  'AB-': ['AB-', 'A-', 'B-', 'O-'],
  'AB+': ['AB+', 'AB-', 'A+', 'A-', 'B+', 'B-', 'O+', 'O-'],
};

const PLASMA_COMPATIBLE: Record<BloodGroup, BloodGroup[]> = {
  'O-': ['O-', 'O+', 'A-', 'A+', 'B-', 'B+', 'AB-', 'AB+'],
  'O+': ['O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-'],
  'A-': ['A-', 'A+', 'AB-', 'AB+'],
  'A+': ['A+', 'A-', 'AB+', 'AB-'],
  'B-': ['B-', 'B+', 'AB-', 'AB+'],
  'B+': ['B+', 'B-', 'AB+', 'AB-'],
  'AB-': ['AB-', 'AB+'],
  'AB+': ['AB+', 'AB-'],
};

/** Returns compatible donor/stock blood groups ordered with exact match first. */
export function getCompatibleGroups(
  recipientGroup: BloodGroup,
  component: BloodComponent = 'WB',
  includeCompatible = true,
): BloodGroup[] {
  if (!includeCompatible) return [recipientGroup];
  if (component === 'FFP') {
    return PLASMA_COMPATIBLE[recipientGroup];
  }
  if (component === 'WB') {
    // Whole blood prefers identical ABO; Rh- compatible when recipient is Rh+
    return recipientGroup.endsWith('+')
      ? [recipientGroup, `${recipientGroup.slice(0, -1)}-` as BloodGroup]
      : [recipientGroup];
  }
  return RED_CELL_COMPATIBLE[recipientGroup];
}
