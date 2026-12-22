import type {
  CollectedVideo,
  DownloadJob,
  DownloaderSettings,
  FontAsset,
  FontFacets,
  FontSearchResponse,
  Motion,
  MotionFacets,
  MotionSearchResponse,
  Overview,
  ReferenceFrame,
  SoundAsset,
  SoundFacets,
  SoundSearchResponse,
  StyleDetail,
  StyleFacets,
  StyleSearchResponse,
  SyncState,
  Work,
} from "./types";

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers);
  if (init?.body && !(init.body instanceof FormData)) headers.set("Content-Type", "application/json");
  headers.set("X-PMH-Actor", "user");
  const response = await fetch(path, { ...init, headers });
  if (!response.ok) {
    let detail = `请求失败 (${response.status})`;
    try {
      const payload = await response.json();
      if (payload?.detail) detail = typeof payload.detail === "string" ? payload.detail : JSON.stringify(payload.detail);
    } catch {
      // Keep default message.
    }
    throw new Error(detail);
  }
  return (await response.json()) as T;
}

function queryString(params: Record<string, string | number | undefined | null>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== "") search.set(key, String(value));
  }
  const text = search.toString();
  return text ? `?${text}` : "";
}

export const api = {
  overview: () => request<Overview>("/api/overview"),
  health: () => request<Record<string, unknown>>("/api/health"),
  motions: {
    search: (params: {
      q?: string;
      source?: string;
      category?: string;
      status?: string;
      vibe?: string;
      limit?: number;
      offset?: number;
    }) => request<MotionSearchResponse>(`/api/motions${queryString(params)}`),
    facets: () => request<MotionFacets>("/api/motions/facets"),
    detail: (id: string) => request<Motion>(`/api/motions/${encodeURIComponent(id)}?include_adoption=true`),
    adopt: (id: string) => request<Motion>(`/api/motions/${encodeURIComponent(id)}/adopt`, { method: "POST", body: "{}" }),
    unadopt: (id: string) => request<Motion>(`/api/motions/${encodeURIComponent(id)}/adopt`, { method: "DELETE" }),
    triggerSync: () => request<{ started: boolean; sync: SyncState }>("/api/motions/sync", { method: "POST", body: "{}" }),
    syncStatus: () => request<SyncState>("/api/motions/sync/status"),
  },
  collected: {
    list: (params: { q?: string; platform?: string; limit?: number; offset?: number }) =>
      request<{ items: CollectedVideo[]; total: number }>(`/api/collected${queryString(params)}`),
    detail: (id: number) => request<CollectedVideo>(`/api/collected/${id}`),
    download: (text: string) =>
      request<{ jobs: DownloadJob[]; count: number }>("/api/collected/download", {
        method: "POST",
        body: JSON.stringify({ text }),
      }),
    jobs: () => request<{ items: DownloadJob[] }>("/api/collected/jobs"),
    retry: (jobId: string) => request<{ ok: boolean }>(`/api/collected/jobs/${jobId}/retry`, { method: "POST", body: "{}" }),
    update: (id: number, payload: { title?: string; tags?: string[]; notes?: string }) =>
      request<CollectedVideo>(`/api/collected/${id}`, { method: "PATCH", body: JSON.stringify(payload) }),
    delete: (id: number) => request<{ ok: boolean }>(`/api/collected/${id}`, { method: "DELETE" }),
    frames: (id: number, count = 6, timestamps?: number[]) =>
      request<{ videoId: number; frames: ReferenceFrame[]; video: CollectedVideo }>(`/api/collected/${id}/frames`, {
        method: "POST",
        body: JSON.stringify({ count, timestamps }),
      }),
    settings: () => request<DownloaderSettings>("/api/settings/downloader"),
    saveSettings: (payload: { cookieMode: string; browser: string; cookieText?: string }) =>
      request<DownloaderSettings>("/api/settings/downloader", { method: "PUT", body: JSON.stringify(payload) }),
  },
  works: {
    list: (q = "") => request<{ items: Work[]; total: number }>(`/api/works${queryString({ q })}`),
    detail: (id: number) => request<Work>(`/api/works/${id}`),
    upload: (form: FormData) => request<Work>("/api/works", { method: "POST", body: form }),
    update: (id: number, payload: { title?: string; description?: string; tags?: string[] }) =>
      request<Work>(`/api/works/${id}`, { method: "PATCH", body: JSON.stringify(payload) }),
    delete: (id: number) => request<{ ok: boolean }>(`/api/works/${id}`, { method: "DELETE" }),
  },
  styles: {
    search: (params: { q?: string; group?: string; category?: string; limit?: number; offset?: number }) =>
      request<StyleSearchResponse>(`/api/styles${queryString(params)}`),
    facets: () => request<StyleFacets>("/api/styles/facets"),
    detail: (id: string) => request<StyleDetail>(`/api/styles/${encodeURIComponent(id)}`),
  },
  fonts: {
    search: (params: { q?: string; kind?: string; limit?: number; offset?: number }) =>
      request<FontSearchResponse>(`/api/fonts${queryString(params)}`),
    facets: () => request<FontFacets>("/api/fonts/facets"),
    detail: (id: string) => request<FontAsset>(`/api/fonts/${encodeURIComponent(id)}`),
  },
  sounds: {
    search: (params: { q?: string; scope?: string; origin?: string; category?: string; limit?: number; offset?: number }) =>
      request<SoundSearchResponse>(`/api/sounds${queryString(params)}`),
    facets: () => request<SoundFacets>("/api/sounds/facets"),
    detail: (id: string) => request<SoundAsset>(`/api/sounds/${encodeURIComponent(id)}`),
  },
};

export function notifyDataChanged(): void {
  window.dispatchEvent(new CustomEvent("pmh:data-changed"));
}
