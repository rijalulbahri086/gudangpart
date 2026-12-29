export type UserRole = 'ADMIN' | 'TEKNISI';
export type PartCondition = 'BARU' | 'BEKAS';
export type PartGrade = 'ORIGINAL' | 'PABRIKASI';
export type StockMovementType = 'MASUK' | 'KELUAR';
export type RequestStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

export interface SparePart {
  id: string;
  sku: string | null;
  part_number: string | null;
  name: string;
  aliases: string[] | null;
  category: string | null;
  area_location: string | null;
  rack_location: string | null;
  machine_target: string;
  condition: PartCondition;
  grade: PartGrade;
  stock: number;
  min_stock: number;
  unit: string;
  image_url: string | null;
}

export interface SparePartSummary {
  id: string;
  name: string;
  unit: string;
  part_number: string | null;
  sku: string | null;
  aliases: string[] | null;
  stock: number;
  machine_target: string | null;
  image_url: string | null;
}

export interface UserSession {
  id: string;
  email?: string;
  name?: string;
  role?: string;
}

export interface UserProfile {
  id: string;
  full_name: string;
  username: string;
  role: string;
}
