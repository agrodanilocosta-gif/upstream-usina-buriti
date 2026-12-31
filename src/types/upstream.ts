export type UserRole = "driver" | "owner" | "manager";

export interface DriverProfile {
  id: string;
  name: string;
  username: string;
  email: string;
  password?: string; // usado apenas no modo local sem Supabase configurado
  fleet: string;
  shiftStart: string;
  shiftEnd: string;
  assignedAt: string;
  sessionStartedAt?: string;
}

export interface YardTrip {
  id: string;
  driverId: string | null;
  driverName: string;
  fleet: string;
  harvestFront: string;
  weightTons: number;
  notes: string;
  status: "queued" | "unloading" | "completed";
  arrivedAt: string;
  unloadingStartedAt: string | null;
  unloadingFinishedAt: string | null;
  durationMs: number | null;
}

export interface AnalysisItem {
  id: string;
  fleet: string;
  analysesCount: number; // 1..5
  status: "queued" | "active" | "completed";
  addedAt: string;
  pickedAt: string | null;
}

export interface WeightPeriodStats {
  weight24h: number;
  trips24h: number;
  weightWeek: number;
  tripsWeek: number;
  weightMonth: number;
  tripsMonth: number;
}

export interface FleetDashboardSummary {
  key: string;
  fleet: string;
  totalTrips: number;
  completedTrips: number;
  totalWeight: number;
  avgDurationMs: number;
  status: string;
  statusVariant: "running" | "next" | "idle";
  activeStartedAt: string | null;
  lastActivityAt: number;
  currentOperator: { name: string; username: string; assignedAt: string } | null;
  frentesList: [string, number][];
  colaboradoresList: string[];
  periods: WeightPeriodStats;
  trips: YardTrip[];
}
