export const MASTER_MACHINE_LIST = [
  'Dumper',
  'Blowing',
  'Filling',
  'Camera Inspection',
  'Conveyor Buffer',
  'Air Knife',
  'Label',
  'Dasessing',
  'Shrink Tunnel',
  'Camera Label Capseal',
  'Autopacker',
  'Ringpack',
  'Packing Tape',
  'Palletizer',
  'Umum / All Machine',
] as const;

export const DASHBOARD_MACHINE_FILTER_LIST = ['ALL', ...MASTER_MACHINE_LIST] as const;

export const DETAILED_MACHINE_OPTIONS = [
  'Dumper',
  'Blowing',
  'Filling',
  'Camera Inspection',
  'Conveyor Buffer',
  'Air Knife A',
  'Air Knife B',
  'Label A',
  'Label B',
  'Dasessing A',
  'Dasessing B',
  'Shrink Tunnel A Zona 1',
  'Shrink Tunnel A Zona 2',
  'Shrink Tunnel B Zona 1',
  'Shrink Tunnel B Zona 2',
  'Camera Label Capseal A',
  'Camera Label Capseal B',
  'Autopacker A',
  'Autopacker B',
  'Ringpack A',
  'Ringpack B',
  'Packing Tape',
  'Palletizer',
] as const;

const MACHINE_MANUAL_LINKS: Record<string, string> = {
  blowing: 'https://drive.google.com/drive/folders/1kTUhZO4Co_AHKue_FikTQAWGtOblTrs9?usp=drive_link',
  filling: 'https://drive.google.com/drive/folders/1kV2oav8xsmRZUoSGLUIZaFtJUeRgmHwG?usp=drive_link',
  label: 'https://drive.google.com/drive/folders/1_bvR8G0YZa5dXp4lPG9Qtk-PH2VPCbLB?usp=drive_link',
  dasessing: 'https://drive.google.com/drive/folders/1du5tRFlCJb1fPBTF9uIWcORFLz7qJ8Ie?usp=drive_link',
};

export function getMachineManualLink(machine: string): string | null {
  return MACHINE_MANUAL_LINKS[machine.trim().toLowerCase()] ?? null;
}
