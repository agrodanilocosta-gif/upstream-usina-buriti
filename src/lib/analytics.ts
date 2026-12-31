import type {
  DriverProfile,
  FleetDashboardSummary,
  WeightPeriodStats,
  YardTrip,
} from "@/types/upstream";
import { formatDuration } from "@/lib/utils";

export const DEFAULT_ESTIMATED_UNLOADING_MS = 10 * 60 * 1000;
export const ROLLING_WINDOW_SIZE = 10;

export function getUnloadingEstimate(completedTrips: YardTrip[]) {
  const samples = completedTrips.slice(0, ROLLING_WINDOW_SIZE);
  if (samples.length === 0) {
    return {
      avgMs: DEFAULT_ESTIMATED_UNLOADING_MS,
      sampleCount: 0,
      isDefault: true,
    };
  }
  const total = samples.reduce((acc, item) => acc + (item.durationMs ?? 0), 0);
  return {
    avgMs: Math.max(1000, Math.round(total / samples.length)),
    sampleCount: samples.length,
    isDefault: false,
  };
}

export function getQueueEtaText(
  queueIndex: number,
  now: number,
  activeUnloading: YardTrip | null,
  estimateMs: number
): string {
  if (!activeUnloading && queueIndex === 0) return "Imediata";
  const elapsed = activeUnloading?.unloadingStartedAt
    ? Math.max(0, now - new Date(activeUnloading.unloadingStartedAt).getTime())
    : 0;
  const remainingCurrent = activeUnloading ? estimateMs - elapsed : 0;

  if (queueIndex === 0 && activeUnloading && remainingCurrent <= 0) {
    return "Iminente";
  }

  const totalWaitMs = Math.max(0, remainingCurrent) + queueIndex * estimateMs;
  const etaTime = new Date(now + totalWaitMs).toLocaleTimeString("pt-BR", {
    hour: "2-digit",
    minute: "2-digit",
  });
  return `~${formatDuration(totalWaitMs)} (${etaTime})`;
}

export function computeWeightPeriods(trips: YardTrip[], now = Date.now()): WeightPeriodStats {
  const MS_24H = 24 * 60 * 60 * 1000;
  const MS_WEEK = 7 * MS_24H;
  const MS_MONTH = 30 * MS_24H;

  const stats: WeightPeriodStats = {
    weight24h: 0,
    trips24h: 0,
    weightWeek: 0,
    tripsWeek: 0,
    weightMonth: 0,
    tripsMonth: 0,
  };

  trips.forEach((t) => {
    const ts = new Date(t.unloadingFinishedAt || t.unloadingStartedAt || t.arrivedAt).getTime();
    const age = now - ts;
    const peso = Number(t.weightTons) || 0;
    if (age <= MS_24H) {
      stats.weight24h += peso;
      stats.trips24h += 1;
    }
    if (age <= MS_WEEK) {
      stats.weightWeek += peso;
      stats.tripsWeek += 1;
    }
    if (age <= MS_MONTH) {
      stats.weightMonth += peso;
      stats.tripsMonth += 1;
    }
  });

  return stats;
}

export function buildFleetSummaries(
  trips: YardTrip[],
  drivers: DriverProfile[],
  now = Date.now()
): FleetDashboardSummary[] {
  const map = new Map<
    string,
    {
      key: string;
      fleet: string;
      totalTrips: number;
      completedTrips: number;
      totalWeight: number;
      totalDurationMs: number;
      status: string;
      statusVariant: "running" | "next" | "idle";
      activeStartedAt: string | null;
      lastActivityAt: number;
      currentOperator: { name: string; username: string; assignedAt: string } | null;
      frentes: Map<string, number>;
      colaboradores: Set<string>;
      trips: YardTrip[];
    }
  >();

  const getOrCreate = (fleetName: string) => {
    const trimmed = fleetName.trim();
    const key = trimmed.toLowerCase();
    if (!map.has(key)) {
      map.set(key, {
        key,
        fleet: trimmed,
        totalTrips: 0,
        completedTrips: 0,
        totalWeight: 0,
        totalDurationMs: 0,
        status: "Fora do Pátio",
        statusVariant: "idle",
        activeStartedAt: null,
        lastActivityAt: 0,
        currentOperator: null,
        frentes: new Map(),
        colaboradores: new Set(),
        trips: [],
      });
    }
    return map.get(key)!;
  };

  drivers.forEach((d) => {
    if (!d.fleet) return;
    const entry = getOrCreate(d.fleet);
    entry.colaboradores.add(d.name);
    const assignedMs = new Date(d.assignedAt).getTime();
    if (
      !entry.currentOperator ||
      assignedMs >= new Date(entry.currentOperator.assignedAt).getTime()
    ) {
      entry.currentOperator = {
        name: d.name,
        username: d.username,
        assignedAt: d.assignedAt,
      };
    }
    if (assignedMs > entry.lastActivityAt) entry.lastActivityAt = assignedMs;
  });

  const queuedTrips = trips.filter((t) => t.status === "queued");

  trips.forEach((t) => {
    const entry = getOrCreate(t.fleet);
    entry.totalTrips += 1;
    entry.totalWeight += Number(t.weightTons) || 0;
    const front = t.harvestFront || "Não informada";
    entry.frentes.set(front, (entry.frentes.get(front) ?? 0) + 1);
    if (t.driverName) entry.colaboradores.add(t.driverName);

    const actTs = new Date(t.unloadingFinishedAt || t.unloadingStartedAt || t.arrivedAt).getTime();
    if (actTs > entry.lastActivityAt) entry.lastActivityAt = actTs;

    if (t.status === "completed") {
      entry.completedTrips += 1;
      entry.totalDurationMs += t.durationMs ?? 0;
    } else if (t.status === "unloading") {
      entry.status = "Em Descarga";
      entry.statusVariant = "running";
      entry.activeStartedAt = t.unloadingStartedAt;
    } else if (t.status === "queued" && entry.status !== "Em Descarga") {
      const pos = queuedTrips.findIndex((q) => q.id === t.id) + 1;
      entry.status = `Na Fila (#${pos})`;
      entry.statusVariant = "next";
    }

    entry.trips.push(t);
  });

  return Array.from(map.values())
    .map((e) => ({
      key: e.key,
      fleet: e.fleet,
      totalTrips: e.totalTrips,
      completedTrips: e.completedTrips,
      totalWeight: e.totalWeight,
      avgDurationMs: e.completedTrips > 0 ? e.totalDurationMs / e.completedTrips : 0,
      status: e.status,
      statusVariant: e.statusVariant,
      activeStartedAt: e.activeStartedAt,
      lastActivityAt: e.lastActivityAt,
      currentOperator: e.currentOperator,
      frentesList: Array.from(e.frentes.entries()).sort((a, b) => b[1] - a[1]),
      colaboradoresList: Array.from(e.colaboradores),
      periods: computeWeightPeriods(e.trips, now),
      trips: [...e.trips].sort(
        (a, b) => new Date(b.arrivedAt).getTime() - new Date(a.arrivedAt).getTime()
      ),
    }))
    .sort((a, b) => b.totalTrips - a.totalTrips || b.lastActivityAt - a.lastActivityAt);
}

export function downloadCsv(filename: string, headers: string[], rows: string[][]): void {
  const csvLines = [headers, ...rows]
    .map((cols) => cols.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(";"))
    .join("\n");
  const blob = new Blob(["\uFEFF" + csvLines], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
