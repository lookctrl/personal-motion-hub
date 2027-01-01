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
  runtimeStatus: "runnable" | "reference_only" | "incompatible" | string;
  runtimeMode: "native" | "native_pending" | "recipe" | string;
  runtimeEntry?: string;
  runtimeExport?: string;
  runtimeNote: string;
  runtimeAuditedAt?: string | null;
  smokeRenderedAt?: string | null;
  adoptedAt?: string | null;
  localDir?: string | null;
  prompt?: string;
  instructions?: string;
  params?: Record<string, unknown>;
  files?: string[];
  width?: number | null;
  height?: number | null;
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
  runtime: Record<string, number>;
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
    styles: number;
    stylesAtlas: number;
    stylesPalette: number;
    fonts: number;
    fontsBundled: number;
    fontsSystem: number;
    sounds: number;
    soundsLocal: number;
    soundsOnline: number;
    bgm: number;
    bgmGenerated: number;
    studioProjects: number;
    studioOutputs: number;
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
  analysis: ReferenceVideoAnalysis;
  analyzedAt?: string | null;
  createdAt: string;
  updatedAt: string;
  frames?: ReferenceFrame[];
};

export type ReferenceVideoAnalysis = {
  version?: number;
  source?: string;
  model?: string;
  visualStyle?: string;
  palette?: string[];
  pacing?: string;
  shotCount?: number;
  cutTimestamps?: number[];
  averageShotDuration?: number | null;
  typography?: string;
  transitions?: string;
  styleTags?: string[];
  safeTransferNotes?: string[];
  warnings?: string[];
  analyzedAt?: string;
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

export type StyleSummary = {
  id: string;
  origin: string;
  group: "atlas" | "palette" | string;
  groupLabel: string;
  category: string;
  categoryLabel: string;
  title: string;
  titleZh: string;
  summary: string;
  prompt: string;
  posterUrl?: string | null;
  sourceUrl?: string | null;
  license: string;
  licenseUrl: string;
  attribution: string;
  tags: string[];
  palette: Record<string, string>;
  tokens: Record<string, unknown>;
  updatedAt: string;
  score?: number;
  semanticScore?: number | null;
  lexicalScore?: number;
};

export type StyleBodyPart = { label?: string; text?: string };

export type StyleDetail = StyleSummary & {
  body: StyleBodyPart[];
  detail: Record<string, unknown>;
  sourceText: string;
};

export type StyleSearchResponse = {
  items: StyleSummary[];
  total: number;
  available: number;
  limit: number;
  offset: number;
  query: string;
  expandedQuery?: string;
  semanticActive: boolean;
};

export type StyleFacet = { key: string; label: string; count: number };
export type StyleCategoryFacet = StyleFacet & { group: string };
export type StyleFacets = {
  total: number;
  groups: StyleFacet[];
  categories: StyleCategoryFacet[];
};

export type FontAsset = {
  id: string;
  origin: string;
  kind: "bundled" | "system" | string;
  bundled: boolean;
  family: string;
  title: string;
  category: string;
  description: string;
  descriptionZh: string;
  tags: string[];
  version: string;
  dependencies: Record<string, string>;
  call: { fontFamily?: string; module?: string } & Record<string, unknown>;
  mediaUrl?: string | null;
  sourceText: string;
  sourceUrl?: string | null;
  license: string;
  licenseUrl: string;
  attribution: string;
};

export type FontSearchResponse = {
  items: FontAsset[];
  total: number;
  available: number;
  limit: number;
  offset: number;
  query: string;
};

export type FontFacets = { total: number; bundled: number; system: number };

export type SoundAsset = {
  id: string;
  origin: string;
  originLabel: string;
  local: boolean;
  category: string;
  categoryLabel: string;
  title: string;
  titleZh: string;
  description: string;
  durationSeconds?: number | null;
  license: string;
  licenseUrl: string;
  pageUrl: string;
  previewUrl: string;
  author: string;
  credit: string;
  fileUrl: string;
  sha256: string;
  tags: string[];
};

export type SoundSearchResponse = {
  items: SoundAsset[];
  total: number;
  available: number;
  limit: number;
  offset: number;
  query: string;
  expandedQuery?: string;
};

export type SoundFacets = {
  total: number;
  local: number;
  online: number;
  categories: StyleFacet[];
  origins: StyleFacet[];
};

export type StudioRecipe = {
  key: "launch" | "explainer" | "data" | string;
  title: string;
  description: string;
  samplePrompt: string;
  durationSeconds: number;
  aspectRatio: string;
  tone: string;
  palette: Record<string, string>;
};

export type StudioBrief = {
  title: string;
  prompt: string;
  keyMessage: string;
  cta: string;
  recipeKey: string;
  aspectRatio: string;
  width: number;
  height: number;
  fps: number;
  durationSeconds: number;
  styleId: string;
  fontId: string;
  motionIds: string[];
  referenceMotionIds: string[];
  soundId: string;
  soundEnabled: boolean;
  bgmId: string;
  bgmEnabled: boolean;
  bgmVolume: number;
  referenceVideoIds: number[];
  referenceStyleSummary: string;
};

export type StudioPalette = {
  bg: string;
  bg2: string;
  ink: string;
  muted: string;
  accent: string;
  accent2: string;
  panel: string;
};

export type StudioPlanAsset = {
  id: string;
  status?: string;
  runtimeStatus?: string;
  runtimeMode?: "native" | "native_pending" | "recipe" | string;
  runtimeEntry?: string;
  runtimeExport?: string;
  runtimeNote?: string;
  qualityScore?: number | null;
  qualityDimensions?: Record<string, number>;
  selectionReason?: string;
  source?: string;
  upstreamRevision?: string;
  title: string;
  category?: string;
  categoryLabel?: string;
  summary?: string;
  durationSeconds?: number | null;
  previewUrl?: string | null;
  posterUrl?: string | null;
  previewKind?: string | null;
  license?: string;
  licenseUrl?: string;
  attribution?: string;
};

export type StudioPlanStyle = {
  id: string;
  upstreamRevision?: string;
  title: string;
  category: string;
  prompt: string;
  license: string;
  licenseUrl: string;
  attribution: string;
};

export type StudioPlanFont = {
  id: string;
  family: string;
  title: string;
  mediaUrl?: string | null;
  version?: string;
  dependencies?: Record<string, string>;
  license: string;
  licenseUrl: string;
};

export type StudioPlanSound = {
  id: string;
  title: string;
  category: string;
  fileUrl: string;
  durationSeconds?: number | null;
  license: string;
  licenseUrl: string;
  author: string;
  credit: string;
  sha256?: string;
};

export type StudioPlanBgm = {
  id: string;
  title: string;
  artist: string;
  fileUrl: string;
  durationSeconds?: number | null;
  origin: string;
  tags: string[];
  sha256: string;
  volume: number;
};

export type StudioScene = {
  id: string;
  kind: "open" | "statement" | "process" | "data" | "feature" | "outro" | string;
  startMs: number;
  durationMs: number;
  eyebrow: string;
  headline: string;
  body: string;
  motionId?: string | null;
  motionTitle?: string | null;
  motionCategory?: string;
  motionQualityScore?: number | null;
  motionRuntimeStatus?: string | null;
  nativeMotionId?: string | null;
  nativeMotionKey?: string;
  nativeMotionEntry?: string;
  nativeMotionExport?: string;
  referenceMotionId?: string | null;
  referenceMotionTitle?: string | null;
  referenceMotionCategory?: string;
  referenceMotionQualityScore?: number | null;
};

export type StudioPlan = {
  script?: unknown;
  storyboard?: unknown;
  schema: string;
  title: string;
  recipeKey: string;
  recipeLabel: string;
  aspectRatio: string;
  width: number;
  height: number;
  fps: number;
  durationSeconds: number;
  palette: StudioPalette;
  style?: StudioPlanStyle | null;
  font?: StudioPlanFont | null;
  sound?: StudioPlanSound | null;
  bgm?: StudioPlanBgm | null;
  referenceVideos?: StudioPlanReferenceVideo[];
  referenceStyleSummary?: string;
  motions: StudioPlanAsset[];
  referenceMotions?: StudioPlanAsset[];
  motionQualityThreshold?: number;
  scenes: StudioScene[];
  warnings: string[];
  briefHash: string;
  planHash: string;
};

export type StudioPlanReferenceVideo = {
  id: number;
  title: string;
  platform: string;
  sourceUrl: string;
  duration?: number | null;
  width?: number | null;
  height?: number | null;
  fps?: number | null;
  tags: string[];
  analysis: ReferenceVideoAnalysis;
};

export type StudioOutput = {
  id: number;
  revision: number;
  videoUrl: string;
  coverUrl?: string | null;
  renderer: "remotion" | "browser" | string;
  durationSeconds?: number | null;
  width?: number | null;
  height?: number | null;
  fps?: number | null;
  filesize?: number | null;
  sha256?: string;
  createdAt: string;
};

export type StudioFinalReview = {
  id: string;
  outputId: number;
  planHash: string;
  renderHash: string;
  status: "publishing" | "approved" | "failed" | string;
  confirmedByUser: boolean;
  workId?: number | null;
  candidateIds: string[];
  promotionStatus: Record<string, unknown>;
  createdAt: string;
  approvedAt?: string | null;
};

export type StudioRenderJob = {
  id: string;
  projectId: string;
  status: "queued" | "running" | "succeeded" | "failed" | string;
  stage: string;
  progress: number;
  message: string;
  error?: string | null;
  outputId?: number | null;
  videoUrl?: string | null;
  coverUrl?: string | null;
  createdAt: string;
  updatedAt: string;
  finishedAt?: string | null;
};

export type StudioProject = {
  id: string;
  title: string;
  prompt: string;
  recipeKey: string;
  recipeLabel: string;
  aspectRatio: string;
  durationSeconds: number;
  status: "planned" | "rendered" | string;
  styleId?: string | null;
  fontId?: string | null;
  soundId?: string | null;
  bgmId?: string | null;
  revision: number;
  brief: StudioBrief;
  plan: StudioPlan;
  videoUrl?: string | null;
  coverUrl?: string | null;
  outputDuration?: number | null;
  createdAt: string;
  updatedAt: string;
  revisions?: { revision: number; reason: string; created_at: string }[];
  outputs?: StudioOutput[];
  renderJob?: StudioRenderJob | null;
  finalReview?: StudioFinalReview | null;
};

export type StudioOption = {
  id: string;
  title: string;
  category?: string;
  family?: string;
  mediaUrl?: string | null;
  fileUrl?: string;
  durationSeconds?: number | null;
  artist?: string;
  libraryStatus?: string;
  tags?: string[];
  palette?: Record<string, string>;
  tokens?: Record<string, unknown>;
};

export type StudioCatalog = {
  recipes: StudioRecipe[];
  options: {
    styles: StudioOption[];
    fonts: StudioOption[];
    motions: StudioPlanAsset[];
    sounds: StudioOption[];
    bgms: StudioOption[];
  };
  counts: {
    styles: number;
    fonts: number;
    motions: number;
    sounds: number;
    bgms: number;
  };
  projects: StudioProject[];
};

export type StudioProviderCapabilities = {
  streaming: boolean;
  vision: boolean;
  nativeTools: boolean;
  structuredOutput: boolean;
  resumableSession: boolean;
  imageInputs: boolean;
  longContext: boolean;
  localFiles: boolean;
  cancellable: boolean;
};

export type StudioProviderModel = {
  id: string;
  label: string;
  isDefault: boolean;
  capabilities: Record<string, boolean>;
  description: string;
  contextWindow?: number | null;
};

export type StudioProvider = {
  id: string;
  label: string;
  type: "cli" | "api" | "mock" | string;
  available: boolean;
  authenticated: boolean;
  status: string;
  detail: string;
  models: StudioProviderModel[];
  capabilities: StudioProviderCapabilities;
};

export type StudioProviderCatalog = {
  providers: StudioProvider[];
  defaults: AgentPreferences;
};

export type AgentPreferences = {
  providerId: string;
  modelId: string;
  aspectRatio: string;
  resolution: string;
  fps: number;
  durationSeconds: number;
};

export type PlatformSettings = {
  musicGeneration: MusicGenerationSettings;
  workspace: WorkspaceSettings;
  downloader: {
    configured: boolean;
    path: string;
  };
  system: {
    root: string;
    dataDir: string;
    database: string;
    ffmpeg: boolean;
    python: string;
  };
};

export type MusicGenerationSettings = {
  endpoint: string;
  model: string;
  hasApiKey: boolean;
  timeoutSeconds: number;
  configured: boolean;
};

export type BackgroundMusicSection = {
  start: number;
  end: number;
  label: string;
};

export type BackgroundMusicAnalysisSummary = {
  schemaVersion: number;
  analyzerVersion: number;
  kind: string;
  sourceSha256: string;
  analyzedAt: string;
  durationSeconds: number;
  bpm: number | null;
  meter: number | null;
  beatCount: number;
  downbeatCount: number;
  beatConfidence?: number | null;
  downbeatConfidence?: number | string | null;
  sectionCount: number;
  sections: BackgroundMusicSection[];
  loudness: {
    lufsIntegrated?: number | null;
    lufsShortTermMax?: number | null;
    samplePeakDb?: number | null;
    truePeakDb?: number | null;
  };
  clipping: {
    detected: boolean;
    count: number;
    firstAt?: number | null;
  };
  breakCount: number;
  breaks: Array<{ start: number; end: number; minDb?: number | null }>;
  onsetCount: number;
  strongAccentCount: number;
  warnings: string[];
};

export type BackgroundMusic = {
  id: string;
  title: string;
  artist: string;
  origin: "upload" | "url" | "generated" | string;
  fileUrl: string;
  sourceUrl: string;
  mimeType: string;
  durationSeconds?: number | null;
  filesize: number;
  sha256: string;
  localPath: string;
  libraryStatus: "active" | "pending" | string;
  tags: string[];
  notes: string;
  analysisStatus: "ready" | "stale" | "missing" | string;
  analysisUpdatedAt?: string | null;
  analysisAnalyzerVersion?: number | null;
  analysisSummary?: BackgroundMusicAnalysisSummary | null;
  analysis?: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
};

export type CreativeQuestion = {
  question: string;
  recommendedAnswer: string;
};

export type CreativeProjectDraft = StudioBrief & {
  recipeKey: "launch" | "explainer" | "data";
};

export type CreativeScriptSection = {
  title: string;
  narration: string;
  onScreenText: string;
};

export type CreativeStoryboardScene = {
  sceneKind: StudioScene["kind"];
  headline: string;
  body: string;
  durationSeconds: number;
  motionId: string;
};

export type CreativeTurnPayload = {
  assistantMessage: string;
  readyToPlan: boolean;
  questions: CreativeQuestion[];
  project: CreativeProjectDraft;
  script: { sections: CreativeScriptSection[] };
  storyboard: { scenes: CreativeStoryboardScene[] };
  assumptions: string[];
  warnings: string[];
};

export type StudioTurn = {
  id: string;
  conversationId: string;
  seq: number;
  userText: string;
  status: "queued" | "running" | "succeeded" | "failed" | string;
  providerId: string;
  modelId: string;
  providerSessionId?: string | null;
  assistantText: string;
  error?: string | null;
  usage: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
  finishedAt?: string | null;
};

export type StudioTurnEvent = {
  id: number;
  turnId: string;
  seq: number;
  type: string;
  payload: Record<string, unknown>;
  createdAt: string;
};

export type StudioArtifact = {
  id: number;
  conversationId: string;
  turnId?: string | null;
  kind: "creative-turn" | "brief" | "script" | "storyboard" | string;
  revision: number;
  hash: string;
  payload: Record<string, unknown>;
  status: string;
  createdAt: string;
};

export type StudioConversationSummary = {
  id: string;
  projectId?: string | null;
  title: string;
  providerId: string;
  modelId: string;
  providerSessionId?: string | null;
  status: string;
  turnCount: number;
  createdAt: string;
  updatedAt: string;
};

export type StudioConversation = StudioConversationSummary & {
  turns: StudioTurn[];
  events: StudioTurnEvent[];
  artifacts: StudioArtifact[];
  providerSessions: Record<string, { sessionId: string; updatedAt: string }>;
  project: StudioProject | null;
};

export type CategoryVersion = { id: string; name: string; version: number };
export type CreationCategory = CategoryVersion & {
  archived: boolean;
  projectCount: number;
  autoDuration: { min: number; max: number };
};
export type CategoryPrompt = CategoryVersion & { prompt: string };

export type WorkspaceTurn = {
  category?: (CategoryVersion & { stage?: "sample" | "edit" | "full" }) | null;
  id: string;
  projectId: string;
  seq: number;
  userText: string;
  status: string;
  permission: string;
  modelId: string;
  baseRevision?: string | null;
  resultRevision?: string | null;
  assistantText: string;
  error?: string | null;
  streamDisconnected?: boolean;
  legacyTimeout?: boolean;
  durationMs?: number | null;
  threadId?: string | null;
  turnId?: string | null;
  createdAt: string;
  updatedAt: string;
  finishedAt?: string | null;
};

export type WorkspaceEvent = {
  id: number;
  turnId: string;
  seq: number;
  type: string;
  payload: Record<string, unknown>;
  createdAt: string;
};

export type WorkspaceRevision = {
  id: string;
  projectId: string;
  parentId?: string | null;
  reason: string;
  turnId?: string | null;
  contentHash: string;
  fileCount: number;
  totalBytes: number;
  incomplete: boolean;
  createdAt: string;
};

export type WorkspaceRender = {
  id: string;
  projectId: string;
  revisionId: string;
  kind: string;
  status: string;
  stage: string;
  progress: number;
  message: string;
  error?: string | null;
  videoUrl?: string | null;
  coverUrl?: string | null;
  durationSeconds?: number | null;
  width?: number | null;
  height?: number | null;
  fps?: number | null;
  filesize?: number | null;
  sha256: string;
  createdAt: string;
  finishedAt?: string | null;
};

export type WorkspaceArtifact = {
  id: number;
  turnId?: string | null;
  revisionId?: string | null;
  kind: string;
  path: string;
  url: string;
  meta: Record<string, unknown>;
  createdAt: string;
};

export type WorkspaceFile = { path: string; size: number; modified: number };

export type WorkspaceVariable = {
  id: string;
  type: string;
  label?: string;
  description?: string;
  default?: unknown;
  options?: Array<string | { value: string; label?: string }>;
  values?: Array<string | { value: string; label?: string }>;
  enum?: string[];
  min?: number;
  max?: number;
  step?: number;
};

export type WorkspaceApproval = {
  id: string;
  turnId: string;
  method: string;
  payload: Record<string, unknown>;
  createdAt: string;
};

export type ChatFile = {id: string; name: string; url: string; image: boolean};
export type ChatPoint = {time:number; x:number; y:number; text:string; revision:string};
export type ChatModel = {id:string; label:string; efforts?:string[]; defaultEffort?:string; modalities?:string[]; default?:boolean};
export type ChatCatalog = {models?:ChatModel[]; modes?:string[]; servers?:string[]; skills:string[];files:string[]};
export type ChatContext = {revision?:string; points:ChatPoint[]; skills:string[]; files:string[]; attachments:ChatFile[]; mode:string; effort:string};
export type ChatQueueItem = {id:string; createdAt:string; message:string; permission:string; modelId:string; attachments:ChatContext};

export type ConversationItem = {
  kind: "workspace" | "studio";
  id:string; title:string; updatedAt:string; archived:boolean; running:boolean; pending:boolean;
  rendering:boolean; lastMessage?:string; lastStatus?:string; queuedCount:number;
};
export type VideoSpec = {
  width: number;
  height: number;
  fps: number;
  durationMode: "fixed" | "auto";
  durationSeconds: number | null;
};
export type VibeProduction = {
  state: "planning" | "sample" | "building" | "checking" | "unchecked" | "review";
  reason: string;
  approvedSample?: string | null;
};
export type VibeShot = {
  id: string; name: string; start: number; end: number; frame: number; caption: string; action: string;
  point: string; audio: string; audioFrame: number | null; expect: string; claimId: string; clipId: string;
  difficult: boolean; study: string; intentionalHold: string; planned: boolean;
};
export type VibeFeedback = {
  platform: string; period: string; revision: string; views: number | null; favorites: number | null;
  shares: number | null; averageSeconds: number | null; completion: number | null;
  drops: {second: number; note: string}[]; lesson: string;
};
export type VibeBoard = {
  width: number; height: number;
  revision: string; url: string; duration: number; limit: number; fps: number; source: string;
  declared: boolean; question: string; misconception: string; sample: boolean; status: VibeProduction;
  shots: VibeShot[]; changed: string[]; checking: boolean;
  design: Record<string,string>;
  openings: {name: string; question: string; action: string; proof: string; selected: boolean; media: string}[];
  claims: {id: string; statement: string; scope: string; source: string; counterexample: string;
    test?: {expression: string; expected: number; value: number | null; matches: boolean} | null}[];
  runs: Record<string, {checked: boolean; samples: number | null}>;
  checks: {code: string; at: number; until: number | null; message: string; blocking: boolean}[];
  music: {title: string; ready: boolean; beats: number[]; accents: number[]; downbeats: number[];
    confidence?: string; bpm: number | null; sections: {start:number;end:number;label:string}[];
    explicit: boolean; offset: number; at: number; end: number} | null;
  feedback: VibeFeedback[];
  lessons: {title: string; projectId: string; platform: string; revision: string; lesson: string}[];
};
export type WorkspaceProject = {
  production?: VibeProduction;
  archived: boolean;
  starterPreview?: boolean;
  categoryId: string;
  sampleSeconds: number | null;
  videoSpec: VideoSpec;
  durationSeconds: number | null;
  fps: number;
  specError: string;
  durationPending: boolean;
  queue: ChatQueueItem[];
  parent?: {title:string;projectId:string;revision:string;history?:Array<{
    user:string;assistant:string;category?:CategoryVersion | null;
    sentAt?: string; createdAt?: string; finishedAt?: string | null; status?: string; durationMs?: number | null;
  }>};
  id: string;
  title: string;
  prompt: string;
  referenceMode: string;
  status: string;
  permission: string;
  modelId: string;
  threadId: string;
  currentRevision: string;
  createdAt: string;
  updatedAt: string;
  workspacePath: string;
  projectPath: string;
  previewUrl: string;
  thumbnail?: string | null;
  checking: boolean;
  livePreviewUrl: string;
  width: number;
  height: number;
  running: boolean;
  workId?: number | null;
  revisions: WorkspaceRevision[];
  turns: WorkspaceTurn[];
  events: WorkspaceEvent[];
  renders: WorkspaceRender[];
  artifacts: WorkspaceArtifact[];
  pendingApprovals: WorkspaceApproval[];
  submissions: Array<{
    id: string;
    revisionId: string;
    title: string;
    path: string;
    status: string;
    error?: string | null;
    motionId?: string | null;
    createdAt: string;
  }>;
  pendingSubmissions: Array<{
    id: string;
    title: string;
    derivedFrom: string;
    path: string;
  }>;
  pendingBgm: Array<{ id: string; title: string }>;
  resolvedCredits?: Record<string, unknown>;
  creditsError?: string;
  credits: Record<string, unknown>;
  variables: { declarations: WorkspaceVariable[]; overrides: Record<string, unknown> };
  reference?: {
    meta: Record<string, unknown>;
    analysis: Record<string, unknown>;
    frames: string[];
  } | null;
  review?: {
    id: string;
    renderId: string;
    revisionId: string;
    renderHash: string;
    status: string;
    confirmedByUser: boolean;
    workId?: number | null;
    credits: Record<string, unknown>;
    promotionStatus: Record<string, unknown>;
    createdAt: string;
    approvedAt?: string | null;
  } | null;
};

export type CodexConnection = {
  id:string; name:string; command:string; home:string; executable:string; resolvedHome:string;
};
export type WorkspaceSettings = {
  projectsRoot: string;
  sidecar: {
    available: boolean;
    url: string;
    port: number;
    cliInstalled: boolean;
    health?: Record<string, unknown>;
  };
  skill: {
    source: string;
    sourceExists: boolean;
    targets: Array<{ path: string; installed: boolean; current: boolean }>;
  };
  agent: {
    executable: string;
    active:string;connections:CodexConnection[];
    localModel?:string; localEffort?:string;
    models: ChatModel[];
    sessions: Array<{projectId: string; connectionName:string; busy: boolean; idleSeconds: number; pid: number}>;
  };
};
