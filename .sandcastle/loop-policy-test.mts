import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  REQUIRED_CI_JOBS,
  agentBeforePhase,
  containsSecretLeak,
  evaluateMergeGate,
  isDisallowedCursorModel,
  nextAgentAfterStall,
  parseBlockedBy,
  postLoopWebhook,
  redactSecrets,
  selectNextReadyIssue,
  selectReviewerModel,
  chooseArtAgents,
} from "./loop-policy.mts";

// 1. Deterministic secret redaction test (invented token, never printed).
{
  const fakePat = [
    "github",
    "pat",
    "11FAKE0000000000000000_00000000000000000000",
  ].join("_");
  const sampleLog = `[loop] push failed with token ${fakePat} and Authorization: Bearer secret-xyz`;
  assert.equal(
    containsSecretLeak(sampleLog, [fakePat]),
    true,
    "unredacted sample log must fail",
  );
  const cleaned = redactSecrets(sampleLog, [fakePat]);
  assert.equal(
    containsSecretLeak(cleaned, [fakePat]),
    false,
    "redacted log must pass",
  );
  assert.equal(cleaned.includes(fakePat), false);
}

// 2. The loop requires only the final CI job gate. The local checks manifest keeps its own checks.
{
  assert.deepEqual([...REQUIRED_CI_JOBS], ["gate"]);
  const checksJson = JSON.parse(
    readFileSync(".sandcastle/checks.json", "utf8"),
  ) as {
    checks: [string, string][];
  };
  assert.ok(checksJson.checks.length > 0, "local checks manifest is not empty");
}

// 3. Issue selection, Blocked by #N, loop-failed, and town-layout.md guard.
{
  assert.deepEqual(
    parseBlockedBy("Intro\nBlocked by #2\nBlocked by #8\n"),
    [2, 8],
  );
  const issues = [
    {
      number: 2,
      title: "CI",
      body: "",
      labels: ["Sandcastle", "priority: critical"],
      state: "CLOSED" as const,
    },
    {
      number: 3,
      title: "Title",
      body: "Blocked by #2",
      labels: ["Sandcastle", "priority: high"],
      state: "OPEN" as const,
    },
    {
      number: 4,
      title: "Name",
      body: "Blocked by #3",
      labels: ["Sandcastle", "priority: high"],
      state: "OPEN" as const,
    },
    {
      number: 9,
      title: "Map",
      body: "Blocked by #2",
      labels: ["Sandcastle", "priority: critical"],
      state: "OPEN" as const,
    },
    {
      number: 10,
      title: "Failed",
      body: "",
      labels: ["Sandcastle", "priority: critical", "loop-failed"],
      state: "OPEN" as const,
    },
  ];
  assert.equal(
    selectNextReadyIssue(issues, { hasTownLayoutOnMain: false })?.number,
    3,
  );
  assert.equal(
    selectNextReadyIssue(issues, { hasTownLayoutOnMain: true })?.number,
    9,
  );
  assert.equal(
    selectNextReadyIssue(issues, {
      hasTownLayoutOnMain: true,
      openPrIssueNumbers: [3],
    })?.number,
    3,
  );
}

// 4. Model rules: disallowed models, fallback chain, reset return, different-LLM review.
{
  assert.equal(isDisallowedCursorModel("composer-2.5"), true);
  assert.equal(isDisallowedCursorModel("grok-4.7-high"), true);
  assert.equal(isDisallowedCursorModel("gpt-6.3-astra-high-fast"), true);
  assert.equal(isDisallowedCursorModel("claude-opus-5-6-high"), false);
  assert.equal(isDisallowedCursorModel("gpt-6.3-astra-high"), false);

  const labels = [
    "Claude Code (claude-sonnet-5-5)",
    "Cursor CLI (claude-opus-5-6-high)",
    "Cursor CLI (gpt-6.3-astra-high)",
  ];
  assert.equal(
    nextAgentAfterStall(labels, 0, "You've hit your 5-hour limit"),
    1,
  );
  assert.equal(
    nextAgentAfterStall(labels, 0, "crun: error creating container"),
    -1,
  );
  assert.equal(agentBeforePhase(labels, 1, 1000, 1500), 0);
  assert.equal(
    selectReviewerModel("claude-opus-5-6-high", [
      "claude-opus-5-6-high",
      "gpt-6.3-astra-high",
    ]),
    "gpt-6.3-astra-high",
  );
  assert.equal(
    selectReviewerModel("gpt-6.3-astra-high", [
      "claude-opus-5-6-high",
      "gpt-6.3-astra-high",
    ]),
    "claude-opus-5-6-high",
  );
}

// 5. Merge gate: the job gate, skipped allowed, rejected states, wrong head SHA.
{
  const sha = "abc1234";
  const allGreen = REQUIRED_CI_JOBS.map((name) => ({
    name,
    status: "completed",
    conclusion: "success",
    headSha: sha,
  }));
  assert.equal(evaluateMergeGate(allGreen, sha).ok, true);
  assert.equal(evaluateMergeGate(allGreen, "other-sha").ok, false);

  const withFailure = allGreen.map((j) =>
    j.name === "gate" ? { ...j, conclusion: "failure" } : j,
  );
  const failRes = evaluateMergeGate(withFailure, sha);
  assert.equal(failRes.ok, false);
  assert.equal(failRes.pending, false);

  const withPending = allGreen.map((j) =>
    j.name === "gate" ? { ...j, status: "in_progress" } : j,
  );
  const pendRes = evaluateMergeGate(withPending, sha);
  assert.equal(pendRes.ok, false);
  assert.equal(pendRes.pending, true);
}

// 6. Webhook dry-run prints "would POST" without sending.
{
  const lines: string[] = [];
  const sent = await postLoopWebhook(
    {
      source: "sandcastle-loop",
      project: "miasteczko",
      event: "loop_idle",
      at: "2027-01-01T19:00:00Z",
    },
    {
      url: "https://api2.cursor.sh/automations/webhook/0704d90e-6e13-56d8-b31e-deae26af9ac2",
      dryRun: true,
      logger: (m) => lines.push(m),
    },
  );
  assert.equal(sent, false);
  assert.equal(lines.length, 1);
  assert.match(lines[0] ?? "", /^would POST /);
}

// 7. Art label selects Astra as implementer and Opus as reviewer.
{
  const art = chooseArtAgents(["Sandcastle", "art"]);
  assert.equal(art?.implementer, "gpt-6.3-astra-high");
  assert.equal(art?.implementerUsesCursor, true);
  assert.equal(art?.reviewer, "claude-opus-5-6-high");
  assert.equal(art?.reviewerUsesCursor, true);
  assert.equal(chooseArtAgents(["Sandcastle", "priority: critical"]), null);
}

// 8. skipArt holds art issues.
{
  const issues = [
    {
      number: 50,
      title: "art",
      body: "",
      state: "OPEN",
      labels: ["sandcastle", "art"],
    },
    {
      number: 51,
      title: "code",
      body: "",
      state: "OPEN",
      labels: ["sandcastle"],
    },
  ];
  assert.equal(
    selectNextReadyIssue(issues, { hasTownLayoutOnMain: true, skipArt: true })
      ?.number,
    51,
  );
}

// 9. onlyArt keeps only ready issues with the art label.
{
  const issues = [
    {
      number: 60,
      title: "code",
      body: "",
      state: "OPEN" as const,
      labels: ["Sandcastle", "priority: critical"],
    },
    {
      number: 61,
      title: "art",
      body: "",
      state: "OPEN" as const,
      labels: ["Sandcastle", "art"],
    },
    {
      number: 62,
      title: "blocked art",
      body: "Blocked by #60",
      state: "OPEN" as const,
      labels: ["Sandcastle", "art"],
    },
  ];
  assert.equal(
    selectNextReadyIssue(issues, { hasTownLayoutOnMain: true })?.number,
    60,
  );
  assert.equal(
    selectNextReadyIssue(issues, { hasTownLayoutOnMain: true, onlyArt: true })
      ?.number,
    61,
  );
  assert.equal(
    selectNextReadyIssue([issues[0]!], {
      hasTownLayoutOnMain: true,
      onlyArt: true,
    }),
    null,
  );
  assert.equal(
    selectNextReadyIssue(issues, {
      hasTownLayoutOnMain: true,
      onlyArt: true,
      skipArt: true,
    }),
    null,
  );
}

console.log("All loop-policy tests passed.");
