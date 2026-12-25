# CI TLS trust during the eMudhra incident

## Recovery assessment (October 31, 2026)

Owner authorized restoring validation/deployment after a guarded hosted check,
and repairing analytics publishing. Rerun 40153659174 (attempt 2) verified runner
2.338.2 and its actual action Node **24.22.1**. The runtime and live trust checks
passed without an exception. Full validation stopped on newly published npm
advisories; the recovery revision patches those dependencies and must pass
required PR checks before deployment is restored. The runtime gate is unchanged.

Analytics collection and its publishing policy are separate concerns. Daily and
manual exporters now use `scripts/publish-metrics.sh`: only generated
`docs/metrics/*.json` changes are pushed to a new automation branch, then a PR
requests squash auto-merge after required checks. No direct-main push or admin
bypass is used. `DEPLOY_TOKEN` is retained so PR creation triggers validation
and merging triggers deployment. Repository auto-merge must be enabled; strict
required `test` checking and administrator enforcement remain in place. Concurrent
exports are serialized. A PR blocked by a newer main revision needs its branch
updated and checks rerun; failed checks leave it open for inspection.

For a same-repository automation PR, the required check can verify the exact
GitHub merge tree against its base using the classifier from that base.
Only changes to existing, regular JSON reports on the generated metrics
allowlist qualify. The required `test` job validates report structure, timestamps,
history ordering and blog coverage using Python and Git before installing npm
dependencies. A malformed report fails. A missing or negative classification
selects the full application checks, including the blocking dependency audit.
Every application PR and mixed change follows that path. The separate read-only
`dependency-audit.yml` runs the same audit daily at 08:23 UTC and on demand.

Deployment rechecks the complete push. When the live Pages repository matches
the source base, the standalone copier strips search queries. An isolated job
adds only public JSON and the updated build marker to the deployed tree with a
fast-forward push. It checks the Pages tip again before publishing and compares
the public files against the artifact. A mismatched base selects a complete
build to avoid dropping a previous application change. The marker's `sha` tracks
the latest deployment, while `appSha` and `builtAt` identify the reused build.
The dashboard prerenders a loading state and reads reports at runtime.

The daily workflow checks the public GA4 files and reports freshness or
endpoint failures through its existing analytics incident when the published
data is over 48 hours old or its freshness cannot be verified.

### Dependency audit disposition

`scripts/audit-dependencies.mjs` runs the full npm audit, including development
dependencies and low-severity findings. It fails on audit errors and every
unreviewed advisory. Its non-applicability disposition is **GHSA-g3hv-75wg-m249 on installed
and lockfile-pinned minimatch 3.1.4** (ESLint's legacy dependency).

The [advisory](https://github.com/advisories/GHSA-g3hv-75wg-m249) describes
`firstPhasePreProcess()` with `optimizationLevel >= 2`; the
[3.1.4 implementation](https://github.com/isaacs/minimatch/blob/v3.1.4/minimatch.js)
has neither this method nor this option. Its broad affected-version range also
flags this legacy implementation. Modern minimatch instances are upgraded to
11.0.1, rather than excepted. Any different advisory, changed legacy version,
installed/locked mismatch, or incomplete audit fails validation. Tests cover
these boundaries. Remove the disposition when ESLint drops the legacy dependency
or the advisory metadata is corrected. Satori, glob, follow-redirects, and Joi
are upgraded to patched versions; their findings are not excepted.

Until **2026-11-25T00:00:00Z**, the exact installed/locked picomatch 4.0.5
finding GHSA-fc5q-39xc-vjpf also has a temporary exposure-reviewed exception.
It is a real vulnerability, not a false positive. The exception requires the
source/configuration/lockfile fingerprint in `picomatch-review.json` to match.
See [the exposure review](PICOMATCH-REVIEW.md) for call paths, evidence, limits,
expiry, and removal criteria. A changed fingerprint requires a fresh review;
do not regenerate it merely to make CI pass.

The dated hold and exceptions below record the incident response. They do not
require retaining a blanket shutdown after verified recovery. The expired
October 24 exception paths cannot authorize current runs. Precompile Content
and Sync Changelog still push main directly and remain paused pending their
own publishing migration; their redesign is outside analytics recovery.

Every Ubuntu job starts with an offline bootstrap, before checkout, GitHub API
actions, setup-node, npm, or credential-bearing scripts. It filters the runner's
existing CA bundle by three public-key hashes (AAA Certificate Services and the
two emSign G3 roots), matching Homebrew's 2026-10-20 mitigation. It never fetches
trust material over the connection it is trying to repair, installs packages,
uses sudo, or edits the runner's system trust store.
Failure/always upload and notification steps also require a successful trust
bootstrap; they cannot bypass it when reporting another step's failure.

Provenance: [Homebrew formula](https://github.com/Homebrew/homebrew-core/blob/HEAD/Formula/c/ca-certificates.rb),
[Node blocklist fix](https://github.com/nodejs/node/pull/66871),
[incident canaries](https://emudhra.we-have-a-problem.com/).

The job selects the filtered file for OpenSSL, curl, Git, Requests, pip and
gRPC; an empty CA directory prevents OpenSSL/Git from finding excluded roots
through hashed directory lookup. Workflow-level `NODE_OPTIONS=--use-openssl-ca`
selects this trust for JavaScript actions and setup-node's Node. Extra/system CA
augmentation is disabled. GitHub explicitly forbids exporting `NODE_OPTIONS`
through `GITHUB_ENV`; it belongs in YAML. No verification-disable flag is used.

## Node security floor (October 21, 2026)

Before writing any environment settings, the offline bootstrap follows its Linux
parent process chain to `Runner.Worker` and checks that worker's
`externals/node24/bin/node`. It requires Node 24.22.1 or a later stable 24.x release.
Missing ownership evidence, an affected version, or an unknown build fails the
job before JavaScript actions run. Existing failure handlers remain gated on
bootstrap success. No runner binaries are replaced and no network is needed.

This blocks hosted runners that have not received the vendor fix, except for
the explicitly approved, expiring PR-only path documented below.
The runner itself and action preparation before the first step are outside this
gate; it does not claim to secure all of GitHub's infrastructure. The currently
pinned actions use the runner's Node 24 execution path. Review that contract when
changing action versions or introducing container/composite actions.

`setup-node` separately selects exactly 24.22.1 in the other workflows. PR checks
now acquire a checksum-pinned 24.22.1 with curl, avoiding JavaScript actions.
Neither approach patches GitHub's bundled action runtime. Outside the scoped
exception below, do not relax the first-step gate to make CI green. Verify a new
hosted run after publication before claiming rollout.

Sources: [Node security releases](https://nodejs.org/en/blog/vulnerability/october-2026-security-releases),
[runner executable selection](https://github.com/actions/runner/blob/v2.338.0/src/Runner.Worker/Handlers/NodeScriptActionHandler.cs).

`bootstrap.py` is the canonical source. A local composite action would require
checkout first, so `sync-workflows.mjs` embeds it into each workflow, with YAML
anchors sharing it between that workflow's jobs. The generator's `--check` mode
enforces identical first steps and rejects later Node/OpenSSL trust overrides.

```sh
node .github/security/sync-workflows.mjs
node .github/security/sync-workflows.mjs --check
node --test .github/security/test_sync_workflows.mjs
python3 -m unittest discover -s .github/security -p 'test_*.py'
node .github/security/probe.mjs
```

PR CI checks both Node `https` and `fetch` against all 12 incident canaries and
two normal controls. Network failures, expiry/hostname errors, and unexpected
acceptance fail the check; they are never reported as successful protection.
This temporary live test depends on the researcher keeping those canaries
available. If they change or disappear, investigate and replace the check in a
reviewed PR rather than treating a timeout as a pass.

## Limits and removal

### October 21 operational hold

Hosted run `39699339521` confirmed action Node **24.21.0**, so the gate blocked
checkout. All 13 repository-owned workflows were then disabled to stop scheduled
main-branch jobs using the older unguarded configuration. The static site remains
available; automated updates, analytics and reviews are paused. GitHub-managed
Dependabot and external provider builds are not covered by this hold.

The October 24 PR-only exception below supersedes this hold only for its named
validation job. Deployment, scheduled jobs and credential-bearing reviews remain
held; a passing exception run is not evidence of a patched hosted runner.

To restore normal service, first obtain vendor evidence of a patched runner. An attended
validation may temporarily enable only a selected workflow and run the guarded
PR revision, never the old main revision. Confirm the actual action runtime and
all required checks, then merge the guarded changes before restoring schedules
and the other previously enabled workflows. If validation still fails, disable
that workflow again. Do not remove the version gate or replace runner binaries
to work around this hold. The operator retained the prior workflow states in
the protected deployment record.

### October 24 temporary PR-validation exception

Owner: Dylan Bochman. Approved October 24, 2026, to unblock **validation only**.
Review: **October 25, 2026 at 10:00 America/New_York (14:00 UTC)**.
Hard expiry: **October 26, 2026 at 10:00 America/New_York (14:00 UTC)**.
No automatic renewal. The first-step Python policy rejects new exception runs
from 13:30 UTC on expiry day, reserving the enforced 30-minute job timeout.
Reruns evaluate the current clock, not the original event timestamp. Patched
runners can continue under the normal strict policy after expiry.

Scope is exactly `Dbochman/personal-website`, PR **#339**, head branch
`fix/node-security-runtime`, base `main`, workflow `pr-checks.yml`, job `test`,
and runner action Node **24.21.0**. Forks, other versions, push/dispatch/target
events and deployment jobs cannot use it. The event's full head and base commit
hashes must match separately maintained repository variables
`PR_339_APPROVED_HEAD` and `PR_339_APPROVED_BASE`. The operator sets these only
after reviewing that revision and base; absent or stale approval fails closed.
A new commit or base change requires another attended review and approval update.
Do not derive approval from the event itself or enable a job on old main.

Assessment found `createBrotliDecompress` in both pinned actions' bundled
Undici code: [checkout source](https://github.com/actions/checkout/blob/3d3c42e5aac5ba805825da76410c181273ba90b1/dist/index.js)
and [setup-node source](https://github.com/actions/setup-node/blob/820762786026740c76f36085b0efc47a31fe5020/dist/setup/index.js).
That establishes decoder code presence, not attacker control of a response.
The exception therefore avoids **all JavaScript actions** rather than relying
on their network responses being benign:

- Explicit `permissions: {}`, no secrets expressions or GitHub environment,
  no repository token passed to Git, no persisted checkout credentials.
- Git fetches the exact GitHub-provided merge SHA from the fixed public source
  repository. It does not consume a PR-supplied remote URL.
- curl uses the filtered CA bundle to fetch Node 24.22.1 from nodejs.org with
  HTTPS-only, bounded timeouts and no redirects. The archive SHA-256 is pinned
  from the official [release checksums](https://nodejs.org/dist/v24.22.1/SHASUMS256.txt).
  Extraction follows checksum validation; the executable version is checked.
- No shared cache reads/writes or artifact upload/download. All audit, lint,
  typecheck, unit, full build, budget, live trust and browser smoke checks remain.
- The workflow generator verifies the special bootstrap exists only in PR
  checks. All other generated workflows call the strict default bootstrap.

Residual risk: the runner control plane and internal operations remain vendor
managed and outside our first-step protection. The old bundled runtime remains
installed. Native Git/curl/system libraries and Chrome are separate components;
this exception is not a blanket attestation of them. Reviewed source and npm
dependencies execute on the runner; malicious dependencies could still alter
test results or build output. Permissionless validation reduces authority but
does not make a compromised runner trustworthy. No observed exploitation is
claimed. The certificate workaround also retains its documented limitations.

Operational procedure: keep deployment and the other held workflows disabled.
Push the reviewed revision while PR checks are held, record its head/base
approval variables, temporarily enable PR Checks and trigger that exact guarded
revision. Inspect both the exception warning and actual build Node version.
Disable PR Checks again on failure or when the attended validation ends. Keep
required branch checks and administrator enforcement intact. Clear the approval
variables when the exception is retired; clock enforcement does not depend on
that cleanup occurring.

Publication is a separate trust boundary: **never publish the exception run's
artifacts**, even if its tests pass. If hosted publishing still lacks a patched
runner, rebuild the exact reviewed/merged source in a verified patched environment,
with filtered trust and fresh dependencies; run the full build and smoke checks
there before introducing a scoped publishing credential. Do not install a
long-lived public-repo runner on the household Mini.

For an attended Mini rebuild, verify Node 24.22.1 (or a supported patched release)
and run `node .github/security/probe.mjs`. Acquire a dedicated PinchTab profile
with explicit operator approval, pass its complete browser trust checks, then
supply its loopback HTTP CDP endpoint as `PRERENDER_CDP_URL` when running the full
`npm run build` with `GITHUB_SHA` set to the exact clean source commit. Prerender
creates a new browser context and an ephemeral loopback Vite server. Its cleanup
closes only those owned resources and disconnects CDP; the operator must stop the
dedicated instance afterward. No shared browser context or `pkill` is used.
The endpoint validator rejects remote URLs and credentials. CI keeps using its
installed Chrome in an isolated temporary profile.

Reinstall dependencies from the lockfile and run the full tests, audit, route and
browser checks on the clean source. Confirm `dist/build-info.json` names that
commit and inspect the generated post. Introduce a scoped publishing credential
only after those checks, using native Git to publish the static output through
the existing Pages repository. Retain a rollback commit. A preview-only build,
successful exception CI, or a patched local Node alone is not publication proof.

### October 24 blog-content validation exception

Owner: Dylan Bochman. Approved October 24 while publishing the TV article.
This is an exception to the **installed action-runtime floor for validation**,
not an exemption from testing. It retains the October 25 10:00 EDT review and
October 26 10:00 EDT hard expiry above, including the 30-minute reserve. There
is no automatic renewal or permanent reduction of the runtime floor.

Eligible revisions are same-repository `blog/` PRs into `main`, explicitly
reviewed by the operator. Set `BLOG_APPROVED_PR`, `BLOG_APPROVED_HEAD`, and
`BLOG_APPROVED_BASE` to that PR number and its full reviewed hashes. Changed
head/base hashes invalidate approval. A branch prefix or label alone grants
nothing. The candidate exception still accepts only action Node **24.21.0**.

Before checkout, an inlined Python gate uses native Git to verify the actual
approved base, head and merge trees. The merge's two parents must match the
approved hashes. Both diffs must contain only added/modified regular, non-executable
`content/blog/*.txt` files; merge blobs must match the reviewed head. Deletions,
renames, symlinks, submodules, nested paths and oversized batches are rejected.
No code, dependency, workflow, asset, generated-feed or agent-note changes qualify.
Generated feeds remain build outputs; don't include their changes in an otherwise
blog-only source PR.

After acquiring checksum-pinned patched Node and installing the unchanged
lockfile, an MDX syntax-tree check runs before any build or prerender. It rejects
imports/exports, JavaScript expressions, JSX and raw HTML; fenced and inline code
examples remain literal content. This matters because an MDX post can otherwise
be executable code. Posts needing custom components use the normal reviewed path.

The job remains permissionless, run-only, without JavaScript actions, secrets,
caches or artifact publication. Audit, lint, typechecks, the full unit suite,
production build, trust probes, bundle budgets and browser smoke tests all remain
required. The workflow validator guards the mandatory checks and their ordering.
Deployment jobs do not receive this exception. Publishing still requires the
separate verified build described above; none of this attests to GitHub's control
plane or makes the installed older runtime patched.

**Installation revision:** PR #340 on `blog/samsung-frame-control` also changes
the gate itself, so it is not eligible as blog-only. Its installation uses a
separate attended exception bound to `PR_340_APPROVED_HEAD` and
`PR_340_APPROVED_BASE`, with the same version, expiry, full tests and lack of
credentials. Review that complete policy diff before setting those variables.
Clear them after merge. Do not reuse this installation route for later articles.

For a subsequent eligible post, review the diff, record the three `BLOG_*`
variables, temporarily enable PR Checks, and reopen the PR to validate that
revision. Inspect the explicit content-tree and plain-Markdown proof as well as
all checks. Restore the workflow hold after the attended run and clear approvals
on merge or abandonment. A failed content gate requires narrowing the source
diff or normal review; do not widen the path list to make an article pass.

### Readiness monitoring and required merge checks

The Mini runs an independent hourly watcher for up to seven days, with private
state at `~/.local/state/github-runner-readiness/status.json`. It reads a stable
runner release's immutable source commit and notifies this PR if its declared
Node 24 version meets the floor. That is only a candidate for the attended
hosted validation above; it does not attest to packaged binaries or fleet rollout.
It cannot merge, enable workflows or change protection. It reports startup,
three consecutive polling errors and expiry as well, with deduplicated comments.

Main now requires the `test` check from the GitHub Actions app (ID 15368), with
strict up-to-date checking and administrator enforcement. This job includes the
offline runtime gate, audit, lint, typechecks, unit tests, build, bundle budgets
and smoke tests. Its PR trigger has no path exclusions and includes reopened
PRs. The workflow validator guards that contract. A missing check now blocks
merging even when the external Cloudflare preview succeeds. Code review and
blog-specific checks remain part of attended readiness; they are not replaced
by this single required check. Existing admin enforcement and force-push/deletion
restrictions were preserved; prior settings are in the protected operator record.

Required checks also prevent unvalidated direct-main bot pushes. Keep the
analytics/content/changelog jobs that write main paused until their publishing
path uses reviewed PRs or another explicitly reviewed design. Do not restore
all old workflow states blindly, or give those bots a bypass. Restore eligible
checks and deployment first after the guarded merge.

### Scope limitations

- Root removal is deliberately broader than revoking only the compromised
  intermediates; otherwise legitimate chains through these roots can fail too.
  Handle an affected dependency explicitly, not by disabling TLS verification.
- This protects default clients honoring these settings. Explicit `ca` options,
  vendored/native trust stores, browser networking, containers, and tools that
  override the environment need their own checks. It does not attest to every
  library in the job, or protect GitHub's runner/control plane and action
  downloads that happen before any user step executes.
- Netlify/Cloudflare builds and Worker outbound connections are provider-managed
  and are not changed by these GitHub workflows. Valid public site certificates
  do not establish the safety of those outbound clients.
- Remove the temporary root exclusions only after testing released fixes in
  both the runner's action Node and setup-node's runtime, plus the other clients.
  A merged upstream PR or a new Node major alone is insufficient. Test both
  compromised-chain rejection and ordinary dependencies before removal.

The incident post describes local evidence separately from the PR's CI evidence.
No production deployment is implied by a local passing test.
