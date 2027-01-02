// Sandcastle loop for tomiwu/miasteczko (GATE=github).
// Primary agent: Claude Code (latest Sonnet).
// Fallback on Claude usage limit: local Cursor CLI (claude-opus-5-6-high -> gpt-6.3-astra-high),
// returning to Claude Code after the reset. Reviewer is always a different LLM than the author.
import * as sandcastle from "@ai-hero/sandcastle";
import { podman } from "@ai-hero/sandcastle/sandboxes/podman";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import {
  CLAUDE_LIMIT,
  REQUIRED_CI_JOBS,
  STALL,
  agentBeforePhase,
  evaluateMergeGate,
  isClaudeLabel,
  isDisallowedCursorModel,
  limitWait,
  modelOfLabel,
  nextAgentAfterStall,
  postLoopWebhook,
  redactSecrets,
  selectNextReadyIssue,
  selectReviewerModel,
  chooseArtAgents,
  writeStatus,
  type CiJobStatus,
  type IssueItem,
} from "./loop-policy.mts";

const REPO = "tomiwu/miasteczko";
const PROJECT = process.env.PROJECT ?? "miasteczko";
const STATUS_FILE =
  process.env.STATUS_FILE ??
  "/workspace/miasteczko-state/miasteczko-loop.status.json";
const IMAGE = process.env.SANDCASTLE_IMAGE ?? "localhost/sandcastle:miasteczko";
const MAX_FIX_ATTEMPTS = Number(process.env.MAX_FIX_ATTEMPTS ?? "3");
const CI_WAIT_MINUTES = Number(process.env.CI_WAIT_MINUTES ?? "30");
const IDLE_POLL_MINUTES = Number(process.env.IDLE_POLL_MINUTES ?? "5");
const AUTO_MERGE = process.env.AUTO_MERGE !== "0";
const DRY_RUN = process.env.DRY_RUN === "1";
const WEBHOOK_DRY_RUN = process.env.WEBHOOK_DRY_RUN === "1";
// ART_ASTRA=0 holds art issues (Astra only) until Cursor usage is back.
const ART_ASTRA = process.env.ART_ASTRA !== "0";

const CLAUDE_MODEL = process.env.CLAUDE_MODEL ?? "claude-sonnet-5-5";
const CURSOR_FALLBACK = process.env.CURSOR_FALLBACK !== "0";
const CURSOR_READY = CURSOR_FALLBACK && Boolean(process.env.CURSOR_API_KEY);
const CURSOR_MODELS = (
  process.env.CURSOR_MODELS ?? "claude-opus-5-6-high,gpt-6.3-astra-high"
)
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);

if (CURSOR_MODELS.some(isDisallowedCursorModel)) {
  throw new Error(
    `Disallowed Cursor model in CURSOR_MODELS: ${CURSOR_MODELS.join(",")}`,
  );
}

const LABELS = [
  `Claude Code (${CLAUDE_MODEL})`,
  ...(CURSOR_READY ? CURSOR_MODELS.map((m) => `Cursor CLI (${m})`) : []),
];

const KNOWN_SECRETS = [
  process.env.GH_TOKEN ?? "",
  process.env.CLAUDE_CODE_OAUTH_TOKEN ?? "",
  process.env.CURSOR_API_KEY ?? "",
  process.env.LOOP_WEBHOOK_KEY ?? "",
].filter(Boolean);

function log(msg: string): void {
  console.log(
    `[${new Date().toISOString()}] ${redactSecrets(msg, KNOWN_SECRETS)}`,
  );
}

log(
  CURSOR_READY
    ? `Agent chain: ${LABELS.join(" -> ")}. A Claude limit switches to Cursor CLI until reset.`
    : `Agent chain: ${LABELS.join(" -> ")}. Cursor CLI fallback is off.`,
);

/** Claude Code hit its usage limit and CURSOR_FALLBACK is off. */
class ClaudeLimitPause extends Error {
  constructor(phaseName: string) {
    super(`Claude limit during ${phaseName}; Cursor fallback is off.`);
  }
}

function claudeLimitActive(): boolean {
  return (
    !CURSOR_FALLBACK &&
    claudeResetAtMs !== undefined &&
    claudeResetAtMs > Date.now()
  );
}

let agentIndex = 0;
let claudeResetAtMs: number | undefined;

function gh(args: string[]): string {
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      return execFileSync("gh", args, {
        encoding: "utf8",
        env: { ...process.env },
        maxBuffer: 10 * 1024 * 1024,
      }).trim();
    } catch (err) {
      if (attempt === 3) throw err;
      Atomics.wait(
        new Int32Array(new SharedArrayBuffer(4)),
        0,
        0,
        attempt * 3000,
      );
    }
  }
  return "";
}

function listIssues(): IssueItem[] {
  const raw = gh([
    "issue",
    "list",
    "-R",
    REPO,
    "--state",
    "all",
    "--limit",
    "100",
    "--json",
    "number,title,body,labels,state",
  ]);
  const parsed = JSON.parse(raw) as Array<{
    number: number;
    title: string;
    body: string;
    state: "OPEN" | "CLOSED";
    labels: Array<{ name: string }>;
  }>;
  return parsed.map((i) => ({
    number: i.number,
    title: i.title,
    body: i.body ?? "",
    state: i.state,
    labels: (i.labels ?? []).map((l) => l.name),
  }));
}

function listOpenPrIssueNumbers(): Map<
  number,
  { number: number; headRefName: string; headRefOid: string }
> {
  const raw = gh([
    "pr",
    "list",
    "-R",
    REPO,
    "--state",
    "open",
    "--limit",
    "50",
    "--json",
    "number,title,body,headRefName,headRefOid",
  ]);
  const prs = JSON.parse(raw) as Array<{
    number: number;
    title: string;
    body: string;
    headRefName: string;
    headRefOid: string;
  }>;
  const map = new Map<
    number,
    { number: number; headRefName: string; headRefOid: string }
  >();
  for (const pr of prs) {
    const m =
      pr.headRefName.match(/issue-(\d+)/) ??
      pr.body.match(/(?:Closes|Fixes)\s+#(\d+)/i) ??
      pr.title.match(/#(\d+)/);
    if (m)
      map.set(Number(m[1]), {
        number: pr.number,
        headRefName: pr.headRefName,
        headRefOid: pr.headRefOid,
      });
  }
  return map;
}

function getJobsForSha(sha: string): CiJobStatus[] {
  const raw = gh(["api", `repos/${REPO}/commits/${sha}/check-runs`]);
  const parsed = JSON.parse(raw) as {
    check_runs?: Array<{
      name: string;
      status: string;
      conclusion: string | null;
      head_sha: string;
    }>;
  };
  return (parsed.check_runs ?? []).map((r) => ({
    name: r.name,
    status: r.status,
    conclusion: r.conclusion,
    headSha: r.head_sha,
  }));
}

function updateStatus(phase: string, issue: number | null, note: string): void {
  const now = new Date().toISOString();
  const label = LABELS[agentIndex] ?? LABELS[0] ?? "Claude Code";
  writeStatus(STATUS_FILE, {
    phase,
    model: modelOfLabel(label),
    agent: label,
    issue,
    startedAt: now,
    lastOutputAt: now,
    pid: process.pid,
    note: redactSecrets(note, KNOWN_SECRETS),
  });
}

async function runAgentPhase(
  sandbox: Awaited<ReturnType<typeof sandcastle.createSandbox>>,
  phaseName: string,
  prompt: string,
  issueNum: number,
  forceModel?: string,
): Promise<string> {
  agentIndex = agentBeforePhase(
    LABELS,
    agentIndex,
    claudeResetAtMs,
    Date.now(),
  );
  // With CURSOR_FALLBACK=0 the only agent is Claude Code. Keep the reset time,
  // so the loop knows that the Claude limit is still active.
  if (agentIndex === 0 && CURSOR_FALLBACK) claudeResetAtMs = undefined;

  while (true) {
    const label = LABELS[agentIndex] ?? LABELS[0];
    const model = forceModel ?? modelOfLabel(label);
    const useCursor =
      !isClaudeLabel(label) ||
      (forceModel && !forceModel.startsWith("claude-sonnet"));
    updateStatus(phaseName, issueNum, `running ${phaseName} with ${model}`);

    const agent = useCursor
      ? sandcastle.cursor(model)
      : sandcastle.claudeCode(model, { effort: "high" });

    let output = "";
    let failed = false;
    try {
      const result = await sandbox.run({
        agent,
        prompt,
        maxIterations: 1,
        idleTimeoutSeconds: 1800,
      });
      output = `commits=${result.commits.length}`;
    } catch (error) {
      failed = true;
      output = redactSecrets(
        error instanceof Error ? (error.stack ?? error.message) : String(error),
        KNOWN_SECRETS,
      );
    }

    if (!failed) return output;

    if (STALL.test(output)) {
      if (CLAUDE_LIMIT.test(output) && isClaudeLabel(label)) {
        const wait = limitWait(output, Date.now(), 60);
        claudeResetAtMs = wait.untilMs;
        log(`Claude limit hit: ${wait.reason}`);
      }
      const next = nextAgentAfterStall(LABELS, agentIndex, output);
      if (next >= 0) {
        log(`Switching from ${label} to ${LABELS[next]} for ${phaseName}.`);
        agentIndex = next;
        continue;
      }
      if (
        !CURSOR_FALLBACK &&
        claudeResetAtMs !== undefined &&
        CLAUDE_LIMIT.test(output) &&
        isClaudeLabel(label)
      ) {
        throw new ClaudeLimitPause(phaseName);
      }
      throw new Error(`All agents stalled during ${phaseName}.`);
    }
    throw new Error(`${phaseName} failed: ${output.slice(-800)}`);
  }
}

// The agent can open the PR itself. Reuse it instead of a second "gh pr create".
function findOpenPrForBranch(branch: string): number | undefined {
  const out = gh([
    "pr",
    "list",
    "-R",
    REPO,
    "--head",
    branch,
    "--state",
    "open",
    "--json",
    "number",
    "-q",
    ".[0].number",
  ]).trim();
  return out ? Number(out) : undefined;
}

async function main(): Promise<void> {
  if (WEBHOOK_DRY_RUN) {
    await postLoopWebhook(
      {
        source: "sandcastle-loop",
        project: PROJECT,
        event: "loop_idle",
        at: new Date().toISOString(),
      },
      { dryRun: true },
    );
    return;
  }

  while (true) {
    const issues = listIssues();
    const openPrs = listOpenPrIssueNumbers();
    const hasTownLayoutOnMain = existsSync("docs/concept/town-layout.md");
    const nextIssue = selectNextReadyIssue(issues, {
      hasTownLayoutOnMain,
      openPrIssueNumbers: [...openPrs.keys()],
      skipArt: !ART_ASTRA,
      onlyArt: claudeLimitActive(),
    });

    if (!nextIssue && claudeLimitActive()) {
      const resetAt = claudeResetAtMs ?? Date.now();
      const waitMs = Math.max(
        1_000,
        Math.min(resetAt - Date.now(), IDLE_POLL_MINUTES * 60_000),
      );
      const note = `Claude limit is active and Cursor fallback is off; no art issue is ready. Wait ${Math.ceil(waitMs / 60_000)} min (Claude reset ${new Date(resetAt).toISOString()}).`;
      log(note);
      updateStatus("waiting", null, note);
      if (DRY_RUN) return;
      await new Promise((r) => setTimeout(r, waitMs));
      continue;
    }

    if (!nextIssue) {
      const openSandcastle = issues.filter(
        (i) =>
          i.state === "OPEN" &&
          i.labels.some((l) => l.toLowerCase() === "sandcastle"),
      );
      if (openSandcastle.length === 0) {
        updateStatus("done", null, "All Sandcastle issues are closed.");
        await postLoopWebhook({
          source: "sandcastle-loop",
          project: PROJECT,
          event: "done",
          at: new Date().toISOString(),
        });
        log("All Sandcastle issues are closed. Exiting.");
        return;
      }
      updateStatus(
        "idle",
        null,
        `No ready issues; polling again in ${IDLE_POLL_MINUTES} min.`,
      );
      await postLoopWebhook({
        source: "sandcastle-loop",
        project: PROJECT,
        event: "loop_idle",
        at: new Date().toISOString(),
      });
      if (DRY_RUN) return;
      await new Promise((r) => setTimeout(r, IDLE_POLL_MINUTES * 60_000));
      continue;
    }

    log(`Selected issue #${nextIssue.number}: ${nextIssue.title}`);
    updateStatus("selected", nextIssue.number, nextIssue.title);
    if (DRY_RUN) return;

    const existingPr = openPrs.get(nextIssue.number);
    const branch =
      existingPr?.headRefName ??
      `sandcastle/issue-${nextIssue.number}-${Date.now()}`;

    execFileSync("git", ["fetch", "origin", "main"], { stdio: "ignore" });
    const sandbox = await sandcastle.createSandbox({
      branch,
      baseBranch: "origin/main",
      sandbox: podman({ imageName: IMAGE, userns: "keep-id" }),
      hooks: {
        sandbox: {
          onSandboxReady: [{ command: "npm ci --no-audit --no-fund" }],
        },
      },
    });

    try {
      const implPrompt = `${readFileSync(".sandcastle/implement-prompt.md", "utf8")}\n\n# Issue #${nextIssue.number}: ${nextIssue.title}\n\n${nextIssue.body}`;
      const artAgents = chooseArtAgents(nextIssue.labels);
      if (artAgents) {
        log(
          `Art issue #${nextIssue.number}: implementer Cursor CLI (${artAgents.implementer}), reviewer ${artAgents.reviewerUsesCursor ? "Cursor CLI" : "Claude Code"} (${artAgents.reviewer}).`,
        );
      }
      await runAgentPhase(
        sandbox,
        "implementer",
        implPrompt,
        nextIssue.number,
        artAgents?.implementer,
      );

      const authorModel =
        artAgents?.implementer ?? modelOfLabel(LABELS[agentIndex] ?? LABELS[0]);
      const reviewModel = artAgents
        ? artAgents.reviewer
        : selectReviewerModel(authorModel, CURSOR_MODELS);
      if (reviewModel && (CURSOR_READY || artAgents)) {
        const revPrompt = `${readFileSync(".sandcastle/review-prompt.md", "utf8")}\n\n# Issue #${nextIssue.number}: ${nextIssue.title}\n\n${nextIssue.body}`;
        await runAgentPhase(
          sandbox,
          "reviewer",
          revPrompt,
          nextIssue.number,
          reviewModel,
        );
      }

      const precommit = await sandbox.exec("bash scripts/precommit.sh", {
        timeoutMs: 1_200_000,
      });
      if (precommit.exitCode !== 0) {
        for (let attempt = 1; attempt <= MAX_FIX_ATTEMPTS; attempt++) {
          const fixPrompt = `${readFileSync(".sandcastle/fix-prompt.md", "utf8")}\n\n${redactSecrets(precommit.stdout + "\n" + precommit.stderr, KNOWN_SECRETS).slice(-4000)}`;
          await runAgentPhase(
            sandbox,
            `fixer-${attempt}`,
            fixPrompt,
            nextIssue.number,
          );
          const recheck = await sandbox.exec("bash scripts/precommit.sh", {
            timeoutMs: 1_200_000,
          });
          if (recheck.exitCode === 0) break;
          if (attempt === MAX_FIX_ATTEMPTS) {
            gh([
              "issue",
              "edit",
              String(nextIssue.number),
              "-R",
              REPO,
              "--add-label",
              "loop-failed",
            ]);
            throw new Error(
              `Local checks still failing after ${MAX_FIX_ATTEMPTS} fix attempts.`,
            );
          }
        }
      }

      const dirty = execFileSync(
        "git",
        ["-C", sandbox.worktreePath, "status", "--porcelain"],
        {
          encoding: "utf8",
        },
      ).trim();
      if (dirty) {
        execFileSync("git", ["-C", sandbox.worktreePath, "add", "-A"]);
        execFileSync("git", [
          "-C",
          sandbox.worktreePath,
          "commit",
          "-m",
          `Save remaining work for #${nextIssue.number}`,
        ]);
      }
      execFileSync("git", ["push", "-u", "origin", branch], {
        stdio: "inherit",
      });
      const headSha = execFileSync(
        "git",
        ["-C", sandbox.worktreePath, "rev-parse", "HEAD"],
        {
          encoding: "utf8",
        },
      ).trim();

      let prNumber = existingPr?.number ?? findOpenPrForBranch(branch);
      if (!prNumber) {
        const prUrl = gh([
          "pr",
          "create",
          "-R",
          REPO,
          "--base",
          "main",
          "--head",
          branch,
          "--title",
          `${nextIssue.title} (#${nextIssue.number})`,
          "--body",
          `Closes #${nextIssue.number}\n\nVerified with scripts/precommit.sh.`,
        ]);
        prNumber = Number(prUrl.split("/").pop());
        log(`Opened PR #${prNumber}: ${prUrl}`);
        await postLoopWebhook({
          source: "sandcastle-loop",
          project: PROJECT,
          event: "pr_opened",
          issue: nextIssue.number,
          pr: prNumber,
          at: new Date().toISOString(),
        });
      }

      // Wait for the required CI job gate on the exact head SHA.
      const deadline = Date.now() + CI_WAIT_MINUTES * 60_000;
      let merged = false;
      while (Date.now() < deadline) {
        const jobs = getJobsForSha(headSha);
        const gate = evaluateMergeGate(jobs, headSha, REQUIRED_CI_JOBS);
        if (gate.ok) {
          if (AUTO_MERGE) {
            // The agent can open a draft PR. A draft cannot merge.
            try {
              gh(["pr", "ready", String(prNumber), "-R", REPO]);
            } catch {
              // Already ready for review.
            }
            gh([
              "pr",
              "merge",
              String(prNumber),
              "-R",
              REPO,
              "--squash",
              "--match-head-commit",
              headSha,
            ]);
            log(`Squash-merged PR #${prNumber} on SHA ${headSha}.`);
            merged = true;
          }
          break;
        }
        if (!gate.pending) {
          log(`CI failed on PR #${prNumber}: ${gate.reason}`);
          await postLoopWebhook({
            source: "sandcastle-loop",
            project: PROJECT,
            event: "ci_failed",
            issue: nextIssue.number,
            pr: prNumber,
            at: new Date().toISOString(),
          });
          break;
        }
        updateStatus("ci_wait", nextIssue.number, gate.reason);
        await new Promise((r) => setTimeout(r, 30_000));
      }

      if (!merged) {
        log(
          `PR #${prNumber} was not merged in this cycle; continuing to next poll.`,
        );
      }
    } catch (error) {
      if (!(error instanceof ClaudeLimitPause)) throw error;
      log(
        `${error.message} Go back to issue selection. Until the reset, the loop selects only art issues.`,
      );
    } finally {
      await sandbox.close();
    }
  }
}

main().catch(async (err) => {
  const msg = redactSecrets(
    err instanceof Error ? (err.stack ?? err.message) : String(err),
    KNOWN_SECRETS,
  );
  log(`Loop crashed: ${msg}`);
  updateStatus("crashed", null, msg.slice(0, 400));
  await postLoopWebhook({
    source: "sandcastle-loop",
    project: PROJECT,
    event: "loop_crashed",
    at: new Date().toISOString(),
  });
  process.exit(1);
});
