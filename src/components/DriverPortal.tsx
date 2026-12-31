"use client";

import { useEffect, useRef, useState } from "react";
import { Bell, CheckCircle2, Clock, FlaskConical, Play, Plus, Trash2, Truck } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { getQueueEtaText, getUnloadingEstimate } from "@/lib/analytics";
import { formatDuration, formatStopwatch, formatTime, formatWeight } from "@/lib/utils";
import type { AnalysisItem, DriverProfile, YardTrip } from "@/types/upstream";

interface DriverPortalProps {
  now: number;
  driverAccount: DriverProfile | null;
  queue: YardTrip[];
  activeUnloading: YardTrip | null;
  completedHistory: YardTrip[];
  analysisQueue: AnalysisItem[];
  activeAnalysis: AnalysisItem | null;
  preAlertMinutes: number;
  alertBanner: { title: string; text: string; key: number } | null;
  onDismissAlert: () => void;
  onUpdatePreAlertMinutes: (mins: number) => void;
  onAddTruck: (input: {
    driverName: string;
    fleet: string;
    harvestFront: string;
    weightTons: number;
    notes: string;
  }) => Promise<void>;
  onStartUnloading: (tripId?: string) => Promise<void>;
  onFinishUnloading: () => Promise<void>;
  onRemoveTrip: (tripId: string) => Promise<void>;
  onTriggerAlert: (title?: string, text?: string) => void;
  onAddAnalysis: (fleet: string, qty: number) => Promise<void>;
  onPickAnalysis: (id: string) => Promise<void>;
  onFinishAnalysis: () => Promise<void>;
  onRemoveAnalysis: (id: string) => Promise<void>;
}

const FRENTES_SUGESTOES = [
  "Frente 01 - Norte",
  "Frente 02 - Sul",
  "Frente 03 - Leste",
  "Frente 04 - Oeste",
  "Frente 05 - Fazenda Santa Cruz",
];

export function DriverPortal(props: DriverPortalProps) {
  const {
    now,
    driverAccount,
    queue,
    activeUnloading,
    completedHistory,
    analysisQueue,
    activeAnalysis,
    preAlertMinutes,
    alertBanner,
    onDismissAlert,
    onUpdatePreAlertMinutes,
    onAddTruck,
    onStartUnloading,
    onFinishUnloading,
    onRemoveTrip,
    onTriggerAlert,
    onAddAnalysis,
    onPickAnalysis,
    onFinishAnalysis,
    onRemoveAnalysis,
  } = props;

  const [colaborador, setColaborador] = useState(driverAccount?.name ?? "");
  const [frota, setFrota] = useState(driverAccount?.fleet ?? "");
  const [frente, setFrente] = useState("");
  const [peso, setPeso] = useState("");
  const [obs, setObs] = useState("");
  const [search, setSearch] = useState("");

  const [anFrota, setAnFrota] = useState(driverAccount?.fleet ?? "");
  const [anQty, setAnQty] = useState(1);

  const preAlertFiredRef = useRef<string | null>(null);

  useEffect(() => {
    if (driverAccount) {
      setColaborador(driverAccount.name);
      setFrota(driverAccount.fleet);
      setAnFrota(driverAccount.fleet);
    }
  }, [driverAccount]);

  const estimate = getUnloadingEstimate(completedHistory);
  const nextTruck = queue[0] ?? null;

  const activeElapsedMs = activeUnloading?.unloadingStartedAt
    ? Math.max(0, now - new Date(activeUnloading.unloadingStartedAt).getTime())
    : 0;
  const remainingMs = activeUnloading ? estimate.avgMs - activeElapsedMs : 0;
  const progressPct = activeUnloading
    ? Math.min(100, Math.round((activeElapsedMs / estimate.avgMs) * 100))
    : 100;

  // Pré-chamada automática baseada na coleta de tempo
  useEffect(() => {
    if (!activeUnloading || !nextTruck || preAlertMinutes <= 0) return;
    const preMs = preAlertMinutes * 60000;
    if (remainingMs <= preMs && preAlertFiredRef.current !== activeUnloading.id) {
      preAlertFiredRef.current = activeUnloading.id;
      const remLabel = remainingMs > 0 ? `em ~${formatDuration(remainingMs)}` : "a qualquer momento";
      onTriggerAlert(
        `Pré-chamada Automática — ${nextTruck.fleet} (${nextTruck.driverName})!`,
        `Com base no tempo coletado das descargas, sua vez está prevista ${remLabel}. Posicione-se para a baia.`
      );
    }
  }, [activeUnloading, nextTruck, preAlertMinutes, remainingMs, onTriggerAlert]);

  async function handleCheckin(e: React.FormEvent) {
    e.preventDefault();
    if (!colaborador.trim() || !frota.trim() || !frente.trim()) return;
    await onAddTruck({
      driverName: colaborador.trim(),
      fleet: frota.trim(),
      harvestFront: frente.trim(),
      weightTons: Number(peso) || 0,
      notes: obs.trim(),
    });
    setFrente("");
    setPeso("");
    setObs("");
  }

  async function handleAnalysisSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!anFrota.trim()) return;
    await onAddAnalysis(anFrota.trim(), anQty);
    setAnQty(1);
  }

  // Informações individuais do turno do motorista logado
  const isMine = (t: YardTrip) =>
    Boolean(
      driverAccount &&
        ((t.driverId && t.driverId === driverAccount.id) ||
          (!t.driverId && t.driverName.toLowerCase() === driverAccount.name.toLowerCase()))
    );

  const myTrips = [
    ...(activeUnloading && isMine(activeUnloading) ? [activeUnloading] : []),
    ...queue.filter(isMine),
    ...completedHistory.filter(isMine),
  ];
  const myCompleted = completedHistory.filter(isMine);
  const myAvgMs =
    myCompleted.length > 0
      ? myCompleted.reduce((acc, t) => acc + (t.durationMs ?? 0), 0) / myCompleted.length
      : 0;
  const sessionStartMs = driverAccount?.sessionStartedAt
    ? new Date(driverAccount.sessionStartedAt).getTime()
    : driverAccount?.assignedAt
    ? new Date(driverAccount.assignedAt).getTime()
    : now;

  const filteredQueue = queue
    .map((t, idx) => ({ trip: t, pos: idx + 1 }))
    .filter(({ trip }) => {
      const q = search.trim().toLowerCase();
      if (!q) return true;
      return (
        trip.driverName.toLowerCase().includes(q) ||
        trip.fleet.toLowerCase().includes(q) ||
        trip.harvestFront.toLowerCase().includes(q) ||
        trip.notes.toLowerCase().includes(q)
      );
    });

  return (
    <div className="space-y-5">
      {/* Turno Individual do Motorista */}
      {driverAccount && (
        <Card className="border-l-4 border-l-[#00873e]">
          <CardHeader>
            <div>
              <CardDescription>Informações Individuais do Motorista</CardDescription>
              <CardTitle>Turno de {driverAccount.name}</CardTitle>
            </div>
            <Badge variant="running">
              Horário: {driverAccount.shiftStart} às {driverAccount.shiftEnd}
            </Badge>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
              <div className="rounded-lg border border-[#d8e7de] bg-[#f7fbf8] p-3">
                <span className="text-[11px] font-bold uppercase text-[#526b5e]">Frota Vinculada</span>
                <strong className="block text-base">{driverAccount.fleet || "—"}</strong>
              </div>
              <div className="rounded-lg border border-[#d8e7de] bg-[#f7fbf8] p-3">
                <span className="text-[11px] font-bold uppercase text-[#526b5e]">Início Sessão</span>
                <strong className="block font-mono text-base">{formatTime(sessionStartMs)}</strong>
              </div>
              <div className="rounded-lg border border-[#d8e7de] bg-[#f7fbf8] p-3">
                <span className="text-[11px] font-bold uppercase text-[#526b5e]">Tempo Trabalhado</span>
                <strong className="block font-mono text-base text-[#00873e]">
                  {formatStopwatch(now - sessionStartMs)}
                </strong>
              </div>
              <div className="rounded-lg border border-[#d8e7de] bg-[#f7fbf8] p-3">
                <span className="text-[11px] font-bold uppercase text-[#526b5e]">Minhas Viagens</span>
                <strong className="block text-base">{myTrips.length}</strong>
              </div>
              <div className="rounded-lg border border-[#d8e7de] bg-[#f7fbf8] p-3">
                <span className="text-[11px] font-bold uppercase text-[#526b5e]">Minha Média Desc.</span>
                <strong className="block font-mono text-base">{formatDuration(myAvgMs)}</strong>
              </div>
            </div>

            {myTrips.length > 0 && (
              <div className="overflow-x-auto border-t border-[#d8e7de] pt-3">
                <p className="mb-2 text-xs font-bold uppercase tracking-wider text-[#526b5e]">
                  Meus Registros Neste Turno
                </p>
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-[#d8e7de] text-xs uppercase text-[#526b5e]">
                      <th className="py-2 pr-3">Status</th>
                      <th className="py-2 pr-3">Frota</th>
                      <th className="py-2 pr-3">Frente</th>
                      <th className="py-2 pr-3">Chegada</th>
                      <th className="py-2">Tempo Descarga</th>
                    </tr>
                  </thead>
                  <tbody>
                    {myTrips.slice(0, 6).map((t) => (
                      <tr key={t.id} className="border-b border-slate-100">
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
                        <td className="py-2 pr-3 font-semibold">{t.fleet}</td>
                        <td className="py-2 pr-3">{t.harvestFront}</td>
                        <td className="py-2 pr-3 font-mono">{formatTime(t.arrivedAt)}</td>
                        <td className="py-2 font-mono">
                          {t.durationMs != null ? formatDuration(t.durationMs) : "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Banner de Alerta Sonoro + Vibratório */}
      {alertBanner && (
        <div
          key={alertBanner.key}
          className="animate-vibrate flex flex-wrap items-center justify-between gap-4 rounded-xl border-2 border-amber-300 bg-amber-50 p-4 shadow-md"
          role="status"
        >
          <div className="flex items-center gap-3">
            <Bell className="h-6 w-6 text-amber-600" />
            <div>
              <strong className="block text-sm text-amber-950">{alertBanner.title}</strong>
              <p className="text-xs text-amber-900">{alertBanner.text}</p>
            </div>
          </div>
          <Button size="sm" variant="warning" onClick={onDismissAlert}>
            Ciente
          </Button>
        </div>
      )}

      {/* KPIs do Pátio (sem histórico de peso — exclusivo do Proprietário/Gerência) */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Card className="p-4">
          <span className="text-[11px] font-bold uppercase text-[#526b5e]">Na Fila do Pátio</span>
          <strong className="mt-1 block text-2xl font-bold">{queue.length}</strong>
        </Card>
        <Card className="border-l-4 border-l-emerald-600 p-4">
          <span className="text-[11px] font-bold uppercase text-[#526b5e]">Em Descarga</span>
          <strong className="mt-1 block truncate text-2xl font-bold">
            {activeUnloading ? activeUnloading.fleet : "Livre"}
          </strong>
        </Card>
        <Card className="p-4">
          <span className="text-[11px] font-bold uppercase text-[#526b5e]">Descargas Concluídas</span>
          <strong className="mt-1 block text-2xl font-bold">{completedHistory.length}</strong>
        </Card>
        <Card className="p-4">
          <span className="text-[11px] font-bold uppercase text-[#526b5e]">Tempo Médio Descarga</span>
          <strong className="mt-1 block font-mono text-2xl font-bold">
            {completedHistory.length > 0 ? formatDuration(estimate.avgMs) : "00:00"}
          </strong>
        </Card>
      </div>

      {/* Baia de Descarga + Próximo da Fila + Registrar Chegada */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Baia */}
        <Card
          className={`lg:col-span-7 ${
            activeUnloading ? "border-emerald-300 ring-2 ring-emerald-500/15" : ""
          }`}
        >
          <CardHeader>
            <div>
              <CardDescription>Operação Atual</CardDescription>
              <CardTitle className="flex items-center gap-2">
                <Truck className="h-5 w-5 text-[#00873e]" /> Baia de Descarga
              </CardTitle>
            </div>
            <Badge variant={activeUnloading ? "running" : "idle"}>
              {activeUnloading ? "Em Descarga" : "Livre"}
            </Badge>
          </CardHeader>
          <CardContent>
            {!activeUnloading ? (
              <div className="flex flex-col items-center gap-4 rounded-xl border border-dashed border-slate-300 bg-[#f7fbf8] py-12 text-center">
                <p className="text-sm text-[#526b5e]">Nenhum caminhão em descarga no momento.</p>
                <Button size="lg" disabled={queue.length === 0} onClick={() => onStartUnloading()}>
                  <Play className="h-4 w-4" /> Iniciar Descarga do Próximo
                </Button>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-lg border border-[#d8e7de] bg-[#f7fbf8] p-3">
                    <span className="text-[11px] font-bold uppercase text-[#526b5e]">Frota</span>
                    <strong className="block text-base">{activeUnloading.fleet}</strong>
                  </div>
                  <div className="rounded-lg border border-[#d8e7de] bg-[#f7fbf8] p-3">
                    <span className="text-[11px] font-bold uppercase text-[#526b5e]">Colaborador</span>
                    <strong className="block text-base">{activeUnloading.driverName}</strong>
                  </div>
                  <div className="rounded-lg border border-[#d8e7de] bg-[#f7fbf8] p-3">
                    <span className="text-[11px] font-bold uppercase text-[#526b5e]">
                      Frente de Colheita
                    </span>
                    <strong className="block text-base">{activeUnloading.harvestFront}</strong>
                  </div>
                  <div className="rounded-lg border border-[#d8e7de] bg-[#f7fbf8] p-3">
                    <span className="text-[11px] font-bold uppercase text-[#526b5e]">
                      Peso / Início
                    </span>
                    <strong className="block font-mono text-base">
                      {formatWeight(activeUnloading.weightTons)} •{" "}
                      {formatTime(activeUnloading.unloadingStartedAt)}
                    </strong>
                  </div>
                </div>

                <div className="rounded-xl bg-[#072f1c] p-6 text-center text-white">
                  <span className="block text-xs font-bold uppercase tracking-widest text-emerald-200">
                    Cronômetro da Descarga
                  </span>
                  <div className="mt-1 font-mono text-5xl font-bold tracking-wider text-[#4ade80]">
                    {formatStopwatch(activeElapsedMs)}
                  </div>
                </div>

                <div className="flex flex-wrap gap-3">
                  <Button size="lg" variant="success" className="flex-1" onClick={onFinishUnloading}>
                    <CheckCircle2 className="h-4 w-4" /> Finalizar Descarga
                  </Button>
                  <Button variant="warning" onClick={() => onTriggerAlert()}>
                    🔔📳 Alertar Próximo (Som + Vibração)
                  </Button>
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Coluna Lateral: Próximo da Fila + Cadastro */}
        <div className="space-y-5 lg:col-span-5">
          {/* Próximo da Fila */}
          <Card>
            <CardHeader>
              <div>
                <CardDescription>Atenção no Pátio</CardDescription>
                <CardTitle>Próximo da Fila</CardTitle>
              </div>
              <Badge variant="next">#1</Badge>
            </CardHeader>
            <CardContent>
              {!nextTruck ? (
                <p className="rounded-lg bg-[#f7fbf8] p-3 text-sm text-[#526b5e]">
                  Fila vazia. Registre a chegada de um caminhão abaixo.
                </p>
              ) : (
                <div className="space-y-3">
                  <div className="grid grid-cols-2 gap-3 rounded-lg border border-amber-300 bg-amber-50 p-3">
                    <div>
                      <span className="text-[11px] font-bold uppercase text-amber-800">Frota</span>
                      <strong className="block text-base text-amber-950">{nextTruck.fleet}</strong>
                    </div>
                    <div>
                      <span className="text-[11px] font-bold uppercase text-amber-800">Frente</span>
                      <strong className="block text-base text-amber-950">
                        {nextTruck.harvestFront}
                      </strong>
                    </div>
                  </div>
                  <p className="text-xs text-[#526b5e]">
                    Colaborador: {nextTruck.driverName} • Chegou às {formatTime(nextTruck.arrivedAt)}
                  </p>

                  {/* Previsão Dinâmica */}
                  <div className="space-y-2 rounded-lg border border-[#d8e7de] bg-[#f7fbf8] p-3">
                    <div className="flex items-center justify-between text-xs">
                      <span className="flex items-center gap-1 font-bold uppercase text-[#526b5e]">
                        <Clock className="h-3.5 w-3.5" /> Previsão de Chamada
                      </span>
                      <strong className="font-mono text-[#00873e]">
                        {!activeUnloading
                          ? "Baia livre — pode chamar"
                          : remainingMs <= 0
                          ? `Iminente (+${formatDuration(Math.abs(remainingMs))})`
                          : `em ~${formatDuration(remainingMs)}`}
                      </strong>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200">
                      <div
                        className={`h-full rounded-full transition-all ${
                          remainingMs <= 0 && activeUnloading
                            ? "bg-amber-500"
                            : "bg-gradient-to-r from-[#00873e] to-emerald-400"
                        }`}
                        style={{ width: `${progressPct}%` }}
                      />
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#526b5e]">
                      <span>
                        {estimate.isDefault
                          ? `Base: padrão ${formatDuration(estimate.avgMs)} (0 coletas)`
                          : `Base: média das últimas ${estimate.sampleCount} descargas (${formatDuration(
                              estimate.avgMs
                            )})`}
                      </span>
                      <label className="flex items-center gap-1.5 font-semibold text-slate-700">
                        Pré-alerta:
                        <select
                          value={preAlertMinutes}
                          onChange={(e) => onUpdatePreAlertMinutes(Number(e.target.value))}
                          className="rounded border border-slate-300 bg-white px-1.5 py-0.5 text-[11px]"
                        >
                          <option value={0}>Desligado</option>
                          <option value={1}>1 min antes</option>
                          <option value={2}>2 min antes</option>
                          <option value={3}>3 min antes</option>
                          <option value={5}>5 min antes</option>
                        </select>
                      </label>
                    </div>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Registrar Chegada */}
          <Card>
            <CardHeader>
              <div>
                <CardDescription>Portaria / Pátio</CardDescription>
                <CardTitle>Registrar Chegada</CardTitle>
              </div>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleCheckin} className="space-y-3">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700">Nome do Colaborador *</label>
                  <Input
                    value={colaborador}
                    onChange={(e) => setColaborador(e.target.value)}
                    placeholder="Ex: João Silva"
                    required
                  />
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-slate-700">Frota *</label>
                    <Input
                      value={frota}
                      onChange={(e) => setFrota(e.target.value)}
                      placeholder="Ex: Frota 3042"
                      required
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-slate-700">Peso (t) *</label>
                    <Input
                      type="number"
                      step="0.01"
                      min="0"
                      value={peso}
                      onChange={(e) => setPeso(e.target.value)}
                      placeholder="Ex: 48.5"
                      required
                    />
                  </div>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700">Frente de Colheita *</label>
                  <Input
                    value={frente}
                    onChange={(e) => setFrente(e.target.value)}
                    list="frentes-list"
                    placeholder="Ex: Frente 01 - Norte"
                    required
                  />
                  <datalist id="frentes-list">
                    {FRENTES_SUGESTOES.map((f) => (
                      <option key={f} value={f} />
                    ))}
                  </datalist>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700">
                    Observação / Placa (opcional)
                  </label>
                  <Input
                    value={obs}
                    onChange={(e) => setObs(e.target.value)}
                    placeholder="Ex: ABC-1D23 / Rodotrem"
                  />
                </div>
                <Button type="submit" className="w-full">
                  <Plus className="h-4 w-4" /> Entrar na Fila
                </Button>
              </form>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Fila do Pátio */}
      <Card>
        <CardHeader className="flex-wrap">
          <div>
            <CardDescription>Ordem de Chegada</CardDescription>
            <CardTitle>Fila do Pátio ({queue.length})</CardTitle>
          </div>
          <Input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filtrar colaborador, frota ou frente..."
            className="w-64"
          />
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-[#d8e7de] text-xs uppercase text-[#526b5e]">
                <th className="py-2.5 pr-3">Posição</th>
                <th className="py-2.5 pr-3">Colaborador</th>
                <th className="py-2.5 pr-3">Frota</th>
                <th className="py-2.5 pr-3">Frente</th>
                <th className="py-2.5 pr-3">Peso</th>
                <th className="py-2.5 pr-3">Chegada</th>
                <th className="py-2.5 pr-3">Espera</th>
                <th className="py-2.5 pr-3">Prev. Chamada</th>
                <th className="py-2.5 text-right">Ações</th>
              </tr>
            </thead>
            <tbody>
              {filteredQueue.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-8 text-center text-[#526b5e]">
                    Nenhum caminhão aguardando na fila.
                  </td>
                </tr>
              ) : (
                filteredQueue.map(({ trip, pos }) => (
                  <tr
                    key={trip.id}
                    className={`border-b border-slate-100 ${pos === 1 ? "bg-amber-50/70" : ""}`}
                  >
                    <td className="py-2.5 pr-3">
                      <Badge variant={pos === 1 ? "next" : "idle"}>#{pos}</Badge>
                    </td>
                    <td className="py-2.5 pr-3">{trip.driverName}</td>
                    <td className="py-2.5 pr-3 font-bold">{trip.fleet}</td>
                    <td className="py-2.5 pr-3">{trip.harvestFront}</td>
                    <td className="py-2.5 pr-3 font-mono">{formatWeight(trip.weightTons)}</td>
                    <td className="py-2.5 pr-3 font-mono">{formatTime(trip.arrivedAt)}</td>
                    <td className="py-2.5 pr-3 font-mono">
                      {formatDuration(now - new Date(trip.arrivedAt).getTime())}
                    </td>
                    <td className="py-2.5 pr-3 font-mono text-xs">
                      {getQueueEtaText(pos - 1, now, activeUnloading, estimate.avgMs)}
                    </td>
                    <td className="py-2.5 text-right">
                      <div className="inline-flex gap-1.5">
                        <Button
                          size="sm"
                          variant={pos === 1 ? "default" : "outline"}
                          disabled={Boolean(activeUnloading)}
                          onClick={() => onStartUnloading(trip.id)}
                        >
                          Iniciar Descarga
                        </Button>
                        <Button
                          size="sm"
                          variant="destructive"
                          onClick={() => onRemoveTrip(trip.id)}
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

      {/* Fila da Análise (1 a 5 análises) */}
      <Card className="border-t-4 border-t-[#00873e]">
        <CardHeader>
          <div>
            <CardDescription>Laboratório / Sonda</CardDescription>
            <CardTitle className="flex items-center gap-2">
              <FlaskConical className="h-5 w-5 text-[#00873e]" /> Fila da Análise ({analysisQueue.length})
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
        <CardContent className="space-y-4">
          {activeAnalysis ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-300 bg-[#e6f5ec] p-4">
              <div>
                <span className="text-[11px] font-bold uppercase text-emerald-900">
                  Frota que Pegou Análise
                </span>
                <div className="mt-1 flex items-center gap-2">
                  <strong className="text-lg text-emerald-950">{activeAnalysis.fleet}</strong>
                  <span className="rounded-full bg-[#00873e] px-2.5 py-0.5 text-xs font-bold text-white">
                    {activeAnalysis.analysesCount}{" "}
                    {activeAnalysis.analysesCount === 1 ? "análise" : "análises"}
                  </span>
                </div>
                <p className="text-xs text-emerald-800">
                  Pegou análise às {formatTime(activeAnalysis.pickedAt)}
                </p>
              </div>
              <Button size="sm" variant="success" onClick={onFinishAnalysis}>
                Concluir Análise
              </Button>
            </div>
          ) : (
            <p className="rounded-lg border border-dashed border-slate-300 bg-[#f7fbf8] p-3 text-sm text-[#526b5e]">
              Nenhuma frota pegou análise no momento.
            </p>
          )}

          <form
            onSubmit={handleAnalysisSubmit}
            className="grid grid-cols-1 gap-3 border-b border-[#d8e7de] pb-4 md:grid-cols-12 md:items-end"
          >
            <div className="space-y-1 md:col-span-5">
              <label className="text-xs font-semibold text-slate-700">Frota na Fila da Análise *</label>
              <Input
                value={anFrota}
                onChange={(e) => setAnFrota(e.target.value)}
                placeholder="Ex: Frota 3012"
                required
              />
            </div>
            <div className="space-y-1 md:col-span-4">
              <label className="text-xs font-semibold text-slate-700">
                Quantidade de Análises Pegas (1 a 5) *
              </label>
              <select
                value={anQty}
                onChange={(e) => setAnQty(Number(e.target.value))}
                className="flex h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
              >
                {[1, 2, 3, 4, 5].map((n) => (
                  <option key={n} value={n}>
                    {n} {n === 1 ? "análise" : "análises"}
                  </option>
                ))}
              </select>
            </div>
            <div className="md:col-span-3">
              <Button type="submit" className="w-full">
                Entrar na Análise
              </Button>
            </div>
          </form>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-[#d8e7de] text-xs uppercase text-[#526b5e]">
                  <th className="py-2 pr-3">Posição</th>
                  <th className="py-2 pr-3">Frota na Fila</th>
                  <th className="py-2 pr-3">Qtd. Análises (1–5)</th>
                  <th className="py-2 pr-3">Entrada</th>
                  <th className="py-2 text-right">Ações</th>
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
                  analysisQueue.map((item, idx) => (
                    <tr key={item.id} className={`border-b border-slate-100 ${idx === 0 ? "bg-amber-50/70" : ""}`}>
                      <td className="py-2 pr-3">
                        <Badge variant={idx === 0 ? "next" : "idle"}>#{idx + 1}</Badge>
                      </td>
                      <td className="py-2 pr-3 font-bold">{item.fleet}</td>
                      <td className="py-2 pr-3">
                        <span className="rounded-full bg-[#00873e] px-2.5 py-0.5 text-xs font-bold text-white">
                          {item.analysesCount} {item.analysesCount === 1 ? "análise" : "análises"}
                        </span>
                      </td>
                      <td className="py-2 pr-3 font-mono">{formatTime(item.addedAt)}</td>
                      <td className="py-2 text-right">
                        <div className="inline-flex gap-1.5">
                          <Button
                            size="sm"
                            variant={idx === 0 ? "default" : "outline"}
                            disabled={Boolean(activeAnalysis)}
                            onClick={() => onPickAnalysis(item.id)}
                          >
                            Pegou Análise
                          </Button>
                          <Button
                            size="sm"
                            variant="destructive"
                            onClick={() => onRemoveAnalysis(item.id)}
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
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
