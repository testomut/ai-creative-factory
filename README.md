# AI Creative Factory

[![Tests](https://github.com/testomut/ai-creative-factory/actions/workflows/test.yml/badge.svg)](https://github.com/testomut/ai-creative-factory/actions/workflows/test.yml)

A small, runnable AI-assisted campaign production prototype. Turn a single campaign brief into localized copy and original SVG visual variants for three ad placements. Built for a practical portfolio, not represented as a production advertising system.

![Nine example creatives](examples/creative-preview.png)

## What it demonstrates

- One structured brief -> localized copy -> nine original creative assets (3 languages × 3 placements).
- Deterministic, completely offline demo plus an **optional genuine LLM integration** via an OpenAI-compatible Chat Completions endpoint.
- Strict schema validation for input and model output, XML escaping, stable asset identities, duplicate detection and persistent local replay.
- Importable inactive n8n workflow built from the same portable engine rather than copy/pasted logic.
- Automated unit tests, mocked provider tests, workflow-code tests, and CLI end-to-end tests.
- A responsive gallery with individual SVG downloads and an auditable JSON manifest.

## Quick start (no credentials or dependencies)

Requires Node.js 20+ (tested with Node.js 24). No package installation is necessary.

```bash
npm test
npm run demo
```

Open `output/index.html` in a browser. An already generated gallery is included at [examples/demo/index.html](examples/demo/index.html).

The example contains one accepted brief, one reordered duplicate, and one invalid record. Expect:

| Event | Status | Result |
|---|---|---|
| 0 | generated | 9 SVG creatives |
| 1 | duplicate | No additional assets |
| 2 | invalid | Safe identifier validation error |

Run the command again with the same output directory: event 0 becomes `already-generated`. No new generation takes place. Changed content under the same ID becomes `conflict`; use a new campaign ID or output directory, rather than overwriting silently.

## Data contract

The CLI consumes an array of up to 100 briefs. Sample:

```json
[
  {
    "campaignId": "luma-launch-v2",
    "product": "Luma Studio",
    "audience": "Design-conscious adults shopping for home essentials",
    "benefit": "Thoughtful everyday objects for a calmer home",
    "locales": ["en", "fr", "uk"],
    "formats": ["square", "story", "landscape"]
  }
]
```

Input limits: campaignId is 1–48 lowercase ASCII letters/digits/underscores/hyphens, beginning with a letter or digit; product 28, audience 120 and benefit 160 Unicode code points; selections must be nonempty and unique. Output copy has a 48-character headline, 84-character body and 22-character CTA limit. SVG templates use 1080×1080, 1080×1920, and 1200×628 viewports. These are demo placement presets, not a claim of up-to-date platform specifications.

Artifacts:
- `output/run-report.json` lists each original input index and status, including error details.
- `output/<campaignId>/manifest.json` stores the normalized brief, source mode, stable assets and complete SVG text.
- Individual `<campaignId>--<locale>--<format>.svg` files.
- `output/index.html` displays all generated campaigns in that output directory.

## Real AI mode (opt-in)

The default demo uses built-in localized **example** phrases, not live model output or translation of a supplied benefit. Product branding and placement layouts are rendered dynamically. Genuine AI mode sends the actual brief to the configured provider and validates exactly one structured copy object per requested locale. The visual template is procedural SVG; no image-generation model is called.

Set environment variables in your own shell or secret manager, never in source control. Example with dummy values (replace locally):

```bash
export AI_API_KEY='<your-private-key>'
export AI_MODEL='<compatible-model-id>'
# Optional: default https://api.openai.com/v1/chat/completions
export AI_ENDPOINT='https://your-provider.example/v1/chat/completions'
node src/cli.mjs --input examples/briefs.json --out output-ai --mode ai
```

PowerShell equivalents:

```powershell
$env:AI_API_KEY = '<your-private-key>'
$env:AI_MODEL = '<compatible-model-id>'
node src/cli.mjs --input examples/briefs.json --out output-ai --mode ai
```

The provider must support Chat Completions and JSON-object responses. Requests time out after 30 seconds; failed HTTP requests, malformed responses and invalid copy are reported without silently substituting demo content. The provider may charge for calls; only run AI mode against a service you control and accept its terms/cost. Text is still AI draft material: confirm factual claims, localization, creative rights, visual overflow and ad policy compliance before use. No campaigns are launched and no third-party ads are fetched.

## n8n workflow

Target: n8n 2.x; standard Manual Trigger v1 + Code v2 nodes. Import `workflows/creative-factory-demo.json` into an isolated n8n instance. Leave it inactive, then manually execute it.

```text
Manual Trigger -> Example briefs -> Validate and render creatives
```

No credentials, network calls, paid nodes or external writes. It returns one item per input brief, with accepted/duplicate/invalid status. The accepted item includes nine SVGs in its asset array. Inspect the final node's JSON output and compare the fixture above. Change the Example briefs Code node to supply your own array.

```bash
npm run workflow   # rebuild JSON from the portable core
npm test           # execute both Code node bodies against the three-event fixture in Node.js
```

The n8n artifact passed structural validation and the exact Code-node bodies ran successfully under Node.js. **Import/execution in an actual n8n runtime has not been verified** because an isolated n8n runtime was unavailable. The n8n workflow uses only offline demo generation; the CLI's actual provider adapter is separate and has mocked tests, not a verified live run.

Duplicate detection within n8n only lasts one execution. It does not provide durable cross-run idempotency. The local CLI persists a manifest and performs sequential replay without a new provider call for committed manifests. A crash/timeout before the manifest commit may leave uncertainty around a remote call; no automatic retry is attempted. Concurrent writers for the same output directory are unsupported. For a production workflow, add a durable unique campaign key, transaction/locking around state and a provider-side idempotency mechanism where available.

## Architecture

```text
Brief JSON -> validate -> normalize -> deduplicate
                                 |
                           choose demo / AI
                                 |
                       validated localized copy
                                 |
                 original SVG renderer × formats
                                 |
              local manifest + gallery + run report
```

`src/engine.js` is a pure portable module. `src/provider.js` isolates external model integration. `src/cli.mjs` handles local persistence and the user-facing gallery. `scripts/build-workflow.mjs` emits the inactive n8n workflow from the same portable module.

## Verification

- 11 automated tests passed on Node 24, including input and copy validation, stable IDs, XML escaping, duplicate/conflict handling, mocked HTTP errors, workflow JavaScript parity, and end-to-end CLI/replay.
- 9 generated example SVGs parsed successfully as XML and rendered via Inkscape. A contact sheet is included. The HTML gallery is generated and inspected for links in CLI tests, but browser visual testing was unavailable.
- n8n structural checker passed; actual n8n runtime not tested.
- No live provider calls, ad account access, ad publication, or external data writes were performed.
- GitHub Actions runs the test suite and the offline demo on every push and pull request.

This is a new personal portfolio prototype developed with AI assistance; the source is available for inspection and extension. It is not a claim of historic commercial ad campaign experience.
