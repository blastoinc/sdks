# OTLP over HTTP

Use the tenant's full logs endpoint `{coreUrl}/api/intake/otlp/v1/logs` with HTTP JSON. Configure the **logs-specific** URL in the exporter so it does not append another path. Add `Authorization: Bearer <BLASTO_INTAKE_KEY>` or `X-Blasto-Intake-Key` using the tenant's secret configuration. The exporter needs only intake credentials.

## Test the endpoint

From this directory, send [two synthetic log records](otlp-example.json) to a test tenant with `BLASTO_CORE_URL` and `BLASTO_INTAKE_KEY` configured.

```sh
curl --silent --show-error --fail --max-time 2 \
  -H "Authorization: Bearer $BLASTO_INTAKE_KEY" \
  -H "Content-Type: application/json" \
  --data-binary @otlp-example.json \
  "$BLASTO_CORE_URL/api/intake/otlp/v1/logs"
```

Expect HTTP 200. If the exporter reports a path error, inspect its final URL without logging headers.

## Schema and transform reference

The [OpenAPI request schema](../openapi.yaml) checks the outer JSON structure. Each `resourceLogs[]` groups `scopeLogs[]` by resource. Each scope holds `logRecords[]`. Represent attributes as `{ "key": "service.name", "value": { "stringValue": "storefront" } }`. Use the following mapping when translating records into [bug reports](../schemas/bug-report.schema.json) yourself.

| Log field | Sanitized report field | Transform |
| --- | --- | --- |
| `body.stringValue` | `title` | Scrub identifiers and use a stable summary |
| `severityText` | `context.severity` | Preserve the severity label |
| Resource `service.name` | `context.service` | Allow only known service labels |
| Record `http.route` | `context.route` | Use a route template without parameters or a query |
| `exception.type` and `exception.stacktrace` | `exception.type` and `exception.stack` | Remove arguments and redact stack text. Supply an empty stack when absent |
| `feature.name` | Feature `title` | For explicit user requests, send a sanitized title to `/api/intake/feature-requests` |

Choose one delivery path per event to avoid duplicates. Apply filtering **in the app before export**, including resource, scope and record attributes. Allowlist useful keys, drop custom denied fields and raw headers, and scrub emails, bearer tokens, API keys, cookies, passwords, SSNs and credit cards in free text. Discard unreviewed binary data.

Use a background batch processor with a bounded queue of 100, drop-oldest or drop-newest, a five-second duplicate window, at most 60 records per minute and a 1.5 second export timeout. If your exporter lacks a control, enforce it in the producer before dispatch. Drop failed batches without interrupting the host.
