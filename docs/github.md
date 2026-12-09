# GitHub integration

The workshop is the editing and review front end for [Open-Certification-Training/network-plus](https://github.com/Open-Certification-Training/network-plus). The repository stays the source of truth:

1. **One-time import.** The bank needs no changes. When the worker first starts, it reads the default branch's full first-parent history. Each question gets its revision history, and older revisions are matched to current questions by text, then by position.
2. **Ongoing publishing.** Contributors edit in the workshop and reviewers approve there. For each submitted proposal, the worker:
   1. commits on top of the current default branch to `workshop/<proposal-id>`
   2. opens a pull request that links back to the proposal
   3. merges it with a merge commit once the required checks pass
   4. deletes the branch

   Indexing the merge commit marks the proposal **Published**.

3. **Changes made on GitHub** are indexed too. Maintainers can still merge ordinary pull requests or push to the default branch. Webhooks and a five-minute poll pick up the new commits. A proposal whose question changed underneath it is merged field by field. If fields overlap, it goes back to the contributor for a fresh review.

## Sequence for workshop.certprep.org

### 1. Question identity and the import

Questions in network-plus have no `id` field, so the workshop identifies each one by its file path and its position in that file's array. The ID is a stable UUID derived from the two, and it never appears in the repository:

- Edits rewrite the question at that position. They never add an `id`, since the bank's schema rejects unknown properties.
- A new question goes in a new file. Its ID comes from that file and position 0.
- Changes made on GitHub are judged by the same rule. Editing a question in place keeps its identity. Moving it to another file, or inserting or removing questions before it in the same array, gives it a new identity. In the history, that shows up as a retired question and an added one. Today every file holds a single question, so only renames and moves matter.

Tested against upstream `main` (`46a634c`) as it is now, the import gave 78 questions with no unmatched history. An approved edit and an approved new question then published as two commits with no `id` fields. Afterwards the bank's validation, formatting check and tests still passed.

If the bank later adds stored IDs, the workshop uses those instead. The migration script `scripts/bank-ids.ts` derives each ID with the same path-and-position rule, so existing questions keep their identities and history.

### 2. Repository settings (network-plus)

- **Settings → General → Pull requests:** allow merge commits.
- **Branch rule (optional).** Without a rule on `main`, the workshop requires **Quality gate** (or the comma-separated `REQUIRED_CHECKS`) to pass on a commit built on the current tip of `main` before it merges. If `main` moves, the workshop rebuilds the commit and waits for fresh checks. A rule also gates people's own merges. If you add one, set it up as follows:
  - Require status checks, with **Quality gate**.
  - Require branches to be up to date. The workshop relies on this to avoid racing another push.
  - Don't require approving reviews. Workshop approval is the review. If reviews are required for humans, add the App to the bypass list for that requirement.
  - If push restrictions are on, include the App.
- `quality.yml` skips pull requests that only touch `.github/**`. A required Quality gate never reports on those, so maintainers merge them as admins.
- The bank's `Fix JSON formatting` workflow uses the same Prettier version and options as the workshop, so it doesn't add commits to workshop branches.

### 3. Create and install the App

An owner of the Open-Certification-Training organization runs this from the workshop checkout:

```sh
APP_URL=https://workshop.certprep.org npm run github:app
```

Open the printed `http://127.0.0.1:3198` page, continue to GitHub and create the App. On the install screen, choose **Only select repositories → network-plus**. GitHub returns to the local page. `.workshop/github-app.env` then holds `GITHUB_APP_ID`, `GITHUB_PRIVATE_KEY` (with escaped newlines), `GITHUB_WEBHOOK_SECRET` and `GITHUB_INSTALLATION_ID`.

### 4. Give the worker the credentials

Add the four values to the cluster secret:

```sh
python3 -c 'import json; print(json.dumps({"stringData": dict(l.rstrip("\n").split("=",1) for l in open(".workshop/github-app.env") if "=" in l)}))' \
  | kubectl -n certprep patch secret workshop-env --type merge --patch-file /dev/stdin
kubectl -n certprep rollout restart deploy/workshop-web deploy/workshop-worker
```

Add the same values to the GitHub Actions `production` environment as `GH_APP_ID`, `GH_PRIVATE_KEY`, `GH_WEBHOOK_SECRET` and `GH_INSTALLATION_ID`. Otherwise the next deploy rewrites the secret without them. Then delete `.workshop/github-app.env`.

### 5. Verify

```sh
kubectl -n certprep exec deploy/workshop-worker -- node --import tsx scripts/github-check.ts
kubectl -n certprep logs deploy/workshop-worker --tail=50
```

The check reports each requirement as ✓ or ✗: App credentials, installation and permissions, webhook URL and recent deliveries, merge commits, branch protection, and how `main` identifies questions. Once it passes, the worker's next reconcile imports the bank and the questions appear on the site.

## Troubleshooting

- **A proposal shows "Repository synchronization needs attention".** Maintainers see the underlying error on the proposal page. "Required repository checks failed" means the bank's checks rejected the commit; the pull request shows why. Proposals waiting on running checks show no error, and they merge when the `check_suite` webhook arrives or at the next five-minute reconcile.
- **"Default branch history was rewritten".** Someone force-pushed `main`. Indexing stops until a maintainer inspects it. Restore the previous history, or rebuild the index deliberately.
- **Invalid content on `main`.** A commit with invalid JSON, or a question the schema rejects, stops indexing at that commit. Fix it with a new commit on `main`.
