import { renameSync, writeFileSync } from "node:fs";

export const REQUIRED_CI_JOBS = [
  "format",
  "lint",
  "typecheck",
  "test",
  "crap",
  "build",
  "e2e",
] as const;

export const CLAUDE_LIMIT =
  /hit your (?:[\w-]+ )?limit|usage limit|limit reached|rate limit|out of (?:extra )?usage/i;

export const STALL =
  /hit your (?:[\w-]+ )?limit|usage limit|limit reached|rate limit|out of (?:extra )?usage|quota|credit balance|overloaded/i;

export const CONTAINER_RUNTIME_ERROR =
  /crun: error|OCI runtime|conmon|exit 127|cannot create container/i;

export const isClaudeLabel = (label: string): boolean =>
  /^Claude Code\b/.test(label);

export function isDisallowedCursorModel(model: string): boolean {
  const lower = model.trim().toLowerCase();
  if (!lower) return true;
  if (lower.includes("composer-2.5") || lower.includes("composer2.5"))
    return true;
  if (lower.includes("grok-4.7") || lower.includes("grok4.7")) return true;
  if (lower.endsWith("-fast") || lower.includes("-fast-")) return true;
  return false;
}

export function modelOfLabel(label: string): string {
  const m = label.match(/\(([^)]+)\)/);
  return m ? m[1] : label;
}

export function selectReviewerModel(
  authorModel: string,
  fallbackModels: readonly string[],
): string | null {
  const author = authorModel.trim().toLowerCase();
  for (const candidate of fallbackModels) {
    if (
      !isDisallowedCursorModel(candidate) &&
      candidate.trim().toLowerCase() !== author
    ) {
      return candidate;
    }
  }
  return null;
}

export function parseResetAt(text: string, nowMs: number): number | undefined {
  const rel = text.match(/resets? in (\d+) ?(minute|min|hour|hr|day)s?\b/i);
  if (rel) {
    const unit = rel[2].toLowerCase();
    const ms = unit.startsWith("m")
      ? 60_000
      : unit.startsWith("d")
        ? 86_400_000
        : 3_600_000;
    return nowMs + Number(rel[1]) * ms;
  }
  const abs = text.match(
    /resets?(?: at)? (\d{1,2})(?::(\d{2}))?(?: ?(am|pm))?/i,
  );
  if (!abs) return undefined;
  let hour = Number(abs[1]);
  const minute = Number(abs[2] ?? "0");
  const ampm = abs[3]?.toLowerCase();
  if (!abs[2] && !ampm) return undefined;
  if (ampm === "pm" && hour < 12) hour += 12;
  if (ampm === "am" && hour === 12) hour = 0;
  if (hour > 23 || minute > 59) return undefined;
  const now = new Date(nowMs);
  let guess = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate(),
    hour,
    minute,
  );
  if (guess < nowMs - 60_000) guess += 24 * 3_600_000;
  return guess;
}

export function limitWait(
  text: string,
  nowMs: number,
  pauseMinutes: number,
  maxHours = 6,
  marginMinutes = 2,
): { untilMs: number; reason: string } {
  const reset = parseResetAt(text, nowMs);
  if (reset === undefined) {
    return {
      untilMs: nowMs + pauseMinutes * 60_000,
      reason: `no reset time found, fixed pause ${pauseMinutes} min`,
    };
  }
  const untilMs = Math.min(
    Math.max(reset, nowMs) + marginMinutes * 60_000,
    nowMs + maxHours * 3_600_000,
  );
  return { untilMs, reason: `limit resets ${new Date(reset).toISOString()}` };
}

export function nextAgentAfterStall(
  labels: readonly string[],
  currentIndex: number,
  failureText: string,
): number {
  if (CONTAINER_RUNTIME_ERROR.test(failureText)) return -1;
  const isClaudeLimit =
    CLAUDE_LIMIT.test(failureText) && isClaudeLabel(labels[currentIndex] ?? "");
  for (let i = currentIndex + 1; i < labels.length; i++) {
    if (isClaudeLimit && isClaudeLabel(labels[i] ?? "")) continue;
    return i;
  }
  return -1;
}

export function agentBeforePhase(
  labels: readonly string[],
  currentIndex: number,
  claudeResetAtMs: number | undefined,
  nowMs: number,
): number {
  if (
    claudeResetAtMs !== undefined &&
    nowMs >= claudeResetAtMs &&
    currentIndex > 0
  ) {
    const firstClaude = labels.findIndex(isClaudeLabel);
    if (firstClaude >= 0) return firstClaude;
  }
  return currentIndex;
}

export interface IssueItem {
  readonly number: number;
  readonly title: string;
  readonly body: string;
  readonly labels: readonly string[];
  readonly state: "OPEN" | "CLOSED";
}

export function parseBlockedBy(body: string): number[] {
  const deps: number[] = [];
  for (const line of body.split(/\r?\n/)) {
    const m = line.match(/^\s*Blocked\s+by\s+#(\d+)\b/i);
    if (m) deps.push(Number(m[1]));
  }
  return deps;
}

const PRIORITY_RANK: Record<string, number> = {
  "priority: critical": 0,
  "priority: high": 1,
  "priority: medium": 2,
  "priority: low": 3,
};

export function priorityRank(labels: readonly string[]): number {
  for (const label of labels) {
    const rank = PRIORITY_RANK[label.toLowerCase()];
    if (rank !== undefined) return rank;
  }
  return 99;
}

export function selectNextReadyIssue(
  issues: readonly IssueItem[],
  opts: {
    hasTownLayoutOnMain: boolean;
    openPrIssueNumbers?: readonly number[];
  } = {
    hasTownLayoutOnMain: true,
  },
): IssueItem | null {
  const byNumber = new Map(issues.map((i) => [i.number, i]));
  const ready = issues.filter((issue) => {
    if (issue.state !== "OPEN") return false;
    const lowerLabels = issue.labels.map((l) => l.toLowerCase());
    if (!lowerLabels.includes("sandcastle")) return false;
    if (lowerLabels.includes("loop-failed") || lowerLabels.includes("hardware"))
      return false;
    if (issue.number === 9 && !opts.hasTownLayoutOnMain) return false;
    const deps = parseBlockedBy(issue.body);
    return deps.every((depNum) => byNumber.get(depNum)?.state === "CLOSED");
  });

  if (ready.length === 0) return null;

  const openPrSet = new Set(opts.openPrIssueNumbers ?? []);
  ready.sort((a, b) => {
    const aHasPr = openPrSet.has(a.number) ? 0 : 1;
    const bHasPr = openPrSet.has(b.number) ? 0 : 1;
    if (aHasPr !== bHasPr) return aHasPr - bHasPr;
    const pa = priorityRank(a.labels);
    const pb = priorityRank(b.labels);
    if (pa !== pb) return pa - pb;
    return a.number - b.number;
  });

  return ready[0] ?? null;
}

export interface CiJobStatus {
  readonly name: string;
  readonly status: string;
  readonly conclusion: string | null;
  readonly headSha: string;
}

export function evaluateMergeGate(
  jobs: readonly CiJobStatus[],
  expectedHeadSha: string,
  requiredJobs: readonly string[] = REQUIRED_CI_JOBS,
): { ok: boolean; pending: boolean; reason: string } {
  const matching = jobs.filter((j) => j.headSha === expectedHeadSha);
  const byName = new Map(matching.map((j) => [j.name, j]));

  for (const req of requiredJobs) {
    const job = byName.get(req);
    if (!job) {
      return {
        ok: false,
        pending: true,
        reason: `missing required job: ${req}`,
      };
    }
    if (job.status !== "completed") {
      return {
        ok: false,
        pending: true,
        reason: `job still running: ${req} (${job.status})`,
      };
    }
    if (job.conclusion !== "success" && job.conclusion !== "skipped") {
      return {
        ok: false,
        pending: false,
        reason: `job failed: ${req} (${job.conclusion ?? "null"})`,
      };
    }
  }
  return {
    ok: true,
    pending: false,
    reason: "all required jobs succeeded on head SHA",
  };
}

const SECRET_PATTERNS: readonly RegExp[] = [
  /github_pat_[A-Za-z0-9_]{10,}/g,
  /gh[pousr]_[A-Za-z0-9]{16,}/g,
  /sk-ant-[A-Za-z0-9_-]{10,}/g,
  /key_[A-Za-z0-9]{16,}/g,
  /(Authorization:\s*Bearer\s+)\S+/gi,
  /((?:GH_TOKEN|GH_PAT_[A-Z0-9_]+|CLAUDE_CODE_OAUTH_TOKEN|CURSOR_API_KEY|LOOP_WEBHOOK_KEY|MIASTECZKO_[A-Z0-9_]+)\s*=\s*)\S+/g,
];

export function redactSecrets(
  input: string,
  knownSecrets: readonly string[] = [],
): string {
  let out = input;
  for (const secret of knownSecrets) {
    if (secret && secret.length >= 6) {
      out = out.split(secret).join("[REDACTED]");
    }
  }
  for (const pattern of SECRET_PATTERNS) {
    out = out.replace(pattern, (match, prefix) =>
      prefix ? `${prefix}[REDACTED]` : "[REDACTED]",
    );
  }
  return out;
}

export function containsSecretLeak(
  input: string,
  knownSecrets: readonly string[] = [],
): boolean {
  return redactSecrets(input, knownSecrets) !== input;
}

export interface LoopWebhookPayload {
  readonly source: "sandcastle-loop";
  readonly project: string;
  readonly event:
    "pr_opened" | "ci_failed" | "loop_idle" | "loop_crashed" | "done";
  readonly issue?: number;
  readonly pr?: number;
  readonly at: string;
}

export async function postLoopWebhook(
  payload: LoopWebhookPayload,
  opts: {
    url?: string;
    key?: string;
    dryRun?: boolean;
    fetchImpl?: typeof fetch;
    logger?: (msg: string) => void;
  } = {},
): Promise<boolean> {
  const url = opts.url ?? process.env.LOOP_WEBHOOK_URL ?? "";
  const key = opts.key ?? process.env.LOOP_WEBHOOK_KEY ?? "";
  const log = opts.logger ?? console.log;

  if (opts.dryRun) {
    log(
      `would POST ${url || "(missing url)"} payload=${JSON.stringify(payload)}`,
    );
    return false;
  }
  if (!url || !key) {
    return false;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20_000);
  try {
    const fn = opts.fetchImpl ?? fetch;
    const res = await fn(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${key}`,
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    return res.ok;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

export function writeStatus(
  statusFile: string,
  data: {
    phase: string;
    model: string;
    agent: string;
    issue: number | null;
    startedAt: string;
    lastOutputAt: string;
    pid: number;
    note: string;
  },
): void {
  const payload = {
    ...data,
    last_progress_at: data.lastOutputAt,
  };
  const tmp = `${statusFile}.tmp.${process.pid}`;
  writeFileSync(tmp, JSON.stringify(payload, null, 2) + "\n");
  renameSync(tmp, statusFile);
}

export const ART_IMPLEMENTER_MODEL = "gpt-6.3-astra-high";
export const ART_REVIEW_MODEL = "claude-sonnet-5-5";
export const ART_REVIEW_WHEN_CLAUDE_LIMITED = "claude-opus-5-6-high";

export function isArtIssue(labels: readonly string[]): boolean {
  return labels.some((label) => label.toLowerCase() === "art");
}

export interface ArtAgents {
  readonly implementer: string;
  readonly implementerUsesCursor: boolean;
  readonly reviewer: string;
  readonly reviewerUsesCursor: boolean;
}

export function chooseArtAgents(
  labels: readonly string[],
  claudeLimited: boolean,
): ArtAgents | null {
  if (!isArtIssue(labels)) return null;
  return {
    implementer: ART_IMPLEMENTER_MODEL,
    implementerUsesCursor: true,
    reviewer: claudeLimited ? ART_REVIEW_WHEN_CLAUDE_LIMITED : ART_REVIEW_MODEL,
    reviewerUsesCursor: claudeLimited,
  };
}
