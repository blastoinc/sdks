# Blasto SDKs

Report a bug, request a feature, or capture an exception through your tenant's **Blasto Core Intake Gateway**. The PHP, JavaScript and Python cores use only built-in runtime APIs. Add an adapter for the framework you already use.

## Start here

1. Get your tenant's HTTPS base URL and an intake-only key. Supply `BLASTO_CORE_URL` and `BLASTO_INTAKE_KEY` through your runtime configuration. Never put credentials in source control or URLs. Apps and Workers never need model API keys.
2. Choose a walkthrough below. Create one client per application or worker where possible. Browser builds need a key explicitly intended for public clients.
3. Try a synthetic report. Inspect a sanitized dry run locally with Node 20 or newer.

```sh
packages/generic/cli/bin/blasto-report report bug --title "Checkout failed" \
  --context '{"email":"test@example.com","step":"payment"}' --dry-run
```

## Setup walkthroughs

| Platform | Guides |
| --- | --- |
| Generic, OTLP and CLI | [Custom HTTP client](packages/generic/README.md) · [OpenAPI 3.1](packages/generic/openapi.yaml) · [JSON Schemas](packages/generic/schemas/) · [OpenTelemetry logs](packages/generic/otlp/otlp-mapping.md) · [CLI](packages/generic/README.md#command-line) |
| [PHP 8.1+](packages/php/README.md) | [Plain PHP](packages/php/docs/plain-php.md) · [Laravel](packages/php/docs/laravel.md) · [Symfony](packages/php/docs/symfony.md) · [CodeIgniter 3 and 4](packages/php/docs/codeigniter.md) · [WordPress](packages/php/docs/wordpress.md) |
| [Node, JavaScript and TypeScript](packages/js/README.md) | [Plain JS/TS](packages/js/docs/plain-js-ts.md) · [Express](packages/js/docs/express.md) · [Fastify](packages/js/docs/fastify.md) · [NestJS](packages/js/docs/nestjs.md) · [Hono and Workers](packages/js/docs/hono.md) · [Next.js](packages/js/docs/nextjs.md) · [Koa](packages/js/docs/koa.md) |
| Browser | [Global errors and screenshots](packages/js/docs/browser.md) · [React](packages/js/docs/react.md) · [Vue](packages/js/docs/vue.md) |
| [Python 3.10+](packages/python/README.md) | [Plain Python](packages/python/docs/plain-python.md) · [Django](packages/python/docs/django.md) · [FastAPI](packages/python/docs/fastapi.md) · [Flask](packages/python/docs/flask.md) · [Starlette](packages/python/docs/starlette.md) · [Celery](packages/python/docs/celery.md) |

### Part 2

Backend, mobile and desktop SDKs are in the repository now. See the [Part 2 setup index](docs/setup/part2-index.md).

| Platform | Walkthroughs |
| --- | --- |
| Backend | [Go](docs/setup/go.md) \| [Rust](docs/setup/rust.md) \| [Java and Kotlin](docs/setup/jvm.md) \| [C# and .NET](docs/setup/dotnet.md) \| [Ruby](docs/setup/ruby.md) |
| Mobile | [Android](docs/setup/android.md) \| [iOS and macOS](docs/setup/ios.md) \| [React Native](docs/setup/react-native.md) \| [Flutter](docs/setup/flutter.md) |
| Desktop | [Electron](docs/setup/electron.md) \| [Tauri](docs/setup/tauri.md) |

## Reporting issues with the SDKs

Found a bug in an SDK, or want a new feature? Open an issue in the public tracker at [github.com/blastoinc/bugs](https://github.com/blastoinc/bugs). Use the bug report form for problems and the feature request form for ideas.

## Delivery and privacy

The SDKs authenticate with `Authorization: Bearer <BLASTO_INTAKE_KEY>`. The public contract also accepts `X-Blasto-Intake-Key`. The SDKs scrub common PII and secrets before queueing. Denylist any private fields specific to your application. Avoid request bodies, raw headers, private URLs and unreviewed attachments. Pattern matching cannot identify every secret.

Capture returns immediately with an admission result. By default each client keeps up to 100 pending reports, evicts the oldest on overflow, accepts at most 60 per minute and suppresses repeated sanitized titles on the same endpoint for five seconds. The default HTTP timeout is 1.5 seconds. Reports are best effort and can be lost on exit, overflow or network failure. Use the documented flush step for short-lived jobs.

## Local checks

The SDK tests and CLI tests run without installing dependencies. Only the generic contract tests need test tools.

```sh
python3 scripts/blastospec_coverage.py
python3 -m unittest scripts/test_blastospec_coverage.py
npm test --prefix packages/generic/cli
npm install --ignore-scripts --prefix packages/generic/tests
npm test --prefix packages/generic/tests
php packages/php/tests/run.php
php -n packages/php/tests/run.php
npm test --prefix packages/js
PYTHONPATH=packages/python python3 -m unittest discover -s packages/python/tests
```

See the [BlastoSpec](spec/sdks.blastospec), [contributor guide](AGENTS.md) and [MIT license](LICENSE).
