import type { DashboardPayload, PipelineSettings } from "@ai-content-factory/shared";

export interface ProviderKeySummary {
  id: number;
  provider: string;
  label: string;
  createdAt: string;
  updatedAt: string;
}

const baseUrl = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:4000/api";

export const apiRoute = (pathname: string) => `${baseUrl}${pathname}`;

export const mediaRoute = (filePath?: string) => {
  if (!filePath) {
    return undefined;
  }

  const normalized = filePath.split(/[/\\]/).pop();
  if (!normalized) {
    return undefined;
  }

  return baseUrl.replace(/\/api$/, "") + `/media/output/${normalized}`;
};

const request = async <T>(pathname: string, init?: RequestInit): Promise<T> => {
  const response = await fetch(apiRoute(pathname), {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {})
    },
    cache: "no-store"
  });

  if (!response.ok) {
    const payload = (await response.json().catch(() => null)) as { error?: string } | null;
    throw new Error(payload?.error ?? `Request failed with ${response.status}`);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return response.json() as Promise<T>;
};

export const dashboardApi = {
  getDashboard: () => request<DashboardPayload>("/dashboard"),
  getProviderKeys: () => request<ProviderKeySummary[]>("/provider-keys"),
  getPipelineStatus: () => request<{ running: boolean }>("/pipeline/status"),
  updateSettings: (payload: Partial<PipelineSettings>) =>
    request<PipelineSettings>("/settings", {
      method: "PATCH",
      body: JSON.stringify(payload)
    }),
  triggerPipeline: () =>
    request<{ started: boolean; running: boolean }>("/pipeline/trigger", {
      method: "POST"
    }),
  addProviderKey: (payload: { provider: string; label?: string; key: string }) =>
    request<ProviderKeySummary>("/provider-keys", {
      method: "POST",
      body: JSON.stringify(payload)
    }),
  deleteProviderKey: (id: number) =>
    request<void>(`/provider-keys/${id}`, {
      method: "DELETE"
    })
};
