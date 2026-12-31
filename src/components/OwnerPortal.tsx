"use client";

import { useState } from "react";
import { Download, Radio, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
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
import type { DriverProfile, FleetDashboardSummary, YardTrip } from "@/types/upstream";

interface OwnerPortalProps {
  now: number;
  ownerEmail: string;
  ownerFleetFilter: string;
  onChangeFleetFilter: (fleet: string) => void;
  trips: YardTrip[];
  drivers: DriverProfile[];
  queue: YardTrip[];
  activeUnloading: YardTrip | null;
  completedHistory: YardTrip[];
}

export function OwnerPortal({
  now,
  ownerEmail,
  ownerFleetFilter,
  onChangeFleetFilter,
  trips,
  drivers,
  queue,
  activeUnloading,
  completedHistory,
}: OwnerPortalProps) {
  const [search, setSearch] = useState("");
  const [selectedFleetKey, setSelectedFleetKey] = useState<string | null>(null);

  const allFleets = buildFleetSummaries(trips, drivers, now);
  const scopeKey = ownerFleetFilter.trim().toLowerCase();
  const scopedFleets = scopeKey ? allFleets.filter((f) => f.key === scopeKey) : allFleets;

  const filteredFleets = scopedFleets.filter((f) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      f.fleet.toLowerCase().includes(q) ||
      f.frentesList.some(([fr]) => fr.toLowerCase().includes(q)) ||
      f.colaboradoresList.some((c) => c.toLowerCase().includes(q))
    );
  });

  const totalTrips = scopedFleets.reduce((acc, f) => acc + f.totalTrips, 0);
  const totalWeight = scopedFleets.reduce((acc, f) => acc + f.totalWeight, 0);
  const totalCompleted = scopedFleets.reduce((acc, f) => acc + f.completedTrips, 0);
  const totalDuration = scopedFleets.reduce(
    (acc, f) => acc + f.avgDurationMs * f.completedTrips,
    0
  );

  const scopedTrips = scopedFleets.flatMap((f) => f.trips);
  const periods = computeWeightPeriods(scopedTrips, now);

  const filteredHistory = scopeKey
    ? completedHistory.filter((t) => t.fleet.trim().toLowerCase() === scopeKey)
    : completedHistory;

  const liveMatches =
    activeUnloading && (!scopeKey || activeUnloading.fleet.trim().toLowerCase() === scopeKey);
  const queuedIndex = scopeKey
    ? queue.findIndex((t) => t.fleet.trim().toLowerCase() === scopeKey)
    : -1;
  const estimate = getUnloadingEstimate(completedHistory);

  const selectedFleet: FleetDashboardSummary | null =
    allFleets.find((f) => f.key === selectedFleetKey) ?? null;

  function handleExportFleetsCsv() {
    if (scopedFleets.length === 0) return;
    downloadCsv(
      `upstream-frotas-${new Date().toISOString().slice(0, 10)}.csv`,
      [
        "Frota",
        "Motorista Operando",
        "Status",
        "Total Viagens",
        "Peso Total (t)",
        "Peso 24h (t)",
        "Peso Semanal (t)",
        "Peso Mensal (t)",
        "Tempo Medio Descarga",
        "Viagens por Frente",
      ],
      scopedFleets.map((f) => [
        f.fleet,
        f.currentOperator ? `${f.currentOperator.name} (${f.currentOperator.username})` : "—",
        f.status,
        String(f.totalTrips),
        f.totalWeight.toFixed(2).replace(".", ","),
        f.periods.weight24h.toFixed(2).replace(".", ","),
        f.periods.weightWeek.toFixed(2).replace(".", ","),
        f.periods.weightMonth.toFixed(2).replace(".", ","),
        f.completedTrips > 0 ? formatDuration(f.avgDurationMs) : "00:00",
        f.frentesList.map(([fr, c]) => `${fr}: ${c}`).join(" | "),
      ])
    );
  }

  function handleExportHistoryCsv() {
    if (filteredHistory.length === 0) return;
    downloadCsv(
      `upstream-historico-${new Date().toISOString().slice(0, 10)}.csv`,
      ["Colaborador", "Frota", "Frente", "Peso (t)", "Chegada", "Inicio", "Fim", "Duracao"],
      filteredHistory.map((t) => [
        t.driverName,
        t.fleet,
        t.harvestFront,
        t.weightTons.toFixed(2).replace(".", ","),
        formatDateTime(t.arrivedAt),
        formatDateTime(t.unloadingStartedAt),
        formatDateTime(t.unloadingFinishedAt),
        t.durationMs != null ? formatDuration(t.durationMs) : "—",
      ])
    );
  }

  return (
    <div className="space-y-5">
      {/* Cabeçalho do Proprietário */}
      <Card className="border-l-4 border-l-[#00873e] p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-[#526b5e]">
              Portal do Proprietário
            </span>
            <h2 className="text-xl font-bold">
              {ownerFleetFilter
                ? `Dashboard da Frota: ${ownerFleetFilter}`
                : "Todas as Frotas Registradas"}
            </h2>
            <p className="text-xs text-[#526b5e]">
              {ownerEmail ? `E-mail confirmado: ${ownerEmail} • ` : ""}
              Atualização automática em tempo real.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <label className="text-xs font-semibold text-slate-700">Frota:</label>
            <select
              value={ownerFleetFilter}
              onChange={(e) => onChangeFleetFilter(e.target.value)}
              className="h-10 min-w-[210px] rounded-lg border border-slate-300 bg-white px-3 text-sm"
            >
              <option value="">Todas as frotas ({allFleets.length})</option>
              {allFleets.map((f) => (
                <option key={f.key} value={f.fleet}>
                  {f.fleet}
                </option>
              ))}
            </select>
          </div>
        </div>
      </Card>

      {/* Monitoramento Ao Vivo */}
      <Card className={liveMatches ? "border-emerald-300 ring-2 ring-emerald-500/15" : ""}>
        <CardHeader>
          <div>
            <CardDescription>Monitoramento Ao Vivo</CardDescription>
            <CardTitle className="flex items-center gap-2">
              <Radio className="h-5 w-5 text-[#00873e]" /> Descarga em Tempo Real
            </CardTitle>
          </div>
          <Badge variant={liveMatches ? "running" : queuedIndex !== -1 ? "next" : "idle"}>
            {liveMatches
              ? "AO VIVO • Em Descarga"
              : queuedIndex !== -1
              ? `Na Fila (#${queuedIndex + 1})`
              : "Sem descarga ativa"}
          </Badge>
        </CardHeader>
        <CardContent>
          {liveMatches && activeUnloading ? (
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-emerald-300 bg-[#e6f5ec] p-4">
              <div>
                <div className="flex items-center gap-2 text-lg font-bold text-emerald-950">
                  <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-emerald-500" />
                  <span>{activeUnloading.fleet}</span>
                  <span className="text-emerald-400">•</span>
                  <span>{activeUnloading.harvestFront}</span>
                </div>
                <p className="mt-1 text-xs text-emerald-900">
                  Motorista: {activeUnloading.driverName} • Peso:{" "}
                  {formatWeight(activeUnloading.weightTons)} • Início:{" "}
                  {formatTime(activeUnloading.unloadingStartedAt)}
                </p>
              </div>
              <div className="min-w-[165px] rounded-lg bg-[#072f1c] px-5 py-2.5 text-center text-white">
                <span className="block text-[10px] font-bold uppercase tracking-widest text-emerald-200">
                  Tempo de Descarga
                </span>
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
            <p className="rounded-lg border border-dashed border-slate-300 bg-[#f7fbf8] p-4 text-sm text-[#526b5e]">
              {queuedIndex !== -1
                ? `${queue[queuedIndex].fleet} está aguardando na fila (posição #${
                    queuedIndex + 1
                  }) — previsão de chamada: ${getQueueEtaText(
                    queuedIndex,
                    now,
                    activeUnloading,
                    estimate.avgMs
                  )}.`
                : "Nenhum caminhão em descarga no momento."}
            </p>
          )}
        </CardContent>
      </Card>

      {/* KPIs Executivos */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        <Card className="p-4">
          <span className="text-[11px] font-bold uppercase text-[#526b5e]">Frotas Monitoradas</span>
          <strong className="mt-1 block text-2xl font-bold">{scopedFleets.length}</strong>
        </Card>
        <Card className="p-4">
          <span className="text-[11px] font-bold uppercase text-[#526b5e]">Total de Viagens</span>
          <strong className="mt-1 block text-2xl font-bold">{totalTrips}</strong>
        </Card>
        <Card className="border-l-4 border-l-[#00873e] p-4">
          <span className="text-[11px] font-bold uppercase text-[#526b5e]">Peso Total</span>
          <strong className="mt-1 block font-mono text-2xl font-bold">
            {formatWeightAlways(totalWeight)}
          </strong>
        </Card>
        <Card className="p-4">
          <span className="text-[11px] font-bold uppercase text-[#526b5e]">Peso Médio / Viagem</span>
          <strong className="mt-1 block font-mono text-2xl font-bold">
            {formatWeightAlways(totalTrips > 0 ? totalWeight / totalTrips : 0)}
          </strong>
        </Card>
        <Card className="p-4">
          <span className="text-[11px] font-bold uppercase text-[#526b5e]">Tempo Médio Desc.</span>
          <strong className="mt-1 block font-mono text-2xl font-bold">
            {totalCompleted > 0 ? formatDuration(totalDuration / totalCompleted) : "00:00"}
          </strong>
        </Card>
      </div>

      {/* Histórico de Peso Puxado (24h / Semanal / Mensal) */}
      <Card>
        <CardHeader>
          <div>
            <CardDescription>Histórico Exclusivo do Proprietário</CardDescription>
            <CardTitle>Peso Puxado por Período</CardTitle>
          </div>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-3 md:grid-cols-3">
          <div className="rounded-lg border border-[#d8e7de] border-t-[3px] border-t-[#00873e] bg-[#f7fbf8] p-4">
            <span className="text-xs font-bold uppercase text-[#526b5e]">Últimas 24 horas</span>
            <strong className="mt-1 block font-mono text-2xl font-bold">
              {formatWeightAlways(periods.weight24h)}
            </strong>
            <span className="text-xs text-[#526b5e]">
              {periods.trips24h} {periods.trips24h === 1 ? "viagem" : "viagens"}
            </span>
          </div>
          <div className="rounded-lg border border-[#d8e7de] border-t-[3px] border-t-[#00873e] bg-[#f7fbf8] p-4">
            <span className="text-xs font-bold uppercase text-[#526b5e]">Semanal (7 dias)</span>
            <strong className="mt-1 block font-mono text-2xl font-bold">
              {formatWeightAlways(periods.weightWeek)}
            </strong>
            <span className="text-xs text-[#526b5e]">
              {periods.tripsWeek} {periods.tripsWeek === 1 ? "viagem" : "viagens"}
            </span>
          </div>
          <div className="rounded-lg border border-[#d8e7de] border-t-[3px] border-t-[#00873e] bg-[#f7fbf8] p-4">
            <span className="text-xs font-bold uppercase text-[#526b5e]">Mensal (30 dias)</span>
            <strong className="mt-1 block font-mono text-2xl font-bold">
              {formatWeightAlways(periods.weightMonth)}
            </strong>
            <span className="text-xs text-[#526b5e]">
              {periods.tripsMonth} {periods.tripsMonth === 1 ? "viagem" : "viagens"}
            </span>
          </div>
        </CardContent>
      </Card>

      {/* Dashboard por Frota */}
      <Card>
        <CardHeader className="flex-wrap">
          <div>
            <CardDescription>Resumo e Desempenho</CardDescription>
            <CardTitle>Dashboard por Frota ({scopedFleets.length})</CardTitle>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filtrar frota, frente ou motorista..."
              className="w-60"
            />
            <Button size="sm" variant="outline" onClick={handleExportFleetsCsv}>
              <Download className="h-3.5 w-3.5" /> Exportar Frotas CSV
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          {filteredFleets.length === 0 ? (
            <p className="rounded-lg border border-dashed border-slate-300 bg-[#f7fbf8] py-8 text-center text-sm text-[#526b5e]">
              Nenhuma frota registrada ainda.
            </p>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
              {filteredFleets.map((f) => {
                const isLive = f.statusVariant === "running" && f.activeStartedAt;
                return (
                  <div
                    key={f.key}
                    className={`flex flex-col gap-3 rounded-xl border bg-[#f7fbf8] p-4 transition hover:border-emerald-300 ${
                      isLive ? "border-emerald-400 ring-2 ring-emerald-500/15" : "border-[#d8e7de]"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <strong className="text-base">{f.fleet}</strong>
                        <p className="text-xs text-[#526b5e]">
                          Histórico: {f.colaboradoresList.join(", ") || "Não informado"}
                        </p>
                      </div>
                      <Badge variant={f.statusVariant}>{f.status}</Badge>
                    </div>

                    <div className="flex items-center justify-between rounded-lg border border-[#d8e7de] border-l-4 border-l-[#00873e] bg-white px-3 py-2 text-xs">
                      <div>
                        <span className="block text-[10px] uppercase text-[#526b5e]">
                          Motorista operando o caminhão
                        </span>
                        <strong className="text-sm">
                          {f.currentOperator ? f.currentOperator.name : f.colaboradoresList[0] || "—"}
                        </strong>
                      </div>
                      <span className="text-[#526b5e]">
                        {f.currentOperator ? `@${f.currentOperator.username}` : "Sem conta"}
                      </span>
                    </div>

                    {isLive && f.activeStartedAt && (
                      <div className="flex items-center justify-between rounded-lg bg-[#072f1c] px-3 py-2 text-xs text-white">
                        <span className="flex items-center gap-1.5">
                          <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-400" />
                          Descarregando agora
                        </span>
                        <strong className="font-mono text-sm text-[#4ade80]">
                          {formatStopwatch(now - new Date(f.activeStartedAt).getTime())}
                        </strong>
                      </div>
                    )}

                    <div className="grid grid-cols-2 gap-2">
                      <div className="rounded-lg border border-[#d8e7de] bg-white p-2 text-center">
                        <span className="block text-[10px] font-bold uppercase text-[#526b5e]">
                          Viagens
                        </span>
                        <strong className="text-base">{f.totalTrips}</strong>
                      </div>
                      <div className="rounded-lg border border-[#d8e7de] bg-white p-2 text-center">
                        <span className="block text-[10px] font-bold uppercase text-[#526b5e]">
                          Peso Total
                        </span>
                        <strong className="font-mono text-base">
                          {formatWeightAlways(f.totalWeight)}
                        </strong>
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-1.5 rounded-lg border border-emerald-200 bg-[#e6f5ec] p-2 text-center">
                      <div>
                        <span className="block text-[10px] font-bold uppercase text-[#006b31]">24h</span>
                        <strong className="font-mono text-xs">
                          {formatWeightAlways(f.periods.weight24h)}
                        </strong>
                      </div>
                      <div>
                        <span className="block text-[10px] font-bold uppercase text-[#006b31]">
                          Semanal
                        </span>
                        <strong className="font-mono text-xs">
                          {formatWeightAlways(f.periods.weightWeek)}
                        </strong>
                      </div>
                      <div>
                        <span className="block text-[10px] font-bold uppercase text-[#006b31]">
                          Mensal
                        </span>
                        <strong className="font-mono text-xs">
                          {formatWeightAlways(f.periods.weightMonth)}
                        </strong>
                      </div>
                    </div>

                    {f.frentesList.length > 0 && (
                      <div className="space-y-1">
                        {f.frentesList.map(([fr, count]) => (
                          <div
                            key={fr}
                            className="flex items-center justify-between rounded-md border border-[#d8e7de] bg-white px-2.5 py-1 text-xs"
                          >
                            <span>{fr}</span>
                            <Badge>
                              {count} {count === 1 ? "viagem" : "viagens"}
                            </Badge>
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="mt-auto flex items-center justify-between border-t border-[#d8e7de] pt-2 text-xs text-[#526b5e]">
                      <span>Última ativ.: {formatTime(f.lastActivityAt)}</span>
                      <Button size="sm" variant="outline" onClick={() => setSelectedFleetKey(f.key)}>
                        Ver Detalhes
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Histórico de Descargas */}
      <Card>
        <CardHeader className="flex-wrap">
          <div>
            <CardDescription>Registros de Cronômetro e Peso</CardDescription>
            <CardTitle>Histórico de Descargas ({filteredHistory.length})</CardTitle>
          </div>
          <Button size="sm" variant="outline" onClick={handleExportHistoryCsv}>
            <Download className="h-3.5 w-3.5" /> Exportar CSV
          </Button>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-[#d8e7de] text-xs uppercase text-[#526b5e]">
                <th className="py-2 pr-3">#</th>
                <th className="py-2 pr-3">Motorista</th>
                <th className="py-2 pr-3">Frota</th>
                <th className="py-2 pr-3">Frente</th>
                <th className="py-2 pr-3">Peso</th>
                <th className="py-2 pr-3">Chegada</th>
                <th className="py-2 pr-3">Fim</th>
                <th className="py-2">Duração</th>
              </tr>
            </thead>
            <tbody>
              {filteredHistory.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-[#526b5e]">
                    Nenhuma descarga finalizada ainda.
                  </td>
                </tr>
              ) : (
                filteredHistory.map((item, idx) => (
                  <tr key={item.id} className="border-b border-slate-100">
                    <td className="py-2 pr-3 font-mono">#{filteredHistory.length - idx}</td>
                    <td className="py-2 pr-3">{item.driverName}</td>
                    <td className="py-2 pr-3 font-bold">{item.fleet}</td>
                    <td className="py-2 pr-3">{item.harvestFront}</td>
                    <td className="py-2 pr-3 font-mono">{formatWeight(item.weightTons)}</td>
                    <td className="py-2 pr-3 font-mono">{formatTime(item.arrivedAt)}</td>
                    <td className="py-2 pr-3 font-mono">{formatTime(item.unloadingFinishedAt)}</td>
                    <td className="py-2">
                      <Badge variant="running" className="font-mono">
                        {item.durationMs != null ? formatDuration(item.durationMs) : "—"}
                      </Badge>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </CardContent>
      </Card>

      {/* Modal Detalhes da Frota */}
      {selectedFleet && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4"
          onClick={() => setSelectedFleetKey(null)}
        >
          <div
            className="max-h-[88vh] w-full max-w-3xl space-y-4 overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between">
              <div>
                <span className="text-xs font-bold uppercase text-[#526b5e]">
                  Informações da Frota
                </span>
                <h3 className="text-2xl font-bold">{selectedFleet.fleet}</h3>
              </div>
              <Button size="sm" variant="outline" onClick={() => setSelectedFleetKey(null)}>
                <X className="h-4 w-4" /> Fechar
              </Button>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div className="rounded-lg border border-[#d8e7de] bg-[#f7fbf8] p-3 text-center">
                <span className="block text-[10px] font-bold uppercase text-[#526b5e]">24h</span>
                <strong className="font-mono text-base">
                  {formatWeightAlways(selectedFleet.periods.weight24h)}
                </strong>
              </div>
              <div className="rounded-lg border border-[#d8e7de] bg-[#f7fbf8] p-3 text-center">
                <span className="block text-[10px] font-bold uppercase text-[#526b5e]">Semanal</span>
                <strong className="font-mono text-base">
                  {formatWeightAlways(selectedFleet.periods.weightWeek)}
                </strong>
              </div>
              <div className="rounded-lg border border-[#d8e7de] bg-[#f7fbf8] p-3 text-center">
                <span className="block text-[10px] font-bold uppercase text-[#526b5e]">Mensal</span>
                <strong className="font-mono text-base">
                  {formatWeightAlways(selectedFleet.periods.weightMonth)}
                </strong>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-[#d8e7de] text-xs uppercase text-[#526b5e]">
                    <th className="py-2 pr-3">Data/Hora</th>
                    <th className="py-2 pr-3">Status</th>
                    <th className="py-2 pr-3">Motorista</th>
                    <th className="py-2 pr-3">Frente</th>
                    <th className="py-2 pr-3">Peso</th>
                    <th className="py-2">Duração</th>
                  </tr>
                </thead>
                <tbody>
                  {selectedFleet.trips.map((t) => (
                    <tr key={t.id} className="border-b border-slate-100">
                      <td className="py-2 pr-3 font-mono text-xs">{formatDateTime(t.arrivedAt)}</td>
                      <td className="py-2 pr-3">
                        <Badge
                          variant={
                            t.status === "unloading"
                              ? "running"
                              : t.status === "queued"
                              ? "next"
                              : "idle"
                          }
                        >
                          {t.status === "unloading"
                            ? "Em Descarga"
                            : t.status === "queued"
                            ? "Na Fila"
                            : "Concluída"}
                        </Badge>
                      </td>
                      <td className="py-2 pr-3">{t.driverName}</td>
                      <td className="py-2 pr-3">{t.harvestFront}</td>
                      <td className="py-2 pr-3 font-mono font-bold">
                        {formatWeight(t.weightTons)}
                      </td>
                      <td className="py-2 font-mono">
                        {t.durationMs != null ? formatDuration(t.durationMs) : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
