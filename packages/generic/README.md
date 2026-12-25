# Custom HTTP clients and CLI

Use this guide for a runtime without a dedicated SDK. For an existing OpenTelemetry exporter, see the [OTLP mapping and example](otlp/otlp-mapping.md).

## Connect to your tenant

Set `BLASTO_CORE_URL` to the tenant's HTTPS base URL without a trailing slash. Inject `BLASTO_INTAKE_KEY` from the environment's secret store. Send this key only to the Blasto Core Intake Gateway. Keep it out of payloads, query strings and logs. Never provision model API keys to apps or Workers.

Check connectivity once from a terminal. Disable shell tracing around commands that read credentials.

```sh
curl --silent --show-error --fail --max-time 2 \
  -H "Authorization: Bearer $BLASTO_INTAKE_KEY" \
  "$BLASTO_CORE_URL/api/intake/health"
```

A 200 response confirms availability. For a 401 or 403, verify the key and tenant URL. On a 429, drop the event and reduce the admission rate. Do not forward the intake header across redirects.

## Build a custom client

1. Use the [OpenAPI 3.1 document](openapi.yaml) with its adjacent [schemas](schemas/). Each `POST` uses JSON and either the bearer header above or `X-Blasto-Intake-Key: <BLASTO_INTAKE_KEY>`.
2. Construct a small object with a nonempty `title` and optional `description` and `context`. Strip sensitive field names and values recursively, including auth headers, bearer tokens, API keys, passwords, cookies, emails, SSNs, credit cards and your denied fields. Scrub messages and stack text too. Use `[REDACTED]` for replacements. Reject any event you cannot sanitize.
3. Validate the sanitized event against the corresponding schema. Snapshot it before returning to the caller. Limit each encoded SDK report to 60,000 bytes.
4. Deduplicate by endpoint and sanitized title for five seconds. Admit at most 60 events per minute per client. Bound both the deduplication history and the pending queue. At 100 queued events, drop the oldest or configure `drop-newest`.
5. Drain asynchronously with a 1.5 second timeout. Never retry in the request path. Treat a 2xx response as success and isolate delivery errors. Give shutdown a bounded time to finish.

| Operation | Path | Request |
| --- | --- | --- |
| Bug or exception | `POST /api/intake/bugs` | [Bug report](schemas/bug-report.schema.json) |
| Feature | `POST /api/intake/feature-requests` | [Feature request](schemas/feature-request.schema.json) |
| Batch | `POST /api/intake/batch` | `items` containing 1 to 100 [envelopes](schemas/intake-envelope.schema.json) |
| Attachment instructions | `POST /api/intake/attachments/presign` | `filename`, `contentType`, `sizeBytes` |
| Attachment association | `POST /api/intake/attachments/metadata` | `attachmentId`, `reportId` |
| OTLP logs | `POST /api/intake/otlp/v1/logs` | [Example](otlp/otlp-example.json) |
| Availability | `GET /api/intake/health` | Empty |

Try a synthetic batch in a test tenant. For a single bug or feature, send only the corresponding `payload` object to the individual endpoint.

```json
{
  "items": [
    {"type": "bug", "payload": {"title": "Checkout failed", "context": {"step": "payment"}}},
    {"type": "feature", "payload": {"title": "Save carts", "description": "Resume after closing a tab"}}
  ]
}
```

For an attachment, mask private regions locally, strip metadata, review the bytes and choose a neutral filename. Request a presign, use the returned temporary `uploadUrl` for the reviewed file according to the upload instructions, then post the `attachmentId` and the accepted report's `reportId` to the metadata endpoint. Never send the intake key to an upload URL. Skip the attachment if the report has no ID.

## Command line

Use Node 20+. Run `packages/generic/cli/bin/blasto-report` from the checkout or package the self-contained CLI from its directory.

```sh
cd packages/generic/cli
npm pack
npm install --global ./blasto-report-0.1.0.tgz
blasto report bug --title "Cart failed" --description "After reload" --dry-run
blasto report feature --title "Save carts" --context '{"shopper":"test"}' --deny shopper --dry-run
```

The shorter form `blasto-report bug "Cart failed"` also works. If another command owns `blasto`, use `blasto-report` directly from the checkout. Dry runs require no credentials and print only sanitized JSON. Inspect that output, configure the environment above, then remove `--dry-run` to submit one event. Avoid private command-line arguments because shells may retain history.

Repeat `--deny FIELD` or set `BLASTO_DENYLIST` to comma-separated field names. Set `BLASTO_TIMEOUT_MS` to override 1500. Exit codes are 0 for successful delivery or preview, 1 for a failed delivery, and 2 for invalid arguments or configuration. A one-shot process waits for its single delivery and cannot deduplicate across invocations. For sustained traffic use a long-lived SDK client.

## Validate locally

From the repository root run `npm test --prefix packages/generic/cli`. Install test-only Ajv and YAML tooling with `npm install --ignore-scripts --prefix packages/generic/tests` and run `npm test --prefix packages/generic/tests`. These checks validate positive and negative payloads, request schemas, references, authentication and endpoint coverage.
