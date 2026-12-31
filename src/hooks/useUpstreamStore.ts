"use client";

import { useCallback, useEffect, useState } from "react";
import { getSupabaseBrowserClient, isSupabaseConfigured } from "@/lib/supabase/client";
import type { AnalysisItem, DriverProfile, UserRole, YardTrip } from "@/types/upstream";
import { playBellSound, triggerVibration } from "@/lib/alerts";

const LOCAL_STORAGE_KEY = "upstream_next_state_v1";
const SESSION_STORAGE_KEY = "upstream_next_session_v1";

export const OWNER_PIN = process.env.NEXT_PUBLIC_OWNER_PIN || "0793";
export const MANAGER_PIN = process.env.NEXT_PUBLIC_MANAGER_PIN || "2025";

interface SessionState {
  role: UserRole | null;
  driverAccount: DriverProfile | null;
  ownerEmail: string;
  ownerFleetFilter: string;
  managerName: string;
}

interface PersistedLocalState {
  drivers: DriverProfile[];
  trips: YardTrip[];
  analysis: AnalysisItem[];
  soundEnabled: boolean;
  vibrationEnabled: boolean;
  preAlertMinutes: number;
}

const INITIAL_SESSION: SessionState = {
  role: null,
  driverAccount: null,
  ownerEmail: "",
  ownerFleetFilter: "",
  managerName: "",
};

const INITIAL_LOCAL: PersistedLocalState = {
  drivers: [],
  trips: [],
  analysis: [],
  soundEnabled: true,
  vibrationEnabled: true,
  preAlertMinutes: 2,
};

export function useUpstreamStore() {
  const [mounted, setMounted] = useState(false);
  const [session, setSession] = useState<SessionState>(INITIAL_SESSION);
  const [drivers, setDrivers] = useState<DriverProfile[]>([]);
  const [trips, setTrips] = useState<YardTrip[]>([]);
  const [analysis, setAnalysis] = useState<AnalysisItem[]>([]);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [vibrationEnabled, setVibrationEnabled] = useState(true);
  const [preAlertMinutes, setPreAlertMinutes] = useState(2);
  const [alertBanner, setAlertBanner] = useState<{ title: string; text: string; key: number } | null>(
    null
  );
  const [now, setNow] = useState<number>(() => Date.now());

  const supabase = getSupabaseBrowserClient();

  const saveLocal = useCallback((next: PersistedLocalState) => {
    try {
      localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  }, []);

  const persistSession = useCallback((next: SessionState) => {
    setSession(next);
    try {
      if (!next.role) {
        sessionStorage.removeItem(SESSION_STORAGE_KEY);
      } else {
        sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(next));
      }
    } catch {
      // ignore
    }
  }, []);

  const fetchFromSupabase = useCallback(async () => {
    if (!supabase) return;
    const [profilesRes, tripsRes, analysisRes] = await Promise.all([
      supabase.from("profiles").select("*").eq("role", "driver"),
      supabase.from("yard_trips").select("*").order("arrived_at", { ascending: true }),
      supabase.from("analysis_queue").select("*").order("added_at", { ascending: true }),
    ]);

    if (profilesRes.data) {
      setDrivers(
        profilesRes.data.map((p) => ({
          id: p.id,
          name: p.full_name,
          username: p.username || p.email || p.full_name,
          email: p.email || "",
          fleet: p.fleet || "",
          shiftStart: p.shift_start || "06:00",
          shiftEnd: p.shift_end || "14:00",
          assignedAt: p.assigned_at || p.created_at,
        }))
      );
    }

    if (tripsRes.data) {
      setTrips(
        tripsRes.data.map((t) => ({
          id: t.id,
          driverId: t.driver_id,
          driverName: t.driver_name,
          fleet: t.fleet,
          harvestFront: t.harvest_front,
          weightTons: Number(t.weight_tons) || 0,
          notes: t.notes || "",
          status: t.status,
          arrivedAt: t.arrived_at,
          unloadingStartedAt: t.unloading_started_at,
          unloadingFinishedAt: t.unloading_finished_at,
          durationMs: t.duration_ms != null ? Number(t.duration_ms) : null,
        }))
      );
    }

    if (analysisRes.data) {
      setAnalysis(
        analysisRes.data
          .filter((a) => a.status !== "completed")
          .map((a) => ({
            id: a.id,
            fleet: a.fleet,
            analysesCount: Number(a.analyses_count) || 1,
            status: a.status,
            addedAt: a.added_at,
            pickedAt: a.picked_at,
          }))
      );
    }
  }, [supabase]);

  // Initial load + live clock + realtime sync
  useEffect(() => {
    setMounted(true);

    try {
      const rawSession = sessionStorage.getItem(SESSION_STORAGE_KEY);
      if (rawSession) {
        setSession(JSON.parse(rawSession));
      }
    } catch {
      // ignore
    }

    if (supabase) {
      fetchFromSupabase();
      const channel = supabase
        .channel("upstream-realtime")
        .on("postgres_changes", { event: "*", schema: "public", table: "yard_trips" }, () => {
          fetchFromSupabase();
        })
        .on("postgres_changes", { event: "*", schema: "public", table: "analysis_queue" }, () => {
          fetchFromSupabase();
        })
        .on("postgres_changes", { event: "*", schema: "public", table: "profiles" }, () => {
          fetchFromSupabase();
        })
        .subscribe();

      const interval = setInterval(() => setNow(Date.now()), 1000);
      return () => {
        clearInterval(interval);
        supabase.removeChannel(channel);
      };
    }

    const loadLocal = () => {
      try {
        const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
        if (!raw) return;
        const parsed: PersistedLocalState = { ...INITIAL_LOCAL, ...JSON.parse(raw) };
        setDrivers(parsed.drivers || []);
        setTrips(parsed.trips || []);
        setAnalysis(parsed.analysis || []);
        setSoundEnabled(parsed.soundEnabled ?? true);
        setVibrationEnabled(parsed.vibrationEnabled ?? true);
        setPreAlertMinutes(parsed.preAlertMinutes ?? 2);
      } catch {
        // ignore
      }
    };

    loadLocal();
    const onStorage = (e: StorageEvent) => {
      if (e.key === LOCAL_STORAGE_KEY) loadLocal();
    };
    window.addEventListener("storage", onStorage);
    const interval = setInterval(() => setNow(Date.now()), 1000);

    return () => {
      clearInterval(interval);
      window.removeEventListener("storage", onStorage);
    };
  }, [supabase, fetchFromSupabase]);

  const syncLocalState = useCallback(
    (overrides: Partial<PersistedLocalState>) => {
      if (supabase) return;
      saveLocal({
        drivers: overrides.drivers ?? drivers,
        trips: overrides.trips ?? trips,
        analysis: overrides.analysis ?? analysis,
        soundEnabled: overrides.soundEnabled ?? soundEnabled,
        vibrationEnabled: overrides.vibrationEnabled ?? vibrationEnabled,
        preAlertMinutes: overrides.preAlertMinutes ?? preAlertMinutes,
      });
    },
    [supabase, saveLocal, drivers, trips, analysis, soundEnabled, vibrationEnabled, preAlertMinutes]
  );

  // Derived lists
  const queue = trips.filter((t) => t.status === "queued");
  const activeUnloading = trips.find((t) => t.status === "unloading") ?? null;
  const completedHistory = trips
    .filter((t) => t.status === "completed")
    .sort(
      (a, b) =>
        new Date(b.unloadingFinishedAt || b.arrivedAt).getTime() -
        new Date(a.unloadingFinishedAt || a.arrivedAt).getTime()
    );
  const analysisQueue = analysis.filter((a) => a.status === "queued");
  const activeAnalysis = analysis.find((a) => a.status === "active") ?? null;

  const triggerNextAlert = useCallback(
    (customTitle?: string, customText?: string, nextTruckOverride?: YardTrip | null) => {
      playBellSound(soundEnabled);
      triggerVibration(vibrationEnabled);

      const nextTruck = nextTruckOverride !== undefined ? nextTruckOverride : queue[0] ?? null;
      if (customTitle && customText) {
        setAlertBanner({ title: customTitle, text: customText, key: Date.now() });
        return;
      }

      if (nextTruck) {
        setAlertBanner({
          title: `Alerta Sonoro e Vibratório — Atenção, ${nextTruck.fleet} (${nextTruck.driverName})!`,
          text: `Frente ${nextTruck.harvestFront}: você é o próximo da fila. Prepare-se para entrar na descarga.`,
          key: Date.now(),
        });
      } else {
        setAlertBanner({
          title: "Descarga iniciada!",
          text: "Não há outros caminhões aguardando na fila no momento.",
          key: Date.now(),
        });
      }
    },
    [soundEnabled, vibrationEnabled, queue]
  );

  // --- Auth Actions ---
  const registerDriver = useCallback(
    async (input: {
      name: string;
      username: string;
      email: string;
      password: string;
      fleet: string;
      shiftStart: string;
      shiftEnd: string;
    }): Promise<string | null> => {
      const nowIso = new Date().toISOString();
      if (supabase) {
        const { data, error } = await supabase.auth.signUp({
          email: input.email,
          password: input.password,
          options: {
            data: { full_name: input.name, role: "driver" },
          },
        });
        if (error || !data.user) return error?.message || "Erro ao criar conta no Supabase.";

        const { error: profileErr } = await supabase.from("profiles").upsert({
          id: data.user.id,
          role: "driver",
          full_name: input.name,
          username: input.username,
          email: input.email,
          fleet: input.fleet,
          shift_start: input.shiftStart,
          shift_end: input.shiftEnd,
          assigned_at: nowIso,
        });
        if (profileErr) return profileErr.message;

        const profile: DriverProfile = {
          id: data.user.id,
          name: input.name,
          username: input.username,
          email: input.email,
          fleet: input.fleet,
          shiftStart: input.shiftStart,
          shiftEnd: input.shiftEnd,
          assignedAt: nowIso,
          sessionStartedAt: nowIso,
        };
        await fetchFromSupabase();
        persistSession({ ...INITIAL_SESSION, role: "driver", driverAccount: profile });
        return null;
      }

      const exists = drivers.some(
        (d) =>
          d.username.toLowerCase() === input.username.toLowerCase() ||
          (input.email && d.email.toLowerCase() === input.email.toLowerCase())
      );
      if (exists) return "Este usuário ou e-mail já possui conta cadastrada.";

      const profile: DriverProfile = {
        id: `drv-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: input.name,
        username: input.username,
        email: input.email,
        password: input.password,
        fleet: input.fleet,
        shiftStart: input.shiftStart,
        shiftEnd: input.shiftEnd,
        assignedAt: nowIso,
        sessionStartedAt: nowIso,
      };
      const nextDrivers = [...drivers, profile];
      setDrivers(nextDrivers);
      syncLocalState({ drivers: nextDrivers });
      persistSession({ ...INITIAL_SESSION, role: "driver", driverAccount: profile });
      return null;
    },
    [supabase, drivers, fetchFromSupabase, persistSession, syncLocalState]
  );

  const loginDriver = useCallback(
    async (identifier: string, password: string): Promise<string | null> => {
      const nowIso = new Date().toISOString();
      if (supabase) {
        const { data, error } = await supabase.auth.signInWithPassword({
          email: identifier,
          password,
        });
        if (error || !data.user) return "E-mail ou senha inválidos no Supabase Auth.";

        const { data: prof } = await supabase
          .from("profiles")
          .select("*")
          .eq("id", data.user.id)
          .single();

        await supabase.from("profiles").update({ assigned_at: nowIso }).eq("id", data.user.id);

        const profile: DriverProfile = {
          id: data.user.id,
          name: prof?.full_name || data.user.email || "Motorista",
          username: prof?.username || data.user.email || "",
          email: data.user.email || "",
          fleet: prof?.fleet || "",
          shiftStart: prof?.shift_start || "06:00",
          shiftEnd: prof?.shift_end || "14:00",
          assignedAt: nowIso,
          sessionStartedAt: nowIso,
        };
        await fetchFromSupabase();
        persistSession({ ...INITIAL_SESSION, role: "driver", driverAccount: profile });
        return null;
      }

      const found = drivers.find(
        (d) =>
          (d.username.toLowerCase() === identifier.toLowerCase() ||
            d.email.toLowerCase() === identifier.toLowerCase()) &&
          d.password === password
      );
      if (!found) {
        return drivers.length === 0
          ? 'Nenhuma conta cadastrada ainda. Clique em "Criar Conta".'
          : "Usuário/e-mail ou senha inválidos.";
      }

      const updated = { ...found, assignedAt: nowIso, sessionStartedAt: nowIso };
      const nextDrivers = drivers.map((d) => (d.id === found.id ? updated : d));
      setDrivers(nextDrivers);
      syncLocalState({ drivers: nextDrivers });
      persistSession({ ...INITIAL_SESSION, role: "driver", driverAccount: updated });
      return null;
    },
    [supabase, drivers, fetchFromSupabase, persistSession, syncLocalState]
  );

  const updateDriverFleet = useCallback(
    async (newFleet: string) => {
      if (!session.driverAccount) return;
      const nowIso = new Date().toISOString();
      const updated = { ...session.driverAccount, fleet: newFleet, assignedAt: nowIso };

      if (supabase) {
        await supabase
          .from("profiles")
          .update({ fleet: newFleet, assigned_at: nowIso })
          .eq("id", session.driverAccount.id);
        await fetchFromSupabase();
      } else {
        const nextDrivers = drivers.map((d) => (d.id === updated.id ? { ...d, fleet: newFleet, assignedAt: nowIso } : d));
        setDrivers(nextDrivers);
        syncLocalState({ drivers: nextDrivers });
      }
      persistSession({ ...session, driverAccount: updated });
    },
    [session, supabase, drivers, fetchFromSupabase, syncLocalState, persistSession]
  );

  const loginOwner = useCallback(
    (email: string, fleetFilter: string) => {
      persistSession({
        ...INITIAL_SESSION,
        role: "owner",
        ownerEmail: email,
        ownerFleetFilter: fleetFilter,
      });
    },
    [persistSession]
  );

  const setOwnerFleetFilter = useCallback(
    (fleetFilter: string) => {
      persistSession({ ...session, ownerFleetFilter: fleetFilter });
    },
    [session, persistSession]
  );

  const loginManager = useCallback(
    (name: string) => {
      persistSession({ ...INITIAL_SESSION, role: "manager", managerName: name });
    },
    [persistSession]
  );

  const logout = useCallback(async () => {
    if (supabase) {
      await supabase.auth.signOut().catch(() => {});
    }
    persistSession(INITIAL_SESSION);
  }, [supabase, persistSession]);

  // --- Yard Operations ---
  const addTruckToQueue = useCallback(
    async (input: {
      driverName: string;
      fleet: string;
      harvestFront: string;
      weightTons: number;
      notes: string;
    }) => {
      const nowIso = new Date().toISOString();
      if (supabase) {
        await supabase.from("yard_trips").insert({
          driver_id: session.driverAccount?.id ?? null,
          driver_name: input.driverName,
          fleet: input.fleet,
          harvest_front: input.harvestFront,
          weight_tons: input.weightTons,
          notes: input.notes,
          status: "queued",
          arrived_at: nowIso,
        });
        await fetchFromSupabase();
        return;
      }

      const newTrip: YardTrip = {
        id: `trip-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        driverId: session.driverAccount?.id ?? null,
        driverName: input.driverName,
        fleet: input.fleet,
        harvestFront: input.harvestFront,
        weightTons: input.weightTons,
        notes: input.notes,
        status: "queued",
        arrivedAt: nowIso,
        unloadingStartedAt: null,
        unloadingFinishedAt: null,
        durationMs: null,
      };
      const nextTrips = [...trips, newTrip];
      setTrips(nextTrips);
      syncLocalState({ trips: nextTrips });
    },
    [supabase, session.driverAccount, trips, fetchFromSupabase, syncLocalState]
  );

  const startUnloading = useCallback(
    async (tripId?: string) => {
      if (activeUnloading || queue.length === 0) return;
      const target = tripId ? queue.find((q) => q.id === tripId) : queue[0];
      if (!target) return;

      const remainingQueue = queue.filter((q) => q.id !== target.id);
      const nowIso = new Date().toISOString();

      if (supabase) {
        await supabase
          .from("yard_trips")
          .update({ status: "unloading", unloading_started_at: nowIso })
          .eq("id", target.id);
        await fetchFromSupabase();
      } else {
        const nextTrips = trips.map((t) =>
          t.id === target.id ? { ...t, status: "unloading" as const, unloadingStartedAt: nowIso } : t
        );
        setTrips(nextTrips);
        syncLocalState({ trips: nextTrips });
      }

      triggerNextAlert(undefined, undefined, remainingQueue[0] ?? null);
    },
    [activeUnloading, queue, supabase, trips, fetchFromSupabase, syncLocalState, triggerNextAlert]
  );

  const finishUnloading = useCallback(async () => {
    if (!activeUnloading) return;
    const finishedAt = Date.now();
    const startedMs = activeUnloading.unloadingStartedAt
      ? new Date(activeUnloading.unloadingStartedAt).getTime()
      : finishedAt;
    const durationMs = Math.max(0, finishedAt - startedMs);
    const finishedIso = new Date(finishedAt).toISOString();

    if (supabase) {
      await supabase
        .from("yard_trips")
        .update({
          status: "completed",
          unloading_finished_at: finishedIso,
          duration_ms: durationMs,
        })
        .eq("id", activeUnloading.id);
      await fetchFromSupabase();
      return;
    }

    const nextTrips = trips.map((t) =>
      t.id === activeUnloading.id
        ? {
            ...t,
            status: "completed" as const,
            unloadingFinishedAt: finishedIso,
            durationMs,
          }
        : t
    );
    setTrips(nextTrips);
    syncLocalState({ trips: nextTrips });
  }, [activeUnloading, supabase, trips, fetchFromSupabase, syncLocalState]);

  const removeTrip = useCallback(
    async (tripId: string) => {
      if (supabase) {
        await supabase.from("yard_trips").delete().eq("id", tripId);
        await fetchFromSupabase();
        return;
      }
      const nextTrips = trips.filter((t) => t.id !== tripId);
      setTrips(nextTrips);
      syncLocalState({ trips: nextTrips });
    },
    [supabase, trips, fetchFromSupabase, syncLocalState]
  );

  const seedDemoQueue = useCallback(async () => {
    const base = Date.now();
    const samples = [
      { driverName: "Carlos Eduardo", fleet: "Frota 3012", harvestFront: "Frente 01 - Norte", weightTons: 48.5, notes: "Rodotrem", offsetMin: 14 },
      { driverName: "Marcos Vinícius", fleet: "Frota 3045", harvestFront: "Frente 02 - Sul", weightTons: 39.2, notes: "Bitrem", offsetMin: 9 },
      { driverName: "Rafael Oliveira", fleet: "Frota 2988", harvestFront: "Frente 03 - Leste", weightTons: 51.0, notes: "Rodotrem", offsetMin: 4 },
    ];

    if (supabase) {
      await supabase.from("yard_trips").insert(
        samples.map((s) => ({
          driver_name: s.driverName,
          fleet: s.fleet,
          harvest_front: s.harvestFront,
          weight_tons: s.weightTons,
          notes: s.notes,
          status: "queued",
          arrived_at: new Date(base - s.offsetMin * 60000).toISOString(),
        }))
      );
      await fetchFromSupabase();
      return;
    }

    const added: YardTrip[] = samples.map((s, idx) => ({
      id: `demo-${base}-${idx}`,
      driverId: null,
      driverName: s.driverName,
      fleet: s.fleet,
      harvestFront: s.harvestFront,
      weightTons: s.weightTons,
      notes: s.notes,
      status: "queued",
      arrivedAt: new Date(base - s.offsetMin * 60000).toISOString(),
      unloadingStartedAt: null,
      unloadingFinishedAt: null,
      durationMs: null,
    }));
    const nextTrips = [...trips, ...added];
    setTrips(nextTrips);
    syncLocalState({ trips: nextTrips });
  }, [supabase, trips, fetchFromSupabase, syncLocalState]);

  // --- Analysis Queue ---
  const addToAnalysisQueue = useCallback(
    async (fleet: string, analysesCount: number) => {
      const count = Math.min(5, Math.max(1, analysesCount));
      const nowIso = new Date().toISOString();
      if (supabase) {
        await supabase.from("analysis_queue").insert({
          fleet,
          analyses_count: count,
          status: "queued",
          added_at: nowIso,
        });
        await fetchFromSupabase();
        return;
      }

      const item: AnalysisItem = {
        id: `an-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        fleet,
        analysesCount: count,
        status: "queued",
        addedAt: nowIso,
        pickedAt: null,
      };
      const next = [...analysis, item];
      setAnalysis(next);
      syncLocalState({ analysis: next });
    },
    [supabase, analysis, fetchFromSupabase, syncLocalState]
  );

  const pickForAnalysis = useCallback(
    async (id: string) => {
      if (activeAnalysis) return;
      const nowIso = new Date().toISOString();
      if (supabase) {
        await supabase
          .from("analysis_queue")
          .update({ status: "active", picked_at: nowIso })
          .eq("id", id);
        await fetchFromSupabase();
        return;
      }
      const next = analysis.map((a) =>
        a.id === id ? { ...a, status: "active" as const, pickedAt: nowIso } : a
      );
      setAnalysis(next);
      syncLocalState({ analysis: next });
    },
    [activeAnalysis, supabase, analysis, fetchFromSupabase, syncLocalState]
  );

  const finishAnalysis = useCallback(async () => {
    if (!activeAnalysis) return;
    if (supabase) {
      await supabase
        .from("analysis_queue")
        .update({ status: "completed", completed_at: new Date().toISOString() })
        .eq("id", activeAnalysis.id);
      await fetchFromSupabase();
      return;
    }
    const next = analysis.filter((a) => a.id !== activeAnalysis.id);
    setAnalysis(next);
    syncLocalState({ analysis: next });
  }, [activeAnalysis, supabase, analysis, fetchFromSupabase, syncLocalState]);

  const removeFromAnalysis = useCallback(
    async (id: string) => {
      if (supabase) {
        await supabase.from("analysis_queue").delete().eq("id", id);
        await fetchFromSupabase();
        return;
      }
      const next = analysis.filter((a) => a.id !== id);
      setAnalysis(next);
      syncLocalState({ analysis: next });
    },
    [supabase, analysis, fetchFromSupabase, syncLocalState]
  );

  const removeDriverAccount = useCallback(
    async (id: string) => {
      if (supabase) {
        await supabase.from("profiles").delete().eq("id", id);
        await fetchFromSupabase();
        return;
      }
      const nextDrivers = drivers.filter((d) => d.id !== id);
      setDrivers(nextDrivers);
      syncLocalState({ drivers: nextDrivers });
    },
    [supabase, drivers, fetchFromSupabase, syncLocalState]
  );

  const toggleSound = () => {
    const next = !soundEnabled;
    setSoundEnabled(next);
    syncLocalState({ soundEnabled: next });
  };

  const toggleVibration = () => {
    const next = !vibrationEnabled;
    setVibrationEnabled(next);
    syncLocalState({ vibrationEnabled: next });
  };

  const updatePreAlertMinutes = (mins: number) => {
    setPreAlertMinutes(mins);
    syncLocalState({ preAlertMinutes: mins });
  };

  return {
    mounted,
    isSupabaseConfigured,
    now,
    session,
    drivers,
    trips,
    queue,
    activeUnloading,
    completedHistory,
    analysisQueue,
    activeAnalysis,
    soundEnabled,
    vibrationEnabled,
    preAlertMinutes,
    alertBanner,
    dismissAlert: () => setAlertBanner(null),
    registerDriver,
    loginDriver,
    updateDriverFleet,
    loginOwner,
    setOwnerFleetFilter,
    loginManager,
    logout,
    addTruckToQueue,
    startUnloading,
    finishUnloading,
    removeTrip,
    seedDemoQueue,
    addToAnalysisQueue,
    pickForAnalysis,
    finishAnalysis,
    removeFromAnalysis,
    removeDriverAccount,
    toggleSound,
    toggleVibration,
    updatePreAlertMinutes,
    triggerNextAlert,
  };
}
