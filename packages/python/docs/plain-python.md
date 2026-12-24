# Plain Python

Follow the [installation and environment steps](../README.md). For a custom queue policy, use this script with a test tenant.

```python
from blasto_sdk import BlastoClient, Config

config = Config.from_env(
    max_queue_size=50,
    drop_policy="drop-newest",
    max_per_minute=30,
    dedup_window=5,
    timeout=1.0,
    denylist=("account_code",),
)
client = BlastoClient(config)
client.report_bug("Cart failed", "After refresh", context={"account_code": "fixture"})
client.submit_feature_request("Saved carts", "Resume after closing a tab")
try:
    raise ValueError("Synthetic failure")
except ValueError as error:
    client.capture_exception(error, context={"step": "checkout"})
finally:
    client.flush(timeout=2)
```

Run once and verify three events. For real exceptions, preserve the application's existing recovery or re-raise behavior. A false capture result can indicate an invalid title, overflow, deduplication, the rate limit or an encoded report over 60,000 bytes.

`dedup_window` and `timeout` use seconds. Duplicate detection compares the sanitized title and destination. Use `drop-oldest` to favor new events. Pass only small JSON-compatible dictionaries as context. Redaction masks emails, auth headers, bearer tokens, API keys, cookies, passwords, SSNs, card numbers and denied fields. To preview a synthetic object locally use `Redactor(config.denylist).redact(sample)` from `blasto_sdk`. Avoid raw request bodies, arguments and personal content.
