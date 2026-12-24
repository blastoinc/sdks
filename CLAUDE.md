# SDK contributor guide

Start with `spec/sdks.blastospec`. Keep changes to the public contract in sync
with the OpenAPI file, schemas, implementation, tests and walkthroughs.
`blastospec.enforcement.json` configures the `blastospec-coverage` job in
`.github/workflows/blastospec-coverage.yml`. Run both checks locally with
`python3 scripts/blastospec_coverage.py` and
`python3 -m unittest scripts/test_blastospec_coverage.py`.

- Use only built-in runtime APIs in cores. Keep framework adapters thin and optional.
- Send reports only to the tenant's Blasto Core Intake Gateway. Authenticate
  with a tenant intake key in Authorization or X-Blasto-Intake-Key. Never ask
  for or store model API keys in apps or Workers.
- Redact PII and secrets recursively before enqueueing or printing. Include
  custom denied fields. Do not capture raw requests, credentials or cookies.
- Keep capture non-blocking. Bound queues and deduplication history, support
  both overflow policies, rate limit storms, time out quickly and isolate failures.
- Describe only the public Intake Gateway contract. Use no em dashes anywhere.
- Run the package tests in README.md before committing.
