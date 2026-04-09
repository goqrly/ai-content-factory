"use client";

import clsx from "clsx";
import type { DashboardPayload, PipelineOutput, PipelineSettings } from "@ai-content-factory/shared";
import { Activity, Bot, FolderKanban, KeyRound, Play, RefreshCw, ShieldCheck, Sparkles, TriangleAlert, Video } from "lucide-react";
import type { ComponentType, FormEvent } from "react";
import { useDeferredValue, useEffect, useEffectEvent, useState, useTransition } from "react";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

import { dashboardApi, mediaRoute, type ProviderKeySummary } from "../lib/api";

type ProviderOption = "openai" | "gemini" | "elevenlabs" | "pexels";

const sectionClassName = "glass-panel rounded-[28px] border border-white/10";

const formatDateTime = (value?: string) => {
  if (!value) {
    return "Not available";
  }

  return new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium",
    timeStyle: "short"
  }).format(new Date(value));
};

const StatCard = ({
  title,
  value,
  subtitle,
  icon: Icon
}: {
  title: string;
  value: string | number;
  subtitle: string;
  icon: ComponentType<{ className?: string }>;
}) => (
  <div className={`${sectionClassName} grid-pattern overflow-hidden p-5`}>
    <div className="flex items-start justify-between">
      <div>
        <p className="text-sm uppercase tracking-[0.24em] text-slate-400">{title}</p>
        <p className="section-title mt-3 text-4xl font-bold text-white">{value}</p>
        <p className="mt-2 text-sm text-slate-300">{subtitle}</p>
      </div>
      <div className="rounded-2xl border border-white/10 bg-white/6 p-3 text-amber-200">
        <Icon className="h-6 w-6" />
      </div>
    </div>
  </div>
);

const ToggleRow = ({
  label,
  description,
  checked,
  onChange
}: {
  label: string;
  description: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}) => (
  <button
    type="button"
    onClick={() => onChange(!checked)}
    className="flex w-full items-center justify-between rounded-2xl border border-white/10 bg-white/5 px-4 py-4 text-left transition hover:bg-white/10"
  >
    <div>
      <p className="font-semibold text-white">{label}</p>
      <p className="mt-1 text-sm text-slate-300">{description}</p>
    </div>
    <div
      className={clsx(
        "relative h-7 w-[52px] rounded-full border transition",
        checked ? "border-emerald-400/70 bg-emerald-400/25" : "border-white/10 bg-slate-800"
      )}
    >
      <span
        className={clsx(
          "absolute top-0.5 h-6 w-6 rounded-full bg-white shadow-lg transition",
          checked ? "left-[24px]" : "left-0.5"
        )}
      />
    </div>
  </button>
);

const RunCard = ({ run }: { run: PipelineOutput }) => {
  const thumbnailUrl = mediaRoute(run.thumbnailPath);
  const videoUrl = mediaRoute(run.videoPath);
  const audioUrl = mediaRoute(run.audioPath);

  return (
    <div className="rounded-3xl border border-white/10 bg-white/5 p-4">
      <div className="flex flex-col gap-4 lg:flex-row">
        <div className="h-38 w-full overflow-hidden rounded-2xl bg-slate-900 lg:w-60">
          {thumbnailUrl ? (
            <img src={thumbnailUrl} alt={run.topic.title} className="h-full w-full object-cover" />
          ) : (
            <div className="flex h-full items-center justify-center text-sm text-slate-500">No thumbnail yet</div>
          )}
        </div>
        <div className="flex-1">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="section-title text-2xl font-semibold text-white">{run.topic.title}</p>
              <p className="mt-1 text-sm text-slate-300">{run.topic.angle}</p>
            </div>
            <span
              className={clsx(
                "rounded-full px-3 py-1 text-xs font-semibold uppercase tracking-[0.2em]",
                run.status === "success"
                  ? "bg-emerald-400/15 text-emerald-200"
                  : run.status === "partial"
                    ? "bg-amber-400/15 text-amber-100"
                    : "bg-rose-400/15 text-rose-100"
              )}
            >
              {run.status}
            </span>
          </div>
          <p className="mt-3 max-w-3xl text-sm leading-6 text-slate-300">{run.script.summary}</p>
          <div className="mt-4 flex flex-wrap gap-2 text-sm">
            {run.driveLink ? (
              <a className="rounded-full bg-sky-400/15 px-3 py-1 text-sky-100" href={run.driveLink} target="_blank" rel="noreferrer">
                Drive
              </a>
            ) : null}
            {run.youtubeUrl ? (
              <a className="rounded-full bg-rose-400/15 px-3 py-1 text-rose-100" href={run.youtubeUrl} target="_blank" rel="noreferrer">
                YouTube
              </a>
            ) : null}
            {videoUrl ? (
              <a className="rounded-full bg-emerald-400/15 px-3 py-1 text-emerald-100" href={videoUrl} target="_blank" rel="noreferrer">
                Preview video
              </a>
            ) : null}
            {audioUrl ? (
              <a className="rounded-full bg-white/10 px-3 py-1 text-white" href={audioUrl} target="_blank" rel="noreferrer">
                Audio
              </a>
            ) : null}
          </div>
          <p className="mt-4 text-xs uppercase tracking-[0.2em] text-slate-500">{formatDateTime(run.createdAt)}</p>
        </div>
      </div>
    </div>
  );
};

export function DashboardShell() {
  const [dashboard, setDashboard] = useState<DashboardPayload | null>(null);
  const [providerKeys, setProviderKeys] = useState<ProviderKeySummary[]>([]);
  const [running, setRunning] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [logFilter, setLogFilter] = useState("");
  const [provider, setProvider] = useState<ProviderOption>("openai");
  const [label, setLabel] = useState("");
  const [apiKey, setApiKey] = useState("");
  const [isPending, startTransition] = useTransition();

  const deferredLogFilter = useDeferredValue(logFilter);

  const refreshDashboard = useEffectEvent(async () => {
    try {
      const [dashboardPayload, keyPayload, statusPayload] = await Promise.all([
        dashboardApi.getDashboard(),
        dashboardApi.getProviderKeys(),
        dashboardApi.getPipelineStatus()
      ]);
      setDashboard(dashboardPayload);
      setProviderKeys(keyPayload);
      setRunning(statusPayload.running);
      setError(null);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Failed to load dashboard");
    } finally {
      setLoading(false);
    }
  });

  useEffect(() => {
    void refreshDashboard();
    const timer = window.setInterval(() => {
      void refreshDashboard();
    }, 30_000);

    return () => window.clearInterval(timer);
  }, [refreshDashboard]);

  const filteredLogs = !dashboard
    ? []
    : !deferredLogFilter.trim()
      ? dashboard.logs
      : dashboard.logs.filter((entry) => {
          const query = deferredLogFilter.toLowerCase();
          return (
            entry.message.toLowerCase().includes(query) ||
            entry.stage.toLowerCase().includes(query) ||
            entry.level.toLowerCase().includes(query)
          );
        });

  const updateSettings = (next: Partial<PipelineSettings>) => {
    if (!dashboard) {
      return;
    }

    const optimistic = {
      ...dashboard,
      settings: {
        ...dashboard.settings,
        ...next
      }
    };

    setDashboard(optimistic);
    startTransition(async () => {
      try {
        await dashboardApi.updateSettings(next);
        await refreshDashboard();
      } catch (requestError) {
        setError(requestError instanceof Error ? requestError.message : "Failed to update settings");
        await refreshDashboard();
      }
    });
  };

  const triggerPipeline = () => {
    startTransition(async () => {
      try {
        setRunning(true);
        await dashboardApi.triggerPipeline();
        await refreshDashboard();
      } catch (requestError) {
        setError(requestError instanceof Error ? requestError.message : "Failed to trigger pipeline");
        setRunning(false);
      }
    });
  };

  const submitKey = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    startTransition(async () => {
      try {
        await dashboardApi.addProviderKey({ provider, key: apiKey, label: label || undefined });
        setApiKey("");
        setLabel("");
        await refreshDashboard();
      } catch (requestError) {
        setError(requestError instanceof Error ? requestError.message : "Failed to save API key");
      }
    });
  };

  const removeKey = (id: number) => {
    startTransition(async () => {
      try {
        await dashboardApi.deleteProviderKey(id);
        await refreshDashboard();
      } catch (requestError) {
        setError(requestError instanceof Error ? requestError.message : "Failed to remove API key");
      }
    });
  };

  if (loading && !dashboard) {
    return <main className="flex min-h-screen items-center justify-center text-slate-200">Loading AI Content Factory...</main>;
  }

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-[1500px] flex-col gap-6 px-5 py-6 md:px-8 lg:px-10">
      <section className={`${sectionClassName} relative overflow-hidden rounded-[36px] p-6 md:p-8`}>
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(98,208,255,0.16),transparent_28%),radial-gradient(circle_at_bottom_left,rgba(246,200,95,0.18),transparent_30%)]" />
        <div className="relative flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-3xl">
            <p className="text-sm uppercase tracking-[0.3em] text-amber-200">Operations Dashboard</p>
            <h1 className="section-title mt-3 text-4xl font-bold text-white md:text-6xl">AI Content Factory</h1>
            <p className="mt-4 max-w-2xl text-lg leading-8 text-slate-200">
              Fully automated ideation, scripting, narration, asset gathering, rendering, thumbnail generation, storage,
              and optional YouTube scheduling in one control room.
            </p>
          </div>
          <div className="flex flex-col gap-3 sm:flex-row">
            <button
              type="button"
              onClick={triggerPipeline}
              disabled={isPending || running}
              className="inline-flex items-center justify-center gap-2 rounded-2xl bg-amber-300 px-5 py-3 font-semibold text-slate-950 transition hover:bg-amber-200 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <Play className="h-4 w-4" />
              {running ? "Pipeline Running" : "Manual Trigger"}
            </button>
            <button
              type="button"
              onClick={() => {
                startTransition(async () => {
                  await refreshDashboard();
                });
              }}
              className="inline-flex items-center justify-center gap-2 rounded-2xl border border-white/10 bg-white/6 px-5 py-3 font-semibold text-white transition hover:bg-white/10"
            >
              <RefreshCw className={clsx("h-4 w-4", isPending && "animate-spin")} />
              Refresh
            </button>
          </div>
        </div>
        <div className="relative mt-6 flex flex-wrap items-center gap-3 text-sm">
          <span className={clsx("rounded-full px-3 py-1 font-semibold", running ? "bg-amber-400/15 text-amber-100" : "bg-emerald-400/15 text-emerald-100")}>
            {running ? "Pipeline active" : "Pipeline idle"}
          </span>
          <span className="rounded-full bg-white/6 px-3 py-1 text-slate-200">
            {dashboard?.settings.enableVideoRendering ? "Video rendering enabled" : "Voice-only mode enabled"}
          </span>
          <span className="rounded-full bg-white/6 px-3 py-1 text-slate-200">
            {dashboard?.settings.enableYouTubeUpload ? "YouTube upload enabled" : "YouTube upload disabled"}
          </span>
          {error ? <span className="rounded-full bg-rose-400/15 px-3 py-1 text-rose-100">{error}</span> : null}
        </div>
      </section>

      <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <StatCard title="Videos Generated" value={dashboard?.totals.videosGenerated ?? 0} subtitle="Rendered MP4 outputs in tracked history" icon={Video} />
        <StatCard title="Successful Runs" value={dashboard?.totals.successfulRuns ?? 0} subtitle="Runs that completed the intended pipeline" icon={ShieldCheck} />
        <StatCard title="Failed Runs" value={dashboard?.totals.failedRuns ?? 0} subtitle="Runs that need investigation or key rotation" icon={TriangleAlert} />
        <StatCard
          title="Managed Keys"
          value={providerKeys.length}
          subtitle={`${Object.keys(dashboard?.providerKeyCounts ?? {}).length} providers actively configured`}
          icon={KeyRound}
        />
      </section>

      <section className="grid gap-6 xl:grid-cols-[1.5fr_1fr]">
        <div className={`${sectionClassName} rounded-[30px] p-6`}>
          <div className="flex items-center justify-between">
            <div>
              <p className="section-title text-2xl font-semibold text-white">Throughput</p>
              <p className="mt-1 text-sm text-slate-300">Video generation trend over the last 14 days.</p>
            </div>
            <Activity className="h-5 w-5 text-sky-200" />
          </div>
          <div className="mt-6 h-72">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={dashboard?.videosPerDay ?? []}>
                <defs>
                  <linearGradient id="throughput" x1="0" x2="0" y1="0" y2="1">
                    <stop offset="0%" stopColor="#62d0ff" stopOpacity={0.55} />
                    <stop offset="100%" stopColor="#62d0ff" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="rgba(148,163,184,0.12)" vertical={false} />
                <XAxis dataKey="date" tick={{ fill: "#cbd5e1", fontSize: 12 }} tickLine={false} axisLine={false} />
                <YAxis tick={{ fill: "#cbd5e1", fontSize: 12 }} tickLine={false} axisLine={false} allowDecimals={false} />
                <Tooltip contentStyle={{ background: "#081120", border: "1px solid rgba(148,163,184,0.18)", borderRadius: 18 }} />
                <Area type="monotone" dataKey="count" stroke="#62d0ff" strokeWidth={3} fill="url(#throughput)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className={`${sectionClassName} rounded-[30px] p-6`}>
          <div className="flex items-center justify-between">
            <div>
              <p className="section-title text-2xl font-semibold text-white">Automation Toggles</p>
              <p className="mt-1 text-sm text-slate-300">Change behavior without touching source code.</p>
            </div>
            <Bot className="h-5 w-5 text-amber-200" />
          </div>
          <div className="mt-6 space-y-4">
            <ToggleRow
              label="YouTube upload"
              description="Publish rendered videos to YouTube with scheduled release when OAuth credentials exist."
              checked={Boolean(dashboard?.settings.enableYouTubeUpload)}
              onChange={(value) => updateSettings({ enableYouTubeUpload: value })}
            />
            <ToggleRow
              label="Video rendering"
              description="Disable this to keep the pipeline in voice-only mode while still generating scripts, audio, and metadata."
              checked={Boolean(dashboard?.settings.enableVideoRendering)}
              onChange={(value) => updateSettings({ enableVideoRendering: value })}
            />
          </div>
        </div>
      </section>

      <section className="grid gap-6 xl:grid-cols-[1.2fr_0.8fr]">
        <div className={`${sectionClassName} rounded-[30px] p-6`}>
          <div className="flex items-center justify-between">
            <div>
              <p className="section-title text-2xl font-semibold text-white">Recent Runs</p>
              <p className="mt-1 text-sm text-slate-300">Latest outputs, storage links, and publish state.</p>
            </div>
            <FolderKanban className="h-5 w-5 text-sky-200" />
          </div>
          <div className="mt-6 space-y-4">
            {dashboard?.runs.length ? dashboard.runs.map((run) => <RunCard key={run.runId} run={run} />) : <p className="text-slate-400">No runs yet.</p>}
          </div>
        </div>

        <div className="space-y-6">
          <div className={`${sectionClassName} rounded-[30px] p-6`}>
            <div className="flex items-center justify-between">
              <div>
                <p className="section-title text-2xl font-semibold text-white">API Usage</p>
                <p className="mt-1 text-sm text-slate-300">Request volume and failure count per provider.</p>
              </div>
              <Sparkles className="h-5 w-5 text-amber-200" />
            </div>
            <div className="mt-5 space-y-3">
              {dashboard?.usage.length ? (
                dashboard.usage.map((usage) => (
                  <div key={usage.provider} className="rounded-2xl border border-white/10 bg-white/5 px-4 py-3">
                    <div className="flex items-center justify-between">
                      <p className="font-semibold text-white">{usage.provider}</p>
                      <p className="text-xs uppercase tracking-[0.2em] text-slate-400">{usage.requestCount} calls</p>
                    </div>
                    <p className="mt-2 text-sm text-slate-300">Failures: {usage.failureCount} • Last used: {formatDateTime(usage.lastUsedAt)}</p>
                  </div>
                ))
              ) : (
                <p className="text-slate-400">Usage metrics will appear after the first live run.</p>
              )}
            </div>
          </div>

          <div className={`${sectionClassName} rounded-[30px] p-6`}>
            <div className="flex items-center justify-between">
              <div>
                <p className="section-title text-2xl font-semibold text-white">API Key Manager</p>
                <p className="mt-1 text-sm text-slate-300">Store rotatable provider keys in the encrypted local vault.</p>
              </div>
              <KeyRound className="h-5 w-5 text-sky-200" />
            </div>
            <form className="mt-5 space-y-3" onSubmit={submitKey}>
              <div className="grid gap-3 md:grid-cols-2">
                <select
                  value={provider}
                  onChange={(event) => setProvider(event.target.value as ProviderOption)}
                  className="rounded-2xl border border-white/10 bg-slate-950/60 px-4 py-3 text-white outline-none"
                >
                  <option value="openai">OpenAI</option>
                  <option value="gemini">Gemini</option>
                  <option value="elevenlabs">ElevenLabs</option>
                  <option value="pexels">Pexels</option>
                </select>
                <input
                  value={label}
                  onChange={(event) => setLabel(event.target.value)}
                  placeholder="Optional label"
                  className="rounded-2xl border border-white/10 bg-slate-950/60 px-4 py-3 text-white outline-none placeholder:text-slate-500"
                />
              </div>
              <input
                value={apiKey}
                onChange={(event) => setApiKey(event.target.value)}
                placeholder="Provider key or token"
                className="w-full rounded-2xl border border-white/10 bg-slate-950/60 px-4 py-3 text-white outline-none placeholder:text-slate-500"
              />
              <button
                type="submit"
                disabled={!apiKey.trim() || isPending}
                className="inline-flex items-center justify-center rounded-2xl bg-sky-300 px-4 py-3 font-semibold text-slate-950 transition hover:bg-sky-200 disabled:cursor-not-allowed disabled:opacity-60"
              >
                Save key
              </button>
            </form>

            <div className="mt-5 space-y-3">
              {providerKeys.map((entry) => (
                <div key={entry.id} className="flex items-center justify-between rounded-2xl border border-white/10 bg-white/5 px-4 py-3">
                  <div>
                    <p className="font-semibold text-white">{entry.label}</p>
                    <p className="text-sm text-slate-300">
                      {entry.provider} • added {formatDateTime(entry.createdAt)}
                    </p>
                  </div>
                  <button type="button" onClick={() => removeKey(entry.id)} className="rounded-full bg-rose-400/15 px-3 py-1 text-sm text-rose-100">
                    Remove
                  </button>
                </div>
              ))}
              {providerKeys.length === 0 ? <p className="text-slate-400">No managed keys yet. ENV keys still work as fallbacks.</p> : null}
            </div>
          </div>
        </div>
      </section>

      <section className={`${sectionClassName} rounded-[30px] p-6`}>
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <p className="section-title text-2xl font-semibold text-white">Logs Viewer</p>
            <p className="mt-1 text-sm text-slate-300">Structured logs from the pipeline orchestration and provider integrations.</p>
          </div>
          <input
            value={logFilter}
            onChange={(event) => setLogFilter(event.target.value)}
            placeholder="Filter by stage, level, or message"
            className="w-full rounded-2xl border border-white/10 bg-slate-950/60 px-4 py-3 text-white outline-none placeholder:text-slate-500 lg:max-w-sm"
          />
        </div>

        <div className="mt-6 space-y-3">
          {filteredLogs.map((entry) => (
            <div key={entry.id} className="rounded-2xl border border-white/10 bg-slate-950/35 px-4 py-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span
                    className={clsx(
                      "rounded-full px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.18em]",
                      entry.level === "error"
                        ? "bg-rose-400/15 text-rose-100"
                        : entry.level === "warn"
                          ? "bg-amber-400/15 text-amber-100"
                          : "bg-sky-400/15 text-sky-100"
                    )}
                  >
                    {entry.level}
                  </span>
                  <span className="rounded-full bg-white/6 px-2.5 py-1 text-[11px] uppercase tracking-[0.18em] text-slate-300">
                    {entry.stage}
                  </span>
                </div>
                <p className="text-xs uppercase tracking-[0.18em] text-slate-500">{formatDateTime(entry.createdAt)}</p>
              </div>
              <p className="mt-3 text-sm leading-6 text-slate-200">{entry.message}</p>
            </div>
          ))}
          {filteredLogs.length === 0 ? <p className="text-slate-400">No logs match this filter.</p> : null}
        </div>
      </section>
    </main>
  );
}
