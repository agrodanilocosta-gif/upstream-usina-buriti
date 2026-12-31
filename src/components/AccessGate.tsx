"use client";

import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { MANAGER_PIN, OWNER_PIN } from "@/hooks/useUpstreamStore";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import type { DriverProfile } from "@/types/upstream";

interface AccessGateProps {
  isSupabaseConfigured: boolean;
  knownFleets: string[];
  drivers: DriverProfile[];
  onRegisterDriver: (input: {
    name: string;
    username: string;
    email: string;
    password: string;
    fleet: string;
    shiftStart: string;
    shiftEnd: string;
  }) => Promise<string | null>;
  onLoginDriver: (identifier: string, password: string) => Promise<string | null>;
  onLoginOwner: (email: string, fleetFilter: string) => void;
  onLoginManager: (name: string) => void;
}

export function AccessGate({
  isSupabaseConfigured,
  knownFleets,
  drivers,
  onRegisterDriver,
  onLoginDriver,
  onLoginOwner,
  onLoginManager,
}: AccessGateProps) {
  // Driver auth
  const [driverTab, setDriverTab] = useState<"login" | "register">("login");
  const [drvUser, setDrvUser] = useState("");
  const [drvPass, setDrvPass] = useState("");
  const [drvName, setDrvName] = useState("");
  const [drvEmail, setDrvEmail] = useState("");
  const [drvFleet, setDrvFleet] = useState("");
  const [drvShiftStart, setDrvShiftStart] = useState("06:00");
  const [drvShiftEnd, setDrvShiftEnd] = useState("14:00");
  const [drvError, setDrvError] = useState<string | null>(null);
  const [drvBusy, setDrvBusy] = useState(false);

  // Owner auth (PIN 0793 + email confirmation)
  const [ownerEmail, setOwnerEmail] = useState("");
  const [ownerFleet, setOwnerFleet] = useState("");
  const [ownerPin, setOwnerPin] = useState("");
  const [ownerError, setOwnerError] = useState<string | null>(null);
  const [ownerStep, setOwnerStep] = useState<"credentials" | "confirm">("credentials");
  const [generatedCode, setGeneratedCode] = useState("");
  const [typedCode, setTypedCode] = useState("");
  const [confirmError, setConfirmError] = useState<string | null>(null);

  // Manager auth (Gerência — Gestão)
  const [mgrName, setMgrName] = useState("");
  const [mgrPin, setMgrPin] = useState("");
  const [mgrError, setMgrError] = useState<string | null>(null);

  async function handleDriverLogin(e: React.FormEvent) {
    e.preventDefault();
    setDrvError(null);
    setDrvBusy(true);
    const err = await onLoginDriver(drvUser.trim(), drvPass);
    setDrvBusy(false);
    if (err) setDrvError(err);
  }

  async function handleDriverRegister(e: React.FormEvent) {
    e.preventDefault();
    setDrvError(null);
    if (drvPass.length < 6 && isSupabaseConfigured) {
      setDrvError("No Supabase Auth, a senha precisa ter no mínimo 6 caracteres.");
      return;
    }
    if (drvPass.length < 4) {
      setDrvError("A senha precisa ter no mínimo 4 dígitos.");
      return;
    }
    setDrvBusy(true);
    const err = await onRegisterDriver({
      name: drvName.trim(),
      username: drvUser.trim(),
      email: drvEmail.trim() || `${drvUser.trim()}@upstream.local`,
      password: drvPass,
      fleet: drvFleet.trim(),
      shiftStart: drvShiftStart,
      shiftEnd: drvShiftEnd,
    });
    setDrvBusy(false);
    if (err) setDrvError(err);
  }

  async function handleOwnerStep1(e: React.FormEvent) {
    e.preventDefault();
    setOwnerError(null);
    if (!ownerEmail.includes("@")) {
      setOwnerError("Informe um e-mail válido para confirmação.");
      return;
    }
    if (ownerPin.trim() !== OWNER_PIN) {
      setOwnerError("PIN do proprietário inválido.");
      return;
    }

    const supabase = getSupabaseBrowserClient();
    if (supabase) {
      await supabase.auth
        .signInWithOtp({ email: ownerEmail.trim(), options: { shouldCreateUser: true } })
        .catch(() => {});
    }

    const code = String(Math.floor(100000 + Math.random() * 900000));
    setGeneratedCode(code);
    setTypedCode("");
    setConfirmError(null);
    setOwnerStep("confirm");
  }

  function handleOwnerVerify() {
    if (typedCode.trim() !== generatedCode) {
      setConfirmError("Código de confirmação inválido.");
      return;
    }
    onLoginOwner(ownerEmail.trim(), ownerFleet.trim());
  }

  function handleManagerLogin(e: React.FormEvent) {
    e.preventDefault();
    setMgrError(null);
    if (!mgrName.trim() || mgrPin.trim() !== MANAGER_PIN) {
      setMgrError("Nome ou PIN da gerência inválido.");
      return;
    }
    onLoginManager(mgrName.trim());
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#052214] via-[#0a3b24] to-[#062918] flex items-center justify-center p-5">
      <div className="w-full max-w-6xl space-y-5">
        {/* Header da Marca */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4 text-white">
            <div className="h-[72px] w-[72px] shrink-0 overflow-hidden rounded-xl border-2 border-white/90 bg-white shadow-lg">
              <img
                src="/assets/usina-buriti-logo.jpg"
                alt="Logo Usina Buriti — Pedra Agroindustrial S/A"
                className="h-full w-full object-cover -rotate-10 scale-125"
              />
            </div>
            <div>
              <h1 className="text-3xl font-bold tracking-tight">Upstream</h1>
              <p className="text-sm text-emerald-100/80">
                Gestão de Fila de Descarga • Usina Buriti — Pedra Agroindustrial S/A
              </p>
            </div>
          </div>

          <Badge variant={isSupabaseConfigured ? "running" : "next"}>
            {isSupabaseConfigured ? "Supabase Auth + Realtime Ativo" : "Modo Local (configure .env.local para Supabase)"}
          </Badge>
        </div>

        <p className="text-sm text-emerald-100/85">
          Escolha o perfil de acesso para entrar no sistema:
        </p>

        <datalist id="known-fleets-list">
          {knownFleets.map((f) => (
            <option key={f} value={f} />
          ))}
        </datalist>

        <datalist id="known-drivers-list">
          {drivers.map((d) => (
            <option key={d.id} value={isSupabaseConfigured ? d.email : d.username}>
              {d.name} ({d.fleet})
            </option>
          ))}
        </datalist>

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
          {/* 1. Motorista */}
          <div className="flex flex-col gap-3.5 rounded-2xl border-t-[5px] border-t-[#00873e] bg-white p-6 shadow-2xl">
            <Badge className="self-start">Somente Motorista</Badge>
            <h2 className="text-xl font-bold text-[#0f2419]">Operação de Pátio e Fila</h2>
            <p className="text-xs leading-relaxed text-[#526b5e]">
              Crie sua conta com login e senha, vincule sua frota e acompanhe seu turno, fila de descarga, fila da análise e alertas.
            </p>

            <div className="grid grid-cols-2 gap-1.5 rounded-lg border border-[#d8e7de] bg-[#f7fbf8] p-1">
              <button
                type="button"
                onClick={() => {
                  setDriverTab("login");
                  setDrvError(null);
                }}
                className={`rounded-md py-1.5 text-xs font-semibold transition ${
                  driverTab === "login"
                    ? "bg-[#00873e] text-white"
                    : "text-[#526b5e] hover:text-[#0f2419]"
                }`}
              >
                Entrar
              </button>
              <button
                type="button"
                onClick={() => {
                  setDriverTab("register");
                  setDrvError(null);
                }}
                className={`rounded-md py-1.5 text-xs font-semibold transition ${
                  driverTab === "register"
                    ? "bg-[#00873e] text-white"
                    : "text-[#526b5e] hover:text-[#0f2419]"
                }`}
              >
                Criar Conta
              </button>
            </div>

            {driverTab === "login" ? (
              <form onSubmit={handleDriverLogin} className="mt-auto flex flex-col gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700">
                    {isSupabaseConfigured ? "E-mail *" : "Usuário / Matrícula ou E-mail *"}
                  </label>
                  <Input
                    value={drvUser}
                    onChange={(e) => setDrvUser(e.target.value)}
                    list="known-drivers-list"
                    placeholder={isSupabaseConfigured ? "joao@gmail.com" : "Ex: joao.silva"}
                    required
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700">Senha / PIN *</label>
                  <Input
                    type="password"
                    value={drvPass}
                    onChange={(e) => setDrvPass(e.target.value)}
                    placeholder="Sua senha"
                    required
                  />
                </div>
                {drvError && <p className="text-xs font-semibold text-red-600">{drvError}</p>}
                <Button type="submit" disabled={drvBusy} className="w-full">
                  {drvBusy ? "Entrando..." : "Entrar como Motorista"}
                </Button>
              </form>
            ) : (
              <form onSubmit={handleDriverRegister} className="flex flex-col gap-2.5">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700">Nome Completo *</label>
                  <Input
                    value={drvName}
                    onChange={(e) => setDrvName(e.target.value)}
                    placeholder="Ex: João Silva"
                    required
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-slate-700">Usuário / Matrícula *</label>
                    <Input
                      value={drvUser}
                      onChange={(e) => setDrvUser(e.target.value)}
                      placeholder="joao.silva"
                      required
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-slate-700">Frota *</label>
                    <Input
                      value={drvFleet}
                      onChange={(e) => setDrvFleet(e.target.value)}
                      list="known-fleets-list"
                      placeholder="Frota 3012"
                      required
                    />
                  </div>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700">
                    E-mail {isSupabaseConfigured ? "*" : "(opcional)"}
                  </label>
                  <Input
                    type="email"
                    value={drvEmail}
                    onChange={(e) => setDrvEmail(e.target.value)}
                    placeholder="motorista@gmail.com"
                    required={isSupabaseConfigured}
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-slate-700">Início Turno *</label>
                    <Input
                      type="time"
                      value={drvShiftStart}
                      onChange={(e) => setDrvShiftStart(e.target.value)}
                      required
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-slate-700">Fim Turno *</label>
                    <Input
                      type="time"
                      value={drvShiftEnd}
                      onChange={(e) => setDrvShiftEnd(e.target.value)}
                      required
                    />
                  </div>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700">Criar Senha *</label>
                  <Input
                    type="password"
                    value={drvPass}
                    onChange={(e) => setDrvPass(e.target.value)}
                    placeholder={isSupabaseConfigured ? "Mínimo 6 caracteres" : "Mínimo 4 dígitos"}
                    required
                  />
                </div>
                {drvError && <p className="text-xs font-semibold text-red-600">{drvError}</p>}
                <Button type="submit" disabled={drvBusy} className="w-full">
                  {drvBusy ? "Criando..." : "Criar Conta e Vincular Frota"}
                </Button>
              </form>
            )}
          </div>

          {/* 2. Proprietário */}
          <div className="flex flex-col gap-3.5 rounded-2xl border-t-[5px] border-t-emerald-600 bg-white p-6 shadow-2xl">
            <Badge variant="owner" className="self-start">
              Proprietário
            </Badge>
            <h2 className="text-xl font-bold text-[#0f2419]">Dashboard da Frota</h2>
            <p className="text-xs leading-relaxed text-[#526b5e]">
              Acompanhe viagens, frentes atendidas, motorista operando, descarga em tempo real e histórico de peso (24h, semanal e mensal).
            </p>

            {ownerStep === "credentials" ? (
              <form onSubmit={handleOwnerStep1} className="mt-auto flex flex-col gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700">
                    E-mail / Gmail para Confirmação *
                  </label>
                  <Input
                    type="email"
                    value={ownerEmail}
                    onChange={(e) => setOwnerEmail(e.target.value)}
                    placeholder="proprietario@gmail.com"
                    required
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700">Frota para Acompanhar</label>
                  <Input
                    value={ownerFleet}
                    onChange={(e) => setOwnerFleet(e.target.value)}
                    list="known-fleets-list"
                    placeholder="Vazio = todas as frotas"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700">PIN do Proprietário *</label>
                  <Input
                    type="password"
                    value={ownerPin}
                    onChange={(e) => setOwnerPin(e.target.value)}
                    placeholder="Digite o PIN"
                    required
                  />
                </div>
                {ownerError && <p className="text-xs font-semibold text-red-600">{ownerError}</p>}
                <Button type="submit" variant="success" className="w-full">
                  Enviar Confirmação por E-mail
                </Button>
              </form>
            ) : (
              <div className="mt-auto flex flex-col gap-3">
                <div className="rounded-lg border border-emerald-200 bg-[#e6f5ec] p-3 text-xs text-emerald-950 space-y-1.5">
                  <strong className="block">Confirmação Exclusiva do Proprietário</strong>
                  <p>
                    PIN <span className="font-mono font-bold">{OWNER_PIN}</span> validado para{" "}
                    <span className="font-semibold">{ownerEmail}</span>.
                  </p>
                  <div className="rounded border border-dashed border-emerald-400 bg-white px-2.5 py-1.5">
                    Código de confirmação:{" "}
                    <strong className="font-mono text-sm tracking-widest text-[#00873e]">
                      {generatedCode}
                    </strong>
                  </div>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700">Código de Confirmação *</label>
                  <Input
                    value={typedCode}
                    onChange={(e) => setTypedCode(e.target.value)}
                    placeholder="6 dígitos"
                    maxLength={6}
                  />
                </div>
                {confirmError && <p className="text-xs font-semibold text-red-600">{confirmError}</p>}
                <div className="grid grid-cols-2 gap-2">
                  <Button type="button" variant="outline" onClick={() => setOwnerStep("credentials")}>
                    Voltar
                  </Button>
                  <Button type="button" variant="success" onClick={handleOwnerVerify}>
                    Confirmar
                  </Button>
                </div>
              </div>
            )}
          </div>

          {/* 3. Gerência */}
          <div className="flex flex-col gap-3.5 rounded-2xl border-t-[5px] border-t-amber-600 bg-white p-6 shadow-2xl">
            <Badge variant="manager" className="self-start">
              Gerência
            </Badge>
            <h2 className="text-xl font-bold text-[#0f2419]">Gestão</h2>
            <p className="text-xs leading-relaxed text-[#526b5e]">
              Indicadores executivos, descarga ao vivo, fila da análise, produtividade por frente de colheita, motoristas cadastrados e relatórios.
            </p>

            <form onSubmit={handleManagerLogin} className="mt-auto flex flex-col gap-3">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700">Nome *</label>
                <Input
                  value={mgrName}
                  onChange={(e) => setMgrName(e.target.value)}
                  placeholder="Ex: Roberto Almeida"
                  required
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700">
                  PIN da Gerência <span className="font-normal text-slate-400">(padrão: 2025)</span>
                </label>
                <Input
                  type="password"
                  value={mgrPin}
                  onChange={(e) => setMgrPin(e.target.value)}
                  placeholder="Digite o PIN"
                  required
                />
              </div>
              {mgrError && <p className="text-xs font-semibold text-red-600">{mgrError}</p>}
              <Button type="submit" variant="manager" className="w-full">
                Acessar Painel de Gestão
              </Button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
