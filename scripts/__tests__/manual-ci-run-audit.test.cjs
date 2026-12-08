const assert = require('node:assert/strict');
const test = require('node:test');

const {
  ALLOWLISTED_NON_MANUAL_RUNS,
  buildSummary,
  isAllowlistedNonManualRun,
  renderMarkdown,
} = require('../manual-ci-run-audit.cjs');

test('allowlist includes exactly the approved automation exceptions', () => {
  assert.deepEqual(
    ALLOWLISTED_NON_MANUAL_RUNS.map((rule) => ({
      event: rule.event,
      workflowName: rule.workflowName,
      headBranch: rule.headBranch,
    })),
    [
      {
        event: 'pull_request',
        workflowName: 'CNC Sync Policy',
        headBranch: undefined,
      },
      {
        event: 'schedule',
        workflowName: 'Dependency Health',
        headBranch: undefined,
      },
      {
        event: 'pull_request',
        workflowName: 'CI',
        headBranch: undefined,
      },
      {
        event: 'push',
        workflowName: 'CI',
        headBranch: 'master',
      },
    ],
  );
});

test('buildSummary counts allowlisted and unexpected non-manual runs separately', () => {
  const runs = [
    {
      databaseId: 1,
      event: 'workflow_dispatch',
      workflowName: 'CI',
      createdAt: '2026-12-08T10:00:00Z',
      headBranch: 'main',
      conclusion: 'success',
    },
    {
      databaseId: 2,
      event: 'pull_request',
      workflowName: 'CNC Sync Policy',
      createdAt: '2026-12-08T10:01:00Z',
      headBranch: 'feature/a',
      conclusion: 'success',
    },
    {
      databaseId: 3,
      event: 'schedule',
      workflowName: 'Dependency Health',
      createdAt: '2026-12-08T10:01:30Z',
      headBranch: 'main',
      conclusion: 'success',
    },
    {
      databaseId: 4,
      event: 'pull_request',
      workflowName: 'Other Workflow',
      createdAt: '2026-12-08T10:02:00Z',
      headBranch: 'feature/b',
      conclusion: 'success',
    },
    {
      databaseId: 5,
      event: 'pull_request',
      workflowName: 'CI',
      createdAt: '2026-12-08T10:03:00Z',
      headBranch: 'feature/c',
      conclusion: 'success',
    },
    {
      databaseId: 6,
      event: 'push',
      workflowName: 'CI',
      createdAt: '2026-12-08T10:04:00Z',
      headBranch: 'master',
      conclusion: 'success',
    },
  ];

  const summary = buildSummary(runs, '2026-12-08T09:59:00Z');

  assert.equal(summary.totalRuns, 6);
  assert.equal(summary.nonManualRunCount, 5);
  assert.equal(summary.allowlistedNonManualRunCount, 4);
  assert.equal(summary.unexpectedRunCount, 1);
  assert.deepEqual(
    summary.allowlistedNonManualRuns.map((run) => run.databaseId),
    [2, 3, 5, 6],
  );
  assert.deepEqual(
    summary.unexpectedRuns.map((run) => run.databaseId),
    [4],
  );
  assert.match(renderMarkdown(summary, 50), /`push` for `CI` on `master`/);
});

test('isAllowlistedNonManualRun returns false for non-matching workflow', () => {
  const run = {
    event: 'pull_request',
    workflowName: 'Random Workflow',
  };

  assert.equal(isAllowlistedNonManualRun(run), false);
});

test('CI exceptions reject pushes outside master and events outside push and pull_request', () => {
  const unexpectedRuns = [
    { event: 'push', workflowName: 'CI', headBranch: 'main' },
    { event: 'push', workflowName: 'CI' },
    { event: 'schedule', workflowName: 'CI', headBranch: 'master' },
    { event: 'push', workflowName: 'Other Workflow', headBranch: 'master' },
  ];

  for (const run of unexpectedRuns) {
    assert.equal(isAllowlistedNonManualRun(run), false, JSON.stringify(run));
  }
});
