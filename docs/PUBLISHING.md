# Publishing and mirroring the Blasto SDKs

This document explains how SDK packages leave [blastoinc/sdks](https://github.com/blastoinc/sdks) for the public package registries and for the read-only mirror repositories.

## Mirror repositories

Some registries install a package straight from a Git repository and expect the package manifest at the repository root. Those packages get a public, read-only mirror that is synced automatically from this monorepo.

| Mirror | Source directory | Registry | Package |
| --- | --- | --- | --- |
| [blastoinc/sdk-php](https://github.com/blastoinc/sdk-php) | `packages/php` | Packagist (Composer) | `blasto/sdk` |
| [blastoinc/sdk-swift](https://github.com/blastoinc/sdk-swift) | `packages/mobile/ios` | Swift Package Manager | `BlastoSDK` |

Go does not need a mirror. `packages/go/go.mod` declares `module github.com/blastoinc/sdks/packages/go`, and this repository is public, so Go downloads the module from here. Release Go with tags named `packages/go/vX.Y.Z` (for example `packages/go/v0.1.0`), which is how Go versions modules in a subdirectory.

Mirrors are read-only. Open issues and pull requests in `blastoinc/sdks`, never in a mirror. Each sync replaces the mirror contents with the source directory, adds the monorepo `LICENSE` when the package has none, and recreates every `v*` tag from this repository on the mirror.

### Mirror workflow

`.github/workflows/mirror-sdks.yml` runs on changes to either mirrored package, the license, the sync script or the workflow on `main`, on `v*` tag pushes and by manual dispatch. Every run reads current `main` and backfills missing release tags from history. It calls `scripts/mirror-sync.sh` once per mirror.

### Setting up SDK_MIRROR_TOKEN

The default `GITHUB_TOKEN` can only write to the repository that runs the workflow, so the mirror workflow needs a separate token with write access to the mirror repositories.

1. In GitHub, open Settings, Developer settings, Personal access tokens, Fine-grained tokens, and choose Generate new token.
2. Set Resource owner to `blastoinc`.
3. Under Repository access choose Only select repositories and pick `sdk-php` and `sdk-swift`.
4. Under Repository permissions set Contents to Read and write. Metadata stays Read-only.
5. Generate the token and copy it.
6. In `blastoinc/sdks`, open Settings, Secrets and variables, Actions, and add a repository secret named `SDK_MIRROR_TOKEN` with that value.

Until `SDK_MIRROR_TOKEN` exists, the mirror workflow fails with a configuration error.

A GitHub App installed on the mirror repositories with Contents read and write also works. Store a token from that app in the same secret.

### Packagist

Packagist reads `composer.json` from the root of `blastoinc/sdk-php`.

1. Sign in to [packagist.org](https://packagist.org) and submit `https://github.com/blastoinc/sdk-php`.
2. Install the Packagist GitHub hook or GitHub App on `blastoinc/sdk-php` so new tags show up right away.
3. Optionally add `PACKAGIST_USERNAME` and `PACKAGIST_API_TOKEN` (from the Packagist profile page) as repository secrets in `blastoinc/sdks`. When both exist, the mirror workflow asks Packagist to update `blasto/sdk` after each sync.

## Release workflow

Pushing a `v*` tag syncs mirrors. Registry publishing remains manual. After pushing a `v*` tag, run `.github/workflows/publish-sdks.yml` on that tag, for example `gh workflow run publish-sdks.yml --ref v0.1.0`. A run on a `v*` tag publishes. Runs on a branch are dry runs unless the `publish` input is checked. Each job builds and checks its package first. A job publishes only when its secret is configured. When the secret is missing, the job prints a notice and passes, so releases are safe before every registry account exists.

| Registry | Packages | Directory | GitHub secret names |
| --- | --- | --- | --- |
| npm | `@blasto/sdk`, `@blasto/report`, `@blastoinc/react-native-sdk`, `@blastoinc/electron-sdk`, `@blastoinc/tauri` | `packages/js`, `packages/generic/cli`, `packages/mobile/react-native`, `packages/desktop/electron`, `packages/desktop/tauri/guest-js` | `NPM_TOKEN` |
| PyPI | `blasto-sdk` | `packages/python` | `PYPI_API_TOKEN` |
| RubyGems | `blasto-sdk` | `packages/ruby` | `RUBYGEMS_API_KEY` |
| NuGet | `Blasto.Sdk`, `Blasto.Sdk.AspNetCore` | `packages/dotnet` | `NUGET_API_KEY` |
| pub.dev | `blasto_flutter` | `packages/mobile/flutter` | `PUB_CREDENTIALS` |
| Maven Central | `com.blastoinc:blasto-sdk` (Android library to follow) | `packages/jvm`, `packages/mobile/android` | `MAVEN_CENTRAL_USERNAME`, `MAVEN_CENTRAL_PASSWORD`, `MAVEN_GPG_PRIVATE_KEY`, `MAVEN_GPG_PASSPHRASE` |
| crates.io | `blasto-sdk`, `blasto-tauri` | `packages/rust`, `packages/desktop/tauri` | `CARGO_REGISTRY_TOKEN` |
| Packagist | `blasto/sdk` | mirror `blastoinc/sdk-php` | `SDK_MIRROR_TOKEN`, optionally `PACKAGIST_USERNAME` and `PACKAGIST_API_TOKEN` |
| Swift Package Manager | `BlastoSDK` | mirror `blastoinc/sdk-swift` | `SDK_MIRROR_TOKEN` |
| Go modules | `github.com/blastoinc/sdks/packages/go` | `packages/go` | none, Go reads public tags |

### Secret details

- `NPM_TOKEN`: an npm granular access token with read and write on the `@blasto` and `@blastoinc` scopes, or an automation token.
- `PYPI_API_TOKEN`: a PyPI API token scoped to the `blasto-sdk` project. After the first upload, PyPI trusted publishing can replace it.
- `RUBYGEMS_API_KEY`: a RubyGems API key with push permission.
- `NUGET_API_KEY`: a NuGet API key with push permission for the `Blasto.Sdk` and `Blasto.Sdk.AspNetCore` packages.
- `PUB_CREDENTIALS`: the contents of the pub.dev credentials file for the publishing Google account. pub.dev automated publishing from GitHub Actions can replace it later.
- `MAVEN_CENTRAL_USERNAME` and `MAVEN_CENTRAL_PASSWORD`: a Central Portal user token. `MAVEN_GPG_PRIVATE_KEY` and `MAVEN_GPG_PASSPHRASE`: the signing key Maven Central requires. The JVM `pom.xml` and the Android build do not have publishing configuration yet, so the Maven job builds only and skips the upload until that configuration is added.
- `CARGO_REGISTRY_TOKEN`: a crates.io API token with publish scope.

Never commit these values. Store them only as GitHub repository secrets, and keep account logins in the password vault.
