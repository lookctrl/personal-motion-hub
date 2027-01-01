import type {
  CollectedVideo,
  BackgroundMusic,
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
  StudioBrief,
  StudioCatalog,
  StudioConversation,
  StudioConversationSummary,
  StudioFinalReview,
  StudioProject,
  StudioProviderCatalog,
  StudioRenderJob,
  WorkspaceProject,
  WorkspaceFile,
  CreationCategory,
  CategoryPrompt,
  VideoSpec,
  ConversationItem,
  VibeBoard,
  VibeFeedback,
  ChatFile,
  ChatCatalog,
  WorkspaceEvent,
  WorkspaceRender,
  WorkspaceSettings,
  CodexConnection,
  StyleDetail,
  StyleFacets,
  StyleSearchResponse,
  SyncState,
  Work,
  PlatformSettings,
  MusicGenerationSettings,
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

function queryString(params: Record<string, string | number | boolean | undefined | null>): string {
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
    auditRuntime: (id: string) =>
      request<Motion>(`/api/motions/${encodeURIComponent(id)}/runtime-audit`, {
        method: "POST",
        body: "{}",
      }),
    smokeRender: (id: string) =>
      request<{
        motion: Motion;
        smoke: {
          durationSeconds?: number | null;
          width?: number | null;
          height?: number | null;
          fps?: number | null;
          filesize?: number | null;
        };
      }>(`/api/motions/${encodeURIComponent(id)}/smoke-render`, {
        method: "POST",
        body: "{}",
      }),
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
    analyze: (id: number) =>
      request<CollectedVideo>(`/api/collected/${id}/analyze`, {
        method: "POST",
        body: "{}",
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
  bgm: {
    list: (params: { q?: string; origin?: string; limit?: number; offset?: number }) =>
      request<{ items: BackgroundMusic[]; total: number; limit: number; offset: number }>(
        `/api/bgm${queryString(params)}`,
      ),
    detail: (id: string) => request<BackgroundMusic>(`/api/bgm/${encodeURIComponent(id)}`),
    upload: (form: FormData) =>
      request<BackgroundMusic>("/api/bgm/upload", { method: "POST", body: form }),
    fromUrl: (payload: {
      url: string;
      title?: string;
      artist?: string;
      tags?: string[];
      notes?: string;
    }) =>
      request<BackgroundMusic>("/api/bgm/url", {
        method: "POST",
        body: JSON.stringify(payload),
      }),
    generate: (payload: {
      confirmedByUser: boolean;
      prompt: string;
      durationSeconds: number;
      title?: string;
      tags?: string[];
    }) =>
      request<BackgroundMusic>("/api/bgm/generate", {
        method: "POST",
        body: JSON.stringify(payload),
      }),
    update: (
      id: string,
      payload: {
        title?: string;
        artist?: string;
          tags?: string[];
        notes?: string;
      },
    ) =>
      request<BackgroundMusic>(`/api/bgm/${encodeURIComponent(id)}`, {
        method: "PATCH",
        body: JSON.stringify(payload),
      }),
    analyze: (id: string) =>
      request<BackgroundMusic>(`/api/bgm/${encodeURIComponent(id)}/analyze`, {
        method: "POST",
      }),
    delete: (id: string) =>
      request<{ ok: boolean }>(`/api/bgm/${encodeURIComponent(id)}`, { method: "DELETE" }),
  },
  settings: {
    get: () => request<PlatformSettings>("/api/settings"),
    saveMusicGeneration: (payload: {
      endpoint: string;
      model: string;
      apiKey: string;
      timeoutSeconds: number;
    }) =>
      request<MusicGenerationSettings>("/api/settings/music-generation", {
        method: "PUT",
        body: JSON.stringify(payload),
      }),
  },
  studio: {
    catalog: () => request<StudioCatalog>("/api/studio/catalog"),
    providers: () => request<StudioProviderCatalog>("/api/studio/providers"),
    conversations: () =>
      request<{ items: StudioConversationSummary[] }>("/api/studio/conversations"),
    conversation: (id: string) =>
      request<StudioConversation>(`/api/studio/conversations/${encodeURIComponent(id)}`),
    createConversation: (payload: { providerId: string; modelId: string; title?: string }) =>
      request<StudioConversation>("/api/studio/conversations", {
        method: "POST",
        body: JSON.stringify(payload),
      }),
    startTurn: (
      conversationId: string,
      payload: { message: string; providerId: string; modelId: string },
    ) =>
      request<{ turn: StudioConversation["turns"][number]; conversation: StudioConversation }>(
        `/api/studio/conversations/${encodeURIComponent(conversationId)}/turns`,
        { method: "POST", body: JSON.stringify(payload) },
      ),
    cancelTurn: (conversationId: string, turnId: string) =>
      request<StudioConversation>(
        `/api/studio/conversations/${encodeURIComponent(conversationId)}/turns/${encodeURIComponent(turnId)}/cancel`,
        { method: "POST", body: "{}" },
      ),
    materializeTurn: (conversationId: string, turnId: string) =>
      request<{ project: StudioProject; conversation: StudioConversation }>(
        `/api/studio/conversations/${encodeURIComponent(conversationId)}/turns/${encodeURIComponent(turnId)}/materialize`,
        { method: "POST", body: "{}" },
      ),
    projects: () => request<{ items: StudioProject[]; total: number }>("/api/studio/projects"),
    detail: (id: string) => request<StudioProject>(`/api/studio/projects/${encodeURIComponent(id)}`),
    create: (brief: StudioBrief) =>
      request<StudioProject>("/api/studio/projects", { method: "POST", body: JSON.stringify(brief) }),
    update: (id: string, brief: StudioBrief) =>
      request<StudioProject>(`/api/studio/projects/${encodeURIComponent(id)}`, {
        method: "PUT",
        body: JSON.stringify(brief),
      }),
    uploadOutput: (id: string, form: FormData) =>
      request<StudioProject>(`/api/studio/projects/${encodeURIComponent(id)}/outputs`, {
        method: "POST",
        body: form,
      }),
    startRender: (id: string) =>
      request<StudioRenderJob>(`/api/studio/projects/${encodeURIComponent(id)}/render`, {
        method: "POST",
        body: "{}",
      }),
    renderStatus: (id: string) =>
      request<StudioRenderJob>(`/api/studio/projects/${encodeURIComponent(id)}/render`),
    cancelRender: (id: string) =>
      request<StudioRenderJob>(
        `/api/studio/projects/${encodeURIComponent(id)}/render/cancel`,
        {
          method: "POST",
          body: "{}",
        },
      ),
    approve: (
      id: string,
      payload: {
        confirmedByUser: boolean;
        title: string;
        description: string;
        tags: string[];
      },
    ) =>
      request<{
        review: StudioFinalReview;
        work: Work;
        project: StudioProject;
        idempotent: boolean;
      }>(`/api/studio/projects/${encodeURIComponent(id)}/approve`, {
        method: "POST",
        body: JSON.stringify(payload),
      }),
    delete: (id: string) =>
      request<{ ok: boolean }>(`/api/studio/projects/${encodeURIComponent(id)}`, { method: "DELETE" }),
  },
  workspaces: {
    categories: () => request<{ items: CreationCategory[] }>("/api/workspaces/categories"),
    category: (id: string, version?: number) =>
      request<CategoryPrompt>("/api/workspaces/categories/" + encodeURIComponent(id) + queryString({ version })),
    createCategory: (payload: { name: string; prompt: string }) =>
      request<CategoryPrompt>("/api/workspaces/categories", { method: "POST", body: JSON.stringify(payload) }),
    updateCategory: (id: string, payload: {
      version: number; name?: string; prompt?: string; reset?: boolean; archived?: boolean;
    }) => request<CategoryPrompt>("/api/workspaces/categories/" + encodeURIComponent(id), {
      method: "PATCH", body: JSON.stringify(payload),
    }),
    deleteCategory: (id: string) =>
      request<{ ok: boolean }>("/api/workspaces/categories/" + encodeURIComponent(id), { method: "DELETE" }),
    list: () => request<{ items: WorkspaceProject[]; total: number }>("/api/workspaces"),
    history: (q = "", offset = 0, limit = 30, archived?: boolean) =>
      request<{ items: ConversationItem[]; total: number }>(
        "/api/workspaces/history" + queryString({ q, offset, limit, archived }),
      ),
    detail: (id: string) => request<WorkspaceProject>(`/api/workspaces/${encodeURIComponent(id)}`),
    storyboard: (id: string, revision: string) =>
      request<VibeBoard>(`/api/workspaces/${encodeURIComponent(id)}/storyboard` + queryString({ revision }), {cache: "no-store"}),
    recheck: (id: string, revision: string) =>
      request<{ok: boolean}>(`/api/workspaces/${encodeURIComponent(id)}/storyboard/check` + queryString({revision}), {method:"POST"}),
    feedback: (id: string, payload: VibeFeedback) =>
      request<{items: VibeFeedback[]}>(`/api/workspaces/${encodeURIComponent(id)}/storyboard/feedback`,
        {method:"PUT",body:JSON.stringify(payload)}),
    files: (id: string, signal?: AbortSignal) =>
      request<{ items: WorkspaceFile[] }>(`/api/workspaces/${encodeURIComponent(id)}/files`, {
        signal, cache: "no-store",
      }),
    fileUrl: (id: string, path: string) =>
      `/api/workspaces/${encodeURIComponent(id)}/file` + queryString({ path }),
    fileText: (id: string, path: string, signal: AbortSignal) =>
      request<{ text: string; truncated: boolean }>(
        `/api/workspaces/${encodeURIComponent(id)}/file` + queryString({ path, text: "true" }),
        { signal, cache: "no-store" },
      ),
    create: (payload: Partial<VideoSpec> & {
      categoryId?: string;
      title?: string;
      prompt: string;
      permission?: string;
      modelId?: string;
      reference?: { videoId?: number | null; url?: string; filePath?: string } | null;
    }) =>
      request<WorkspaceProject>("/api/workspaces", { method: "POST", body: JSON.stringify(payload) }),
    update: (id: string, payload: { title?: string; permission?: string; modelId?: string; videoSpec?: VideoSpec; categoryId?: string; archived?: boolean }) =>
      request<WorkspaceProject>(`/api/workspaces/${encodeURIComponent(id)}`, {
        method: "PATCH",
        body: JSON.stringify(payload),
      }),
    delete: (id: string) =>
      request<{ ok: boolean }>(`/api/workspaces/${encodeURIComponent(id)}`, { method: "DELETE" }),
    startTurn: (
      id: string,
      payload: {
        message: string;
        permission?: string;
        modelId?: string;
        attachments?: Record<string, unknown>;
        dispatch?: "start" | "steer" | "queue" | "recover";
        sampleRevision?: string;
        turnId?: string;
      },
    ) =>
      request<WorkspaceProject>(`/api/workspaces/${encodeURIComponent(id)}/turns`, {
        method: "POST",
        body: JSON.stringify(payload),
      }),
    cancelTurn: (id: string, turnId: string) =>
      request<{ ok: boolean; status: string }>(
        `/api/workspaces/${encodeURIComponent(id)}/turns/${encodeURIComponent(turnId)}/cancel`,
        { method: "POST", body: "{}" },
      ),
    events: (id: string, after: number) =>
      request<{ items: WorkspaceEvent[]; running: boolean }>(
        `/api/workspaces/${encodeURIComponent(id)}/events?after=${after}`,
      ),
    context: (id:string) => request<ChatCatalog>("/api/workspaces/"+id+"/context"),
    skills: () => request<{skills:string[]}>("/api/workspaces/skills/catalog"),
    queue: (id:string,entry:string,action:string, message="",turnId="") => request<WorkspaceProject>(
      "/api/workspaces/"+id+"/queue/"+entry,{method:"POST",body:JSON.stringify({action,message,turnId})}),
    fork: (id:string,turn:string) => request<WorkspaceProject>("/api/workspaces/"+id+"/fork/"+turn,{method:"POST",body:"{}"}),
    upload: (id:string,file:File) => {
      const form = new FormData();form.append("file",file);
      return request<ChatFile>("/api/workspaces/"+id+"/attachments",{method:"POST",body:form});
    },
    frame: (id:string,revision:string,time:number,point?:{x:number;y:number}) => request<ChatFile>("/api/workspaces/"+id+"/frame",
      {method:"POST",body:JSON.stringify({revision,time,...point})}),
    fileDiff: (id:string,before:string,after:string,path:string) => request<{diff:string}>(
      "/api/workspaces/"+id+"/file-diff"+queryString({before,after,path})),
    resolveApproval: (id: string, approvalId: string, decision: string, response?: Record<string,unknown>) =>
      request<{ id: string; status: string; decision: string }>(
        `/api/workspaces/${encodeURIComponent(id)}/approvals/${encodeURIComponent(approvalId)}`,
        { method: "POST", body: JSON.stringify({ decision, response }) },
      ),
    restore: (id: string, revisionId: string) =>
      request<{ revision: unknown; workspace: WorkspaceProject }>(
        `/api/workspaces/${encodeURIComponent(id)}/revisions/${encodeURIComponent(revisionId)}/restore`,
        { method: "POST", body: "{}" },
      ),
    diff: (id: string, fromRevision: string, toRevision: string) =>
      request<{ from: string; to: string; added: string[]; modified: string[]; removed: string[];
        specChange?: { before: VideoSpec; after: VideoSpec } }>(
        `/api/workspaces/${encodeURIComponent(id)}/diff?from=${encodeURIComponent(fromRevision)}&to=${encodeURIComponent(toRevision)}`,
      ),
    saveVariables: (id: string, values: Record<string, unknown>) =>
      request<{ variables: WorkspaceProject["variables"]; revision: unknown }>(
        `/api/workspaces/${encodeURIComponent(id)}/variables`,
        { method: "PUT", body: JSON.stringify({ values }) },
      ),
    startRender: (
      id: string,
      payload: { kind?: string; quality?: string; variables?: Record<string, unknown>; fps?: number; resolution?: string },
    ) =>
      request<WorkspaceRender>(`/api/workspaces/${encodeURIComponent(id)}/render`, {
        method: "POST",
        body: JSON.stringify(payload),
      }),
    renderStatus: (id: string) => request<WorkspaceRender>(`/api/workspaces/${encodeURIComponent(id)}/render`),
    cancelRender: (id: string) =>
      request<WorkspaceRender>(`/api/workspaces/${encodeURIComponent(id)}/render/cancel`, {
        method: "POST",
        body: "{}",
      }),
    approve: (
      id: string,
      payload: { confirmedByUser: boolean; title: string; description: string; tags: string[]; renderId?: string },
    ) =>
      request<{ review: WorkspaceProject["review"]; work: Work; workspace: WorkspaceProject; updatedExistingWork: boolean }>(
        `/api/workspaces/${encodeURIComponent(id)}/approve`,
        { method: "POST", body: JSON.stringify(payload) },
      ),
    uploadReference: (file: File) => {
      const form = new FormData();
      form.append("file", file);
      return request<{ filePath: string; name: string }>("/api/workspaces/reference-upload", {
        method: "POST",
        body: form,
      });
    },
    saveConnection: (entry:Pick<CodexConnection,"name"|"command"|"home"> & {id?:string;activate:boolean}) => {
      const {id,...payload}=entry;
      return request<WorkspaceSettings["agent"]>("/api/workspaces/agent/connections"+(id?"/"+encodeURIComponent(id):""),{
        method:id?"PUT":"POST",body:JSON.stringify(payload)});
    },
    activateConnection:(id:string)=>request<WorkspaceSettings["agent"]>("/api/workspaces/agent/connections/"+encodeURIComponent(id)+"/activate",{method:"POST",body:"{}"}),
    settings: () => request<WorkspaceSettings>("/api/workspaces/settings"),
    saveSettings: (payload: { projectsRoot: string }) =>
      request<WorkspaceSettings>("/api/workspaces/settings", {
        method: "PUT",
        body: JSON.stringify(payload),
      }),
    installSkill: () => request<{ installed: string[] }>("/api/workspaces/skill/install", { method: "POST", body: "{}" }),
    legacyProjects: () => request<{ items: StudioProject[]; total: number }>("/api/studio/legacy/projects"),
    convertLegacy: (oldProjectId: string) =>
      request<WorkspaceProject>(`/api/workspaces/convert/${encodeURIComponent(oldProjectId)}`, {
        method: "POST",
        body: "{}",
      }),
  },
};

export function notifyDataChanged(): void {
  window.dispatchEvent(new CustomEvent("pmh:data-changed"));
}
