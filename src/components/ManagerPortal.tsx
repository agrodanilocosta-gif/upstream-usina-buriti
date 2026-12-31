"use client";

import { Download, FlaskConical, Play, Radio, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  buildFleetSummaries,
  computeWeightPeriods,
  downloadCsv,
  getQueueEtaText,
  getUnloadingEstimate,
} from "@/lib/analytics";
import {
  formatDateTime,
  formatDuration,
  formatStopwatch,
  formatTime,
  formatWeight,
  formatWeightAlways,
} from "@/lib/utils";
import type { AnalysisItem, DriverProfile, YardTrip } from "@/types/upstream";

interface ManagerPortalProps {
  now: number;
  managerName: string;
  trips: YardTrip[];
  drivers: DriverProfile[];
  queue: YardTrip[];
  activeUnloading: YardTrip | null;
  completedHistory: YardTrip[];
  analysisQueue: AnalysisItem[];
  activeAnalysis: AnalysisItem | null;
  onStartUnloading: (tripId?: string) => Promise<void>;
  onFinishUnloading: () => Promise<void>;
  onRemoveTrip: (tripId: string) => Promise<void>;
  onTriggerAlert: () => void;
  onPickAnalysis: (id: string) => Promise<void>;
  onFinishAnalysis: () => Promise<void>;
  onRemoveAnalysis: (id: string) => Promise<void>;
  onRemoveDriver: (id: string) => Promise<void>;
}

export function ManagerPortal(props: ManagerPortalProps) {
  const {
    now,
    managerName,
    trips,
    drivers,
    queue,
    activeUnloading,
    completedHistory,
    analysisQueue,
    activeAnalysis,
    onStartUnloading,
    onFinishUnloading,
    onRemoveTrip,
    onTriggerAlert,
    onPickAnalysis,
    onFinishAnalysis,
    onRemoveAnalysis,
    onRemoveDriver,
  } = props;

  const estimate = getUnloadingEstimate(completedHistory);
  const totalWeight = trips.reduce((acc, t) => acc + (Number(t.weightTons) || 0), 0);
  const periods = computeWeightPeriods(trips, now);

  // Produtividade por frente de colheita
  const frontMap = new Map<
    string,
    {
      name: string;
      trips: number;
      weight: number;
      frotas: Set<string>;
      completed: number;
      totalDurationMs: number;
    }
  >();

  trips.forEach((t) => {
    const name = (t.harvestFront || "Não informada").trim();
    const key = name.toLowerCase();
    if (!frontMap.has(key)) {
      frontMap.set(key, {
        name,
        trips: 0,
        weight: 0,
        frotas: new Set(),
        completed: 0,
        totalDurationMs: 0,
      });
    }
    const f = frontMap.get(key)!;
    f.trips += 1;
    f.weight += Number(t.weightTons) || 0;
    if (t.fleet) f.frotas.add(t.fleet);
    if (t.status === "completed") {
      f.completed += 1;
      f.totalDurationMs += t.durationMs ?? 0;
    }
  });
  const fronts = Array.from(frontMap.values()).sort(
    (a, b) => b.weight - a.weight || b.trips - a.trips
  );

  function handleExportAll() {
    const fleets = buildFleetSummaries(trips, drivers, now);
    if (fleets.length === 0) return;
    downloadCsv(
      `upstream-gerencia-${new Date().toISOString().slice(0, 10)}.csv`,
      [
        "Frota",
        "Motorista",
        "Status",
        "Viagens",
        "Peso Total (t)",
        "Peso 24h (t)",
        "Peso Semanal (t)",
        "Peso Mensal (t)",
      ],
      fleets.map((f) => [
        f.fleet,
        f.currentOperator?.name || "—",
        f.status,
        String(f.totalTrips),
        f.totalWeight.toFixed(2).replace(".", ","),
        f.periods.weight24h.toFixed(2).replace(".", ","),
        f.periods.weightWeek.toFixed(2).replace(".", ","),
        f.periods.weightMonth.toFixed(2).replace(".", ","),
      ])
    );
  }

  return (
    <div className="space-y-5">
      {/* Banner da Gerência */}
      <Card className="border-l-4 border-l-amber-600 p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-[#526b5e]">
              Gerência • Usina Buriti
            </span>
            <h2 className="text-xl font-bold">
              {managerName ? `Gestão — ${managerName}` : "Gestão"}
            </h2>
            <p className="text-xs text-[#526b5e]">
              Visão executiva em tempo real do pátio, fila da análise, frentes de colheita e motoristas.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" onClick={handleExportAll}>
              <Download className="h-3.5 w-3.5" /> Relatório Geral CSV
            </Button>
            <Button size="sm" variant="warning" onClick={onTriggerAlert}>
              🔔📳 Alertar Próximo
            </Button>
          </div>
        </div>
      </Card>

      {/* KPIs Executivos (6 cards incluindo Na Fila da Análise) */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
        <Card className="p-4">
          <span className="text-[11px] font-bold uppercase text-[#526b5e]">Na Fila do Pátio</span>
          <strong className="mt-1 block text-2xl font-bold">{queue.length}</strong>
        </Card>
        <Card className="border-l-4 border-l-amber-500 p-4">
          <span className="text-[11px] font-bold uppercase text-[#526b5e]">Na Fila da Análise</span>
          <strong className="mt-1 block text-2xl font-bold">{analysisQueue.length}</strong>
        </Card>
        <Card className="border-l-4 border-l-emerald-600 p-4">
          <span className="text-[11px] font-bold uppercase text-[#526b5e]">Em Descarga</span>
          <strong className="mt-1 block truncate text-xl font-bold">
            {activeUnloading ? activeUnloading.fleet : "Livre"}
          </strong>
        </Card>
        <Card className="p-4">
          <span className="text-[11px] font-bold uppercase text-[#526b5e]">Concluídas</span>
          <strong className="mt-1 block text-2xl font-bold">{completedHistory.length}</strong>
        </Card>
        <Card className="p-4">
          <span className="text-[11px] font-bold uppercase text-[#526b5e]">Tempo Médio</span>
          <strong className="mt-1 block font-mono text-2xl font-bold">
            {completedHistory.length > 0 ? formatDuration(estimate.avgMs) : "00:00"}
          </strong>
        </Card>
        <Card className="border-l-4 border-l-[#00873e] p-4">
          <span className="text-[11px] font-bold uppercase text-[#526b5e]">Peso Total Usina</span>
          <strong className="mt-1 block font-mono text-xl font-bold">
            {formatWeightAlways(totalWeight)}
          </strong>
        </Card>
      </div>

      {/* Volume por Período + Status Ao Vivo */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <div>
              <CardDescription>Volume Recebido</CardDescription>
              <CardTitle>Peso Recebido na Usina</CardTitle>
            </div>
          </CardHeader>
          <CardContent className="grid grid-cols-3 gap-3">
            <div className="rounded-lg border border-[#d8e7de] bg-[#f7fbf8] p-3">
              <span className="text-[11px] font-bold uppercase text-[#526b5e]">24h</span>
              <strong className="mt-1 block font-mono text-lg font-bold">
                {formatWeightAlways(periods.weight24h)}
              </strong>
              <span className="text-xs text-[#526b5e]">{periods.trips24h} viagens</span>
            </div>
            <div className="rounded-lg border border-[#d8e7de] bg-[#f7fbf8] p-3">
              <span className="text-[11px] font-bold uppercase text-[#526b5e]">Semanal</span>
              <strong className="mt-1 block font-mono text-lg font-bold">
                {formatWeightAlways(periods.weightWeek)}
              </strong>
              <span className="text-xs text-[#526b5e]">{periods.tripsWeek} viagens</span>
            </div>
            <div className="rounded-lg border border-[#d8e7de] bg-[#f7fbf8] p-3">
              <span className="text-[11px] font-bold uppercase text-[#526b5e]">Mensal</span>
              <strong className="mt-1 block font-mono text-lg font-bold">
                {formatWeightAlways(periods.weightMonth)}
              </strong>
              <span className="text-xs text-[#526b5e]">{periods.tripsMonth} viagens</span>
            </div>
          </CardContent>
        </Card>

        <Card className={activeUnloading ? "border-emerald-300 ring-2 ring-emerald-500/15" : ""}>
          <CardHeader>
            <div>
              <CardDescription>Baia de Descarga</CardDescription>
              <CardTitle className="flex items-center gap-2">
                <Radio className="h-5 w-5 text-[#00873e]" /> Status Ao Vivo
              </CardTitle>
            </div>
            <Badge variant={activeUnloading ? "running" : "idle"}>
              {activeUnloading ? "AO VIVO" : "Livre"}
            </Badge>
          </CardHeader>
          <CardContent>
            {activeUnloading ? (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-300 bg-[#e6f5ec] p-4">
                <div>
                  <strong className="block text-base text-emerald-950">
                    {activeUnloading.fleet} • {activeUnloading.harvestFront}
                  </strong>
                  <p className="text-xs text-emerald-900">
                    {activeUnloading.driverName} • {formatWeight(activeUnloading.weightTons)}
                  </p>
                  <Button
                    size="sm"
                    variant="success"
                    className="mt-2.5"
                    onClick={onFinishUnloading}
                  >
                    Finalizar Descarga
                  </Button>
                </div>
                <div className="rounded-lg bg-[#072f1c] px-4 py-2.5 text-center text-white">
                  <span className="block text-[10px] uppercase text-emerald-200">Cronômetro</span>
                  <strong className="font-mono text-2xl text-[#4ade80]">
                    {formatStopwatch(
                      activeUnloading.unloadingStartedAt
                        ? now - new Date(activeUnloading.unloadingStartedAt).getTime()
                        : 0
                    )}
                  </strong>
                </div>
              </div>
            ) : (
              <div className="flex items-center justify-between rounded-lg border border-dashed border-slate-300 bg-[#f7fbf8] p-4">
                <span className="text-sm text-[#526b5e]">Baia livre no momento.</span>
                <Button size="sm" disabled={queue.length === 0} onClick={() => onStartUnloading()}>
                  <Play className="h-3.5 w-3.5" /> Iniciar Próximo
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Desempenho por Frente de Colheita */}
      <Card>
        <CardHeader>
          <div>
            <CardDescription>Produtividade Agrícola</CardDescription>
            <CardTitle>Desempenho por Frente de Colheita ({fronts.length})</CardTitle>
          </div>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-[#d8e7de] text-xs uppercase text-[#526b5e]">
                <th className="py-2 pr-3">Frente</th>
                <th className="py-2 pr-3">Viagens</th>
                <th className="py-2 pr-3">Peso Total</th>
                <th className="py-2 pr-3">Peso Médio</th>
                <th className="py-2 pr-3">Frotas</th>
                <th className="py-2">Média Descarga</th>
              </tr>
            </thead>
            <tbody>
              {fronts.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-6 text-center text-[#526b5e]">
                    Nenhuma frente com movimentação registrada ainda.
                  </td>
                </tr>
              ) : (
                fronts.map((f) => (
                  <tr key={f.name} className="border-b border-slate-100">
                    <td className="py-2 pr-3 font-bold">{f.name}</td>
                    <td className="py-2 pr-3">{f.trips}</td>
                    <td className="py-2 pr-3 font-mono font-bold">
                      {formatWeightAlways(f.weight)}
                    </td>
                    <td className="py-2 pr-3 font-mono">
                      {formatWeightAlways(f.trips > 0 ? f.weight / f.trips : 0)}
                    </td>
                    <td className="py-2 pr-3 text-xs">{Array.from(f.frotas).join(", ")}</td>
                    <td className="py-2 font-mono">
                      {f.completed > 0 ? formatDuration(f.totalDurationMs / f.completed) : "—"}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </CardContent>
      </Card>

      {/* Fila da Análise */}
      <Card className="border-t-4 border-t-[#00873e]">
        <CardHeader>
          <div>
            <CardDescription>Laboratório / Sonda</CardDescription>
            <CardTitle className="flex items-center gap-2">
              <FlaskConical className="h-5 w-5 text-[#00873e]" /> Fila da Análise (
              {analysisQueue.length})
            </CardTitle>
          </div>
          <Badge variant={activeAnalysis ? "running" : "idle"}>
            {activeAnalysis
              ? `Pegou Análise • ${activeAnalysis.analysesCount} ${
                  activeAnalysis.analysesCount === 1 ? "análise" : "análises"
                }`
              : "Sem frota em análise"}
          </Badge>
        </CardHeader>
        <CardContent className="space-y-3 overflow-x-auto">
          {activeAnalysis && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-emerald-300 bg-[#e6f5ec] p-3">
              <div>
                <strong>{activeAnalysis.fleet}</strong> —{" "}
                <span className="font-semibold text-[#006b31]">
                  {activeAnalysis.analysesCount}{" "}
                  {activeAnalysis.analysesCount === 1 ? "análise" : "análises"}
                </span>
              </div>
              <Button size="sm" variant="success" onClick={onFinishAnalysis}>
                Concluir Análise
              </Button>
            </div>
          )}

          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-[#d8e7de] text-xs uppercase text-[#526b5e]">
                <th className="py-2 pr-3">Posição</th>
                <th className="py-2 pr-3">Frota na Fila</th>
                <th className="py-2 pr-3">Qtd. Análises (1–5)</th>
                <th className="py-2 pr-3">Entrada</th>
                <th className="py-2 text-right">Controle</th>
              </tr>
            </thead>
            <tbody>
              {analysisQueue.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-6 text-center text-[#526b5e]">
                    Nenhuma frota aguardando na fila da análise.
                  </td>
                </tr>
              ) : (
                analysisQueue.map((a, idx) => (
                  <tr key={a.id} className="border-b border-slate-100">
                    <td className="py-2 pr-3">
                      <Badge variant={idx === 0 ? "next" : "idle"}>#{idx + 1}</Badge>
                    </td>
                    <td className="py-2 pr-3 font-bold">{a.fleet}</td>
                    <td className="py-2 pr-3">
                      <span className="rounded-full bg-[#00873e] px-2.5 py-0.5 text-xs font-bold text-white">
                        {a.analysesCount} {a.analysesCount === 1 ? "análise" : "análises"}
                      </span>
                    </td>
                    <td className="py-2 pr-3 font-mono">{formatTime(a.addedAt)}</td>
                    <td className="py-2 text-right">
                      <div className="inline-flex gap-1.5">
                        <Button
                          size="sm"
                          disabled={Boolean(activeAnalysis)}
                          onClick={() => onPickAnalysis(a.id)}
                        >
                          Pegou Análise
                        </Button>
                        <Button
                          size="sm"
                          variant="destructive"
                          onClick={() => onRemoveAnalysis(a.id)}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </CardContent>
      </Card>

      {/* Fila do Pátio (Supervisão) + Motoristas */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        <Card>
          <CardHeader>
            <div>
              <CardDescription>Supervisão do Pátio</CardDescription>
              <CardTitle>Fila Atual ({queue.length})</CardTitle>
            </div>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-[#d8e7de] text-xs uppercase text-[#526b5e]">
                  <th className="py-2 pr-2">#</th>
                  <th className="py-2 pr-2">Frota</th>
                  <th className="py-2 pr-2">Prev.</th>
                  <th className="py-2 text-right">Ações</th>
                </tr>
              </thead>
              <tbody>
                {queue.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-6 text-center text-[#526b5e]">
                      Fila vazia.
                    </td>
                  </tr>
                ) : (
                  queue.map((t, idx) => (
                    <tr key={t.id} className="border-b border-slate-100">
                      <td className="py-2 pr-2">#{idx + 1}</td>
                      <td className="py-2 pr-2">
                        <strong>{t.fleet}</strong>
                        <span className="block text-xs text-[#526b5e]">{t.driverName}</span>
                      </td>
                      <td className="py-2 pr-2 font-mono text-xs">
                        {getQueueEtaText(idx, now, activeUnloading, estimate.avgMs)}
                      </td>
                      <td className="py-2 text-right">
                        <div className="inline-flex gap-1">
                          <Button
                            size="sm"
                            disabled={Boolean(activeUnloading)}
                            onClick={() => onStartUnloading(t.id)}
                          >
                            Descarregar
                          </Button>
                          <Button
                            size="sm"
                            variant="destructive"
                            onClick={() => onRemoveTrip(t.id)}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div>
              <CardDescription>Equipe em Operação</CardDescription>
              <CardTitle>Motoristas Cadastrados ({drivers.length})</CardTitle>
            </div>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-[#d8e7de] text-xs uppercase text-[#526b5e]">
                  <th className="py-2 pr-2">Motorista</th>
                  <th className="py-2 pr-2">Frota</th>
                  <th className="py-2 pr-2">Turno</th>
                  <th className="py-2 text-right">Ação</th>
                </tr>
              </thead>
              <tbody>
                {drivers.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-6 text-center text-[#526b5e]">
                      Nenhum motorista cadastrado ainda.
                    </td>
                  </tr>
                ) : (
                  drivers.map((d) => (
                    <tr key={d.id} className="border-b border-slate-100">
                      <td className="py-2 pr-2">
                        <strong>{d.name}</strong>
                        <span className="block text-xs text-[#526b5e]">
                          @{d.username} • {formatDateTime(d.assignedAt)}
                        </span>
                      </td>
                      <td className="py-2 pr-2 font-semibold">{d.fleet}</td>
                      <td className="py-2 pr-2 font-mono text-xs">
                        {d.shiftStart}–{d.shiftEnd}
                      </td>
                      <td className="py-2 text-right">
                        <Button
                          size="sm"
                          variant="destructive"
                          onClick={() => onRemoveDriver(d.id)}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
