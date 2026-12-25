import assert from 'node:assert/strict';
import { copyFileSync, mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';
import { load } from 'js-yaml';

const script = fileURLToPath(new URL('../../scripts/publish-metrics.sh', import.meta.url));
function fixture() {
  const directory = mkdtempSync(join(tmpdir(), 'metrics-publisher-'));
  const cwd = join(directory, 'source');
  const remote = join(directory, 'remote.git');
  const bin = join(directory, 'bin');
  mkdirSync(cwd); mkdirSync(bin);
  function git(...args) {
    const result = spawnSync('git', args, { cwd, encoding: 'utf8' });
    assert.equal(result.status, 0, result.stderr);
    return result.stdout.trim();
  }
  git('init', '--bare', remote);
  git('init', '-b', 'main');
  git('config', 'user.email', 'test@example.invalid');
  git('config', 'user.name', 'Test');
  mkdirSync(join(cwd, 'docs/metrics'), { recursive: true });
  writeFileSync(join(cwd, 'docs/metrics/latest.json'), '{}\n');
  git('add', '.'); git('commit', '-m', 'Initial');
  git('remote', 'add', 'origin', remote); git('push', 'origin', 'main');
  const initial = git('rev-parse', 'HEAD');
  const calls = join(directory, 'gh-calls');
  writeFileSync(join(bin, 'gh'), `#!/usr/bin/env bash
printf '%s\\n' "$*" >> "$TEST_CALLS"
if [[ "$1 $2" == 'pr create' ]]; then
  echo 'https://github.com/example/site/pull/1'
fi
`, { mode: 0o755 });
  return {
    cwd, git, initial,
    change(file = 'docs/metrics/latest.json') { writeFileSync(join(cwd, file), '{"updated":true}\n'); },
    run() { return spawnSync('bash', [script], {
      cwd, encoding: 'utf8', env: { ...process.env, PATH: `${bin}:${process.env.PATH}`,
        GH_TOKEN: 'fixture-only', GITHUB_REPOSITORY: 'example/site',
        GITHUB_RUN_ID: '123', GITHUB_RUN_ATTEMPT: '1', TEST_CALLS: calls },
    }); },
    calls() { return readFileSync(calls, 'utf8'); },
    cleanup() { rmSync(directory, { recursive: true, force: true }); },
  };
}

test('publishes a metrics-only PR and requests protected auto-merge, leaving main untouched', () => {
  const f = fixture();
  try {
    f.change();
    const result = f.run();
    assert.equal(result.status, 0, result.stderr);
    assert.equal(f.git('rev-parse', 'origin/main'), f.initial);
    assert.equal(f.git('diff', '--name-only', 'origin/main', 'origin/automation/metrics-123-1'), 'docs/metrics/latest.json');
    assert.match(f.calls(), /pr create .*--base main --head automation\/metrics-123-1/);
    assert.match(f.calls(), /pr merge .*--auto --squash --match-head-commit [0-9a-f]{40}/);
    assert.doesNotMatch(f.calls(), /--admin/);
  } finally { f.cleanup(); }
});

test('unchanged reports do not create branches or PRs', () => {
  const f = fixture();
  try {
    assert.equal(f.run().status, 0);
    assert.equal(f.git('branch', '--show-current'), 'main');
    assert.equal(f.git('rev-parse', 'HEAD'), f.initial);
  } finally { f.cleanup(); }
});

test('rejects staged code and non-JSON metrics before pushing', () => {
  for (const file of ['unexpected.js', 'docs/metrics/unexpected.sh']) {
    const f = fixture();
    try {
      f.change(); f.change(file); f.git('add', file);
      const result = f.run();
      assert.notEqual(result.status, 0);
      assert.match(result.stderr, /Refusing to publish a non-metrics change/);
      assert.equal(f.git('branch', '--show-current'), 'main');
    } finally { f.cleanup(); }
  }
});

test('daily and manual exports all use the checked publishing path', () => {
  for (const file of ['daily-analytics.yml', 'ga4-export.yml', 'search-console.yml']) {
    const text = readFileSync(new URL(`../workflows/${file}`, import.meta.url), 'utf8');
    const workflow = load(text);
    const job = Object.values(workflow.jobs).find(job => job.steps.some(s => s.run === 'bash scripts/publish-metrics.sh'));
    assert.ok(job, file);
    assert.equal(job.steps.find(s => s.name === 'Checkout repository').with.token, '${{ secrets.DEPLOY_TOKEN }}');
    assert.equal(job.steps.find(s => s.run === 'bash scripts/publish-metrics.sh').env.GH_TOKEN, '${{ secrets.DEPLOY_TOKEN }}');
    assert.equal(workflow.concurrency.group, 'analytics-publishing');
    assert.doesNotMatch(text, /git push/);
  }
});

test('application audits continue daily independently of generated reports', () => {
  const audit = load(readFileSync(new URL('../workflows/dependency-audit.yml', import.meta.url), 'utf8'));
  assert.equal(audit.on.schedule[0].cron, '23 8 * * *');
  assert.deepEqual(audit.permissions, { contents: 'read' });
  assert.ok(audit.jobs.audit.steps.some(step => step.run === 'node scripts/audit-dependencies.mjs'
    && !step.if && !step['continue-on-error']));
});

test('verified reports update only sanitized JSON on the existing Pages commit without npm', () => {
  const deploy = load(readFileSync(new URL('../workflows/deploy.yml', import.meta.url), 'utf8'));
  const detect = deploy.jobs['detect-changes'];
  const publish = deploy.jobs['publish-metrics'];
  assert.equal(deploy.jobs['build-and-test'].if, "needs.detect-changes.outputs.pages_tip == ''");
  assert.equal(publish.if, "needs.detect-changes.outputs.pages_tip != ''");
  assert.equal(detect.steps.find(step => step.id === 'reports').if, "steps.metrics-diff.outputs.metrics_only == 'true'");
  assert.match(detect.steps.find(step => step.id === 'metrics-diff').run, /metrics-diff-check\.py --push/);
  assert.ok(![...detect.steps, ...publish.steps].some(step => /\bnpm\b/.test(step.run ?? '')));
  assert.ok(!publish.steps.some(step => step.uses?.startsWith('actions/checkout')));
  const update = publish.steps.find(step => step.env?.PAGES_TIP).run;
  assert.doesNotMatch(update, /--force/);

  const directory = mkdtempSync(join(tmpdir(), 'report-deploy-'));
  const site = join(directory, 'site');
  const remote = join(directory, 'pages.git');
  const out = join(directory, 'public-reports');
  const output = join(directory, 'output');
  const env = { ...process.env, RUNNER_TEMP: directory, GITHUB_OUTPUT: output,
    GIT_ALLOW_PROTOCOL: 'file', GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_COUNT: '2',
    GIT_CONFIG_KEY_0: `url.file://${remote}.insteadOf`,
    GIT_CONFIG_VALUE_0: 'https://github.com/Dbochman/dbochman.github.io.git',
    GIT_CONFIG_KEY_1: `url.file://${remote}.insteadOf`,
    GIT_CONFIG_VALUE_1: 'https://x-access-token:fixture@github.com/Dbochman/dbochman.github.io.git',
    DEPLOY_TOKEN: 'fixture', GIT_AUTHOR_NAME: 'test', GIT_COMMITTER_NAME: 'test',
    GIT_AUTHOR_EMAIL: 'fixture@example.invalid', GIT_COMMITTER_EMAIL: 'fixture@example.invalid' };
  function run(cwd, cmd, ...args) {
    const p = spawnSync(cmd, args, { env, cwd, encoding: 'utf8' });
    assert.equal(p.status, 0, p.stderr);
    return p.stdout.trim();
  }
  try {
    mkdirSync(join(site, 'scripts'), { recursive: true });
    mkdirSync(join(site, 'docs/metrics'), { recursive: true });
    for (const file of ['prepare-metrics-deploy.sh', 'copy-metrics-to-public.js']) {
      copyFileSync(new URL('../../scripts/' + file, import.meta.url), join(site, 'scripts', file));
    }
    writeFileSync(join(site, 'package.json'), '{"type":"module"}');
    const git = (...args) => run(site, 'git', ...args);
    git('init', '-b', 'main');
    const commit = () => {
      git('add', '.');
      git('commit', '-m', 'fixture');
      return git('rev-parse', 'HEAD');
    };
    env.BASE_SHA = commit();
    writeFileSync(join(site, 'build-info.json'), JSON.stringify({ sha: env.BASE_SHA }));
    writeFileSync(join(site, 'index.html'), 'previous application');
    env.PAGES_TIP = commit();
    git('clone', '--bare', site, remote);
    for (const file of ['ga4-history', 'ga4-blog-daily', 'github-billing-history', 'latest']) {
      writeFileSync(join(site, 'docs/metrics', file + '.json'), '{}');
    }
    writeFileSync(join(site, 'docs/metrics/search-console-history.json'), '[{"topQueries":["private"],"summary":{}}]');
    env.GITHUB_SHA = commit();
    run(site, 'bash', 'scripts/prepare-metrics-deploy.sh');
    assert.equal(readFileSync(output, 'utf8').trim(), 'pages_tip=' + env.PAGES_TIP);
    writeFileSync(join(out, 'index.html'), 'unexpected file');
    run(out, 'bash', '-c', update);
    const pages = (...args) => run(remote, 'git', ...args);
    assert.equal(pages('rev-parse', 'main^'), env.PAGES_TIP);
    assert.equal(pages('show', 'main:index.html'), 'previous application');
    assert.equal(pages('show', 'main:metrics/search-console-history.json').includes('topQueries'), false);
    const marker = JSON.parse(pages('show', 'main:build-info.json'));
    assert.equal(marker.sha, env.GITHUB_SHA);
    assert.equal(marker.appSha, env.BASE_SHA);
    assert.equal(spawnSync('bash', ['-c', update], { env, cwd: out }).status, 1);
    writeFileSync(output, '');
    run(site, 'bash', 'scripts/prepare-metrics-deploy.sh');
    assert.equal(readFileSync(output, 'utf8'), '', 'unmatched application revision needs the full build');
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});
