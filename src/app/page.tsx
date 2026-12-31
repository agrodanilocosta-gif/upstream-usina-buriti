"use client";

import { Bell, BellOff, LogOut, Smartphone, Sparkles, Truck } from "lucide-react";
import { AccessGate } from "@/components/AccessGate";
import { DriverPortal } from "@/components/DriverPortal";
import { ManagerPortal } from "@/components/ManagerPortal";
import { OwnerPortal } from "@/components/OwnerPortal";
import { Button } from "@/components/ui/button";
import { useUpstreamStore } from "@/hooks/useUpstreamStore";
import { buildFleetSummaries } from "@/lib/analytics";
import { playBellSound, triggerVibration } from "@/lib/alerts";
import { formatTime } from "@/lib/utils";

export default function UpstreamApp() {
  const store = useUpstreamStore();

  if (!store.mounted) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#072f1c] text-white">
        <p className="text-sm font-semibold tracking-wide">Carregando Upstream...</p>
      </div>
    );
  }

  const knownFleets = buildFleetSummaries(store.trips, store.drivers, store.now).map((f) => f.fleet);

  if (!store.session.role) {
    return (
      <AccessGate
        isSupabaseConfigured={store.isSupabaseConfigured}
        knownFleets={knownFleets}
        drivers={store.drivers}
        onRegisterDriver={store.registerDriver}
        onLoginDriver={store.loginDriver}
        onLoginOwner={store.loginOwner}
        onLoginManager={store.loginManager}
      />
    );
  }

  const roleLabel =
    store.session.role === "driver"
      ? store.session.driverAccount
        ? `${store.session.driverAccount.name} • ${store.session.driverAccount.fleet}`
        : "Perfil: Motorista"
      : store.session.role === "owner"
      ? store.session.ownerFleetFilter
        ? `Proprietário • ${store.session.ownerFleetFilter}`
        : "Perfil: Proprietário"
      : store.session.managerName
      ? `Gerência: ${store.session.managerName}`
      : "Perfil: Gerência";

  function handleChangeDriverFleet() {
    const next = window.prompt(
      "Informe a nova frota que você está operando:",
      store.session.driverAccount?.fleet || ""
    );
    if (next && next.trim()) {
      store.updateDriverFleet(next.trim());
    }
  }

  return (
    <div className="min-h-screen bg-[#f3f8f5]">
      {/* Topbar */}
      <header className="sticky top-0 z-20 flex flex-wrap items-center justify-between gap-3 bg-[#072f1c] px-5 py-3.5 text-white shadow-lg">
        <div className="flex items-center gap-3">
          <div className="h-12 w-12 shrink-0 overflow-hidden rounded-lg border-2 border-white/90 bg-white">
            <img
              src="/assets/usina-buriti-logo.jpg"
              alt="Logo Usina Buriti"
              className="h-full w-full object-cover -rotate-10 scale-125"
            />
          </div>
          <div>
            <h1 className="text-lg font-bold leading-tight">Upstream</h1>
            <p className="text-xs text-emerald-100/75">
              Gestão de Fila de Descarga • Usina Buriti — Pedra Agroindustrial S/A
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full border border-emerald-400/40 bg-emerald-500/20 px-3 py-1 text-xs font-bold text-emerald-100">
            {roleLabel}
          </span>
          <span className="rounded-full border border-white/15 bg-white/10 px-3 py-1 font-mono text-xs text-emerald-100">
            {formatTime(store.now)}
          </span>

          {store.session.role === "driver" && (
            <>
              <Button size="sm" variant="ghostDark" onClick={store.toggleSound}>
                {store.soundEnabled ? <Bell className="h-3.5 w-3.5" /> : <BellOff className="h-3.5 w-3.5" />}
                {store.soundEnabled ? "Som" : "Mudo"}
              </Button>
              <Button size="sm" variant="ghostDark" onClick={store.toggleVibration}>
                <Smartphone className="h-3.5 w-3.5" />
                {store.vibrationEnabled ? "Vibração" : "Off"}
              </Button>
              <Button
                size="sm"
                variant="ghostDark"
                onClick={() => {
                  playBellSound(true);
                  triggerVibration(true);
                }}
              >
                Testar Alerta
              </Button>
              <Button size="sm" variant="ghostDark" onClick={store.seedDemoQueue}>
                <Sparkles className="h-3.5 w-3.5" /> + Simular Fila
              </Button>
              <Button size="sm" variant="ghostDark" onClick={handleChangeDriverFleet}>
                <Truck className="h-3.5 w-3.5" /> Trocar Frota
              </Button>
            </>
          )}

          <Button size="sm" variant="ghostDark" onClick={store.logout}>
            <LogOut className="h-3.5 w-3.5" /> Trocar Perfil
          </Button>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6 pb-14">
        {store.session.role === "driver" && (
          <DriverPortal
            now={store.now}
            driverAccount={store.session.driverAccount}
            queue={store.queue}
            activeUnloading={store.activeUnloading}
            completedHistory={store.completedHistory}
            analysisQueue={store.analysisQueue}
            activeAnalysis={store.activeAnalysis}
            preAlertMinutes={store.preAlertMinutes}
            alertBanner={store.alertBanner}
            onDismissAlert={store.dismissAlert}
            onUpdatePreAlertMinutes={store.updatePreAlertMinutes}
            onAddTruck={store.addTruckToQueue}
            onStartUnloading={store.startUnloading}
            onFinishUnloading={store.finishUnloading}
            onRemoveTrip={store.removeTrip}
            onTriggerAlert={store.triggerNextAlert}
            onAddAnalysis={store.addToAnalysisQueue}
            onPickAnalysis={store.pickForAnalysis}
            onFinishAnalysis={store.finishAnalysis}
            onRemoveAnalysis={store.removeFromAnalysis}
          />
        )}

        {store.session.role === "owner" && (
          <OwnerPortal
            now={store.now}
            ownerEmail={store.session.ownerEmail}
            ownerFleetFilter={store.session.ownerFleetFilter}
            onChangeFleetFilter={store.setOwnerFleetFilter}
            trips={store.trips}
            drivers={store.drivers}
            queue={store.queue}
            activeUnloading={store.activeUnloading}
            completedHistory={store.completedHistory}
          />
        )}

        {store.session.role === "manager" && (
          <ManagerPortal
            now={store.now}
            managerName={store.session.managerName}
            trips={store.trips}
            drivers={store.drivers}
            queue={store.queue}
            activeUnloading={store.activeUnloading}
            completedHistory={store.completedHistory}
            analysisQueue={store.analysisQueue}
            activeAnalysis={store.activeAnalysis}
            onStartUnloading={store.startUnloading}
            onFinishUnloading={store.finishUnloading}
            onRemoveTrip={store.removeTrip}
            onTriggerAlert={() => store.triggerNextAlert()}
            onPickAnalysis={store.pickForAnalysis}
            onFinishAnalysis={store.finishAnalysis}
            onRemoveAnalysis={store.removeFromAnalysis}
            onRemoveDriver={store.removeDriverAccount}
          />
        )}
      </main>
    </div>
  );
}
