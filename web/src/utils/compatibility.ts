import type { BloodComponent, BloodGroup } from '../api/types';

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

/** Mirrors api/src/services/compatibility.ts: compatible donor groups for a recipient blood group & component. */
export function getCompatibleDonorGroups(
  recipientGroup: BloodGroup,
  component: BloodComponent = 'WB',
): BloodGroup[] {
  if (component === 'FFP') {
    return PLASMA_COMPATIBLE[recipientGroup];
  }
  if (component === 'WB') {
    return recipientGroup.endsWith('+')
      ? [recipientGroup, `${recipientGroup.slice(0, -1)}-` as BloodGroup]
      : [recipientGroup];
  }
  return RED_CELL_COMPATIBLE[recipientGroup];
}

export function isDonorCompatibleWithRequest(
  donorGroup: BloodGroup | null | undefined,
  recipientGroup: BloodGroup,
  component: BloodComponent = 'WB',
): boolean {
  if (!donorGroup) return false;
  return getCompatibleDonorGroups(recipientGroup, component).includes(donorGroup);
}
