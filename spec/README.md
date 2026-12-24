# SDK contracts

[Part 2](sdks-part2.blastospec) covers the eleven SDKs in the
[setup index](../docs/setup/part2-index.md). The Part 1 contract remains in
`sdks.blastospec`. Each Part 2 route is relative to the configured tenant URL.

Example inputs use route 1 for telemetry, 2 for bugs and 3 for features.
The output describes a completed submission. Background capture may return
before delivery and lose an event on process exit.

Run these checks from the repository root after changing a client, adapter or route.

~~~sh
node scripts/verify-part2.mjs
python3 scripts/blastospec_coverage.py
python3 -m unittest scripts/test_blastospec_coverage.py
~~~
