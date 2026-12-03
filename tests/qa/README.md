# QA Dispatch 01 foundation

Run from repo root: `node tests/qa/source-guards.mjs` (Node.js, no dependencies). The source guard checks literal implementation markers only; not runtime behavior. The JS check function was run on fetched baseline source and fixture manifest; see evidence JSON. Matrix marks unavailable product tests Blocked or Not run. Synthetic fixtures are conceptual scenarios, NOT wire contracts; Platform owns contract and runtime adapters. Do not substitute mock/fixture pass for integration. No production source modified.

## QA-201 offline acceptance v0.2

From the repository root with Node.js 20+ and Git, use a commit containing the
runner and all its inputs. Keep the v0.1 archive commit in the local history.

```sh
node tests/qa/source-guards.mjs
node --test tests/qa/runner.test.mjs
node tests/qa/run-acceptance.mjs --layer static --output /tmp/qa-static.json
git diff --check
```

Use a fresh output filename. The static selection runs QA-030 through QA-036
and the QA-037 fixture-manifest integrity check. To select just QA-037, use
`--layer fixture`. The runner exits 1 on a selected check failure or runner
error. A blocked or unselected case does not contribute to the exit code.
The report records the exact committed input SHA, UTC run window, runtime and
sanitized per-case observations. Each evidence URI is a JSON Pointer fragment
in the report. Source references are repository paths at the case's tested SHA.
When a command includes a local output destination, the report omits the path.

The v0.2 matrix contains the review snapshot, including the historical
9 PASS, 38 BLOCKED and 5 NOT_RUN baseline. The v0.1 JSON and evidence retain their
original SHA references. A fresh report gives unexecuted historical build
QA-027 status NOT_RUN and records actual results only for the selected offline
checks. QA-037 spans multiple requirements and has no Product A group assignment
in the approved crosswalk. Product acceptance still requires the applicable
behavior checks at their specified layers and independent QA review.

CI proposal for the existing workflow owner: run the same commands on a clean
checkout with the archive commit available and Node pinned by the workflow.
Upload the sanitized JSON as a job artifact, including when a case assertion
fails. Apply the outcome to the scoped PR gate. Release acceptance remains a
separate independent decision.
