export type MotionSource = "remocn" | "shotcraft" | string;

export type Motion = {
  id: string;
  source: MotionSource;
  upstreamId: string;
  variantKey?: string | null;
  title: string;
  summary: string;
  looksLike: string;
  useFor: string;
  avoidFor: string;
  intention: string;
  energy: string;
  category: string;
  categoryLabel: string;
  tags: string[];
  vibe: string;
  tier: string;
  durationText: string;
  durationFrames?: number | null;
  fps?: number | null;
  durationSeconds?: number | null;
  dependencies: string[];
  docsUrl?: string | null;
  sourceUrl?: string | null;
  codeUrls: string[];
  previewUrl?: string | null;
  posterUrl?: string | null;
  previewKind: "video" | "image" | "placeholder" | string;
  license: string;
  licenseUrl: string;
  attribution: string;
  upstreamRevision: string;
  status: "candidate" | "adopted" | string;
  adoptedAt?: string | null;
  localDir?: string | null;
  createdAt: string;
  updatedAt: string;
  score?: number;
  semanticScore?: number | null;
  lexicalScore?: number;
  adoption?: {
    source: string;
    files?: string[];
    dependencies?: string[];
    fileCount?: number;
    videoCached?: boolean;
    posterCached?: boolean;
    localDir?: string;
    fetchedAt?: string;
    license?: string;
    licenseUrl?: string;
  };
};

export type MotionSearchResponse = {
  items: Motion[];
  total: number;
  available: number;
  limit: number;
  offset: number;
  query: string;
  expandedQuery?: string;
  semanticActive: boolean;
};

export type CategoryFacet = { key: string; label: string; source: string; count: number };
export type MotionFacets = {
  total: number;
  adopted: number;
  candidate: number;
  sources: { key: string; count: number }[];
  categories: CategoryFacet[];
  vibes: { key: string; count: number }[];
};

export type SyncState = {
  running: boolean;
  stage: string;
  message: string;
  progress: number;
  error?: string | null;
  started_at?: string | null;
  finished_at?: string | null;
};

export type SemanticStatus = {
  model: string;
  model_ready: boolean;
  vectors: number;
  motions: number;
  ready: boolean;
};

export type Activity = {
  id: number;
  kind: string;
  action: string;
  actor: string;
  targetId?: string | null;
  message: string;
  meta: Record<string, unknown>;
  createdAt: string;
};

export type Overview = {
  counts: {
    motionsTotal: number;
    motionsAdopted: number;
    motionsCandidates: number;
    collected: number;
    works: number;
    activeJobs: number;
    failedJobs: number;
  };
  sources: { key: string; label: string; count: number; adopted: number }[];
  collectedByPlatform: { key: string; label: string; count: number }[];
  trend: { date: string; label: string; count: number }[];
  recent: Activity[];
  semantic: SemanticStatus;
  sync: SyncState;
};

export type DownloadJob = {
  id: string;
  inputUrl: string;
  platform: string;
  platformLabel: string;
  status: "queued" | "resolving" | "downloading" | "processing" | "success" | "failed" | string;
  stage: string;
  progress: number;
  message: string;
  videoId?: number | null;
  result?: Record<string, unknown> | null;
  createdAt: string;
  updatedAt: string;
};

export type ReferenceFrame = {
  timestampMs?: number;
  timestampSeconds: number;
  path?: string;
  url?: string;
  createdAt?: string;
};

export type CollectedVideo = {
  id: number;
  platform: string;
  platformLabel: string;
  videoId: string;
  sourceUrl: string;
  canonicalUrl: string;
  title: string;
  author: string;
  description: string;
  duration?: number | null;
  width?: number | null;
  height?: number | null;
  fps?: number | null;
  filesize?: number | null;
  localPath?: string | null;
  proxyUrl?: string | null;
  originalUrl?: string | null;
  coverUrl?: string | null;
  tags: string[];
  notes: string;
  createdAt: string;
  updatedAt: string;
  frames?: ReferenceFrame[];
};

export type WorkMotionLink = { id: string; title: string; version: string };

export type Work = {
  id: number;
  title: string;
  description: string;
  tags: string[];
  project: string;
  tools: string[];
  models: string[];
  script: string;
  prompt: string;
  projectPath: string;
  localPath: string;
  originalUrl: string;
  proxyUrl?: string | null;
  coverUrl?: string | null;
  duration?: number | null;
  width?: number | null;
  height?: number | null;
  fps?: number | null;
  aspectRatio: string;
  filesize?: number | null;
  sha256: string;
  publishedBy: "manual" | "agent" | string;
  createdAt: string;
  updatedAt: string;
  motions: WorkMotionLink[];
};

export type DownloaderSettings = {
  cookieMode: "none" | "file" | "browser" | string;
  browser: string;
  hasCookieFile: boolean;
  cookieFileUpdatedAt?: string | null;
};
