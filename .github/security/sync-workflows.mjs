// Generate the offline first step: a local composite action needs checkout first.
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { load } from 'js-yaml';

const directory = new URL('../workflows/', import.meta.url);
const source = readFileSync(new URL('bootstrap.py', import.meta.url), 'utf8').trimEnd();
const exception = readFileSync(new URL('pr-validation-exception.py', import.meta.url), 'utf8').trimEnd();
const blogDiff = readFileSync(new URL('blog-diff-check.py', import.meta.url), 'utf8').trimEnd();
const prepare = readFileSync(new URL('pr-prepare.sh', import.meta.url), 'utf8').replace(
  '# BLOG_DIFF_GATE (inlined by sync-workflows.mjs before checkout)',
  `python3 - <<'PY'\n${blogDiff}\nPY`);
function bootstrapCommand(filename) {
  const script = filename === 'pr-checks.yml'
    ? source.replace('if __name__ == "__main__":\n    main()',
      `${exception}\n\nif __name__ == "__main__":\n    main(exception=allow_pr_validation_exception)`)
    : source;
  return `python3 - <<'PY'\n${script}\nPY\n`;
}
function bootstrapBlock(command) { return [
  '      # BEGIN GENERATED TLS BOOTSTRAP — .github/security/sync-workflows.mjs',
  '      - &tls-bootstrap',
  '        id: tls',
  '        name: Bootstrap CI trust (offline)',
  '        timeout-minutes: 2',
  '        shell: bash',
  '        run: |',
  ...command.trimEnd().split('\n').map(line => `          ${line}`.trimEnd()),
  '      # END GENERATED TLS BOOTSTRAP',
].join('\n'); }
const prepareBlock = [
  '      # BEGIN GENERATED PR PREPARE',
  '      - name: Prepare reviewed source and patched Node',
  '        shell: bash',
  '        timeout-minutes: 5',
  '        run: |',
  ...prepare.trimEnd().split('\n').map(line => `          ${line}`.trimEnd()),
  '      # END GENERATED PR PREPARE',
].join('\n');
let stale = false;
for (const filename of readdirSync(directory).filter(name => name.endsWith('.yml'))) {
  const path = new URL(filename, directory);
  const original = readFileSync(path, 'utf8');
  const command = bootstrapCommand(filename);
  const block = bootstrapBlock(command);
  let result = original.replace(/      # BEGIN GENERATED TLS BOOTSTRAP[^\n]*\n[\s\S]*?      # END GENERATED TLS BOOTSTRAP\n/g, '')
    .replace(/      - \*tls-bootstrap\n/g, '');
  if (!load(result).env) {
    result = result.replace(/^jobs:/m, 'env:\n  NODE_OPTIONS: --use-openssl-ca\n  NODE_USE_SYSTEM_CA: "0"\n  NODE_EXTRA_CA_CERTS: ""\n\njobs:');
  }
  let first = true;
  const multipleJobs = Object.keys(load(result).jobs).length > 1;
  result = result.replace(/^    steps:\n/gm, match => {
    const insertion = first ? (multipleJobs ? block : block.replace('- &tls-bootstrap', '-')) : '      - *tls-bootstrap';
    first = false;
    return `${match}${insertion}\n`;
  });
  if (filename === 'pr-checks.yml') {
    result = result.replace(/      # BEGIN GENERATED PR PREPARE\n[\s\S]*?      # END GENERATED PR PREPARE/g, prepareBlock);
  }
  // Failure/always handlers must not make credential-bearing calls if trust
  // preparation failed. Preserve their original behavior after a good bootstrap.
  result = result.replace(/^        if: (.+)$/gm, (line, condition) => {
    if (!/\b(always|failure|cancelled)\(/.test(condition) || condition.includes('steps.tls.outcome')) return line;
    const expression = condition.replace(/^\$\{\{\s*|\s*\}\}$/g, '');
    return "        if: ${{ (" + expression + ") && steps.tls.outcome == 'success' }}";
  });
  const workflow = load(result);
  if (filename === 'pr-checks.yml') {
    const trigger = workflow.on?.pull_request;
    if (!trigger || trigger.paths || trigger['paths-ignore'] ||
        !['opened', 'synchronize', 'reopened'].every(event => trigger.types?.includes(event)) ||
        !workflow.jobs.test || workflow.jobs.test.name || workflow.jobs.test['continue-on-error'] ||
        workflow.jobs.test.if !== "github.event.action != 'closed'") {
      throw new Error('Required test check must run on every open PR revision');
    }
    const job = workflow.jobs.test;
    if (JSON.stringify(workflow.permissions) !== '{}' ||
        Object.keys(workflow.jobs).join() !== 'test' || job.permissions || job.environment ||
        job['timeout-minutes'] !== 30 || /\$\{\{[^}]*\bsecrets\b/.test(result) ||
        job.steps.some(step => step.uses) ||
        job.steps[1]?.run !== prepare ||
        job.env?.PR_339_APPROVED_HEAD !== '${{ vars.PR_339_APPROVED_HEAD }}' ||
        job.env?.PR_339_APPROVED_BASE !== '${{ vars.PR_339_APPROVED_BASE }}') {
      throw new Error('PR exception requires run-only, permissionless validation without secrets, caches or publishing');
    }
    for (const key of ['PR_340_APPROVED_HEAD', 'PR_340_APPROVED_BASE',
      'BLOG_APPROVED_PR', 'BLOG_APPROVED_HEAD', 'BLOG_APPROVED_BASE']) {
      if (job.env?.[key] !== '${{ vars.' + key + ' }}') {
        throw new Error('PR exception requires operator-approved revision variables');
      }
    }
    const install = job.steps.findIndex(step => step.run === 'npm ci');
    const metricsDiff = job.steps[install - 1];
    const application = "steps.metrics-diff.outputs.metrics_only != 'true'";
    if (install !== 3 || metricsDiff?.id !== 'metrics-diff' || metricsDiff['continue-on-error'] ||
        metricsDiff.if !== "github.event.pull_request.head.repo.full_name == github.repository && startsWith(github.event.pull_request.head.ref, 'automation/metrics-')" ||
        metricsDiff.env?.BASE_SHA !== '${{ github.event.pull_request.base.sha }}' ||
        metricsDiff.env?.HEAD_SHA !== '${{ github.event.pull_request.head.sha }}' ||
        metricsDiff.env?.HEAD_REF !== '${{ github.event.pull_request.head.ref }}' ||
        metricsDiff.run !== [
          'set -euo pipefail',
          '[[ "$BASE_SHA" =~ ^[0-9a-f]{40}$ ]]',
          'git -c credential.helper= fetch --no-tags --depth=1 origin "$BASE_SHA"',
          'git show "$BASE_SHA:.github/security/metrics-diff-check.py" | python3 -I -', '',
        ].join('\n') || job.steps[install].if !== application) {
      throw new Error('Metrics validation requires a verified generated-data diff from the PR base');
    }
    if (job.steps[install + 1]?.run !== 'node .github/security/blog-content-check.mjs' ||
        job.steps[install + 1].if !== application || job.steps[install + 1]['continue-on-error'] ||
        /BLOG_CONTENT_GATE:|BLOG_CONTENT_FILES:/.test(result)) {
      throw new Error('Blog Markdown gate must follow install before any content execution');
    }
    if (job.steps.slice(install).some(step => step.if !== application || step['continue-on-error'])) {
      throw new Error('Only verified metrics may skip application validation');
    }
    for (const required of ['npm ci', 'node scripts/audit-dependencies.mjs', 'npm run lint',
      'npm run typecheck', 'npm test', 'npm run build', 'npm run check-bundle-budget',
      'node --test .github/codex/review-workflow.test.mjs',
      'node --test .github/security/test_prerender.mjs',
      'node --test .github/security/test_blog_content.mjs',
      'node --test .github/security/test_metrics_publishing.mjs',
      'node --test .github/security/test_dependency_audit.mjs',
      "python3 -m unittest discover -s .github/security -p 'test_*.py'",
      'BASE_URL=http://localhost:4173 npx playwright test --grep @smoke',
      'node .github/security/probe.mjs']) {
      if (!job.steps.some(step => step.run?.split('\n').includes(required) &&
          step.if === application && !step['continue-on-error'])) {
        throw new Error(`Missing required PR validation: ${required}`);
      }
    }
  }
  if (workflow.env.NODE_OPTIONS !== '--use-openssl-ca' ||
      workflow.env.NODE_USE_SYSTEM_CA !== '0' || workflow.env.NODE_EXTRA_CA_CERTS !== '') {
    throw new Error(`Unexpected Node trust settings: ${filename}`);
  }
  for (const [name, job] of Object.entries(workflow.jobs)) {
    if (!['ubuntu-latest', 'ubuntu-24.04'].includes(job['runs-on']) ||
        job.steps?.[0]?.run !== command || job.steps[0].id !== 'tls' || job.steps[0].if || job.steps[0]['continue-on-error']) {
      throw new Error(`Unsupported/unprotected job: ${filename}:${name}`);
    }
    for (const step of job.steps.slice(1)) {
      if (step.uses?.startsWith('actions/setup-node@') && step.with?.['node-version'] !== '24.22.1') {
        throw new Error(`Unpinned/affected build Node: ${filename}:${name}`);
      }
      if (/\b(always|failure|cancelled)\(/.test(step.if ?? '') && !step.if.includes("steps.tls.outcome == 'success'")) {
        throw new Error(`Unguarded failure handler: ${filename}:${name}`);
      }
    }
    for (const env of [job.env, ...job.steps.map(step => step.env)]) {
      if (env && Object.keys(env).some(key => /^(NODE_OPTIONS|NODE_USE_SYSTEM_CA|NODE_EXTRA_CA_CERTS|SSL_CERT_FILE|SSL_CERT_DIR)$/.test(key))) {
        throw new Error(`Trust override in ${filename}:${name}`);
      }
    }
  }
  if (original !== result) {
    stale = true;
    if (!process.argv.includes('--check')) writeFileSync(path, result);
    else console.error(`Stale TLS bootstrap: ${fileURLToPath(path)}`);
  }
}
if (stale && process.argv.includes('--check')) process.exitCode = 1;
