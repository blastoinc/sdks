import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";

const root = fileURLToPath(new URL("../", import.meta.url));
const packages = [
  "go", "rust", "jvm", "dotnet", "ruby", "mobile/android", "mobile/ios",
  "mobile/react-native", "mobile/flutter", "desktop/electron", "desktop/tauri",
];
const generated = new Set([
  "target", "bin", "obj", ".build", "build", "node_modules", ".gradle",
  ".swiftpm", ".dart_tool", ".git", "Pods", "coverage", "dist",
]);
const credential = /\b(?:sk-(?:proj-|ant-)?|xai-)[A-Za-z0-9_-]{20,}/i;
const providerSetting = /(?:openai|anthropic|xai|grok|claude)(?:api|provider|model)?(?:key|token|secret|credential)/i;
function check(path) {
  const content = readFileSync(join(root, path), "utf8");
  assert(content.trim(), "Empty file: " + path);
  assert(!content.includes("\u2014"), "Forbidden dash in " + path);
  assert(!credential.test(content), "Possible credential in " + path);
  if (path.startsWith("packages/")) {
    assert(!providerSetting.test(content.replace(/[\s_.-]/g, "")),
      "Unsupported credential setting in " + path);
  }
  return content;
}
function scan(dir) {
  let count = 0;
  for (const entry of readdirSync(join(root, dir), { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (!generated.has(entry.name)) count += scan(path);
    } else if (entry.isFile() && !entry.name.startsWith(".flutter-plugins")) {
      check(path);
      count++;
    }
  }
  return count;
}

const spec = JSON.parse(check("spec/sdks-part2.blastospec"));
assert.equal(spec.version, 5);
assert.deepEqual(Object.keys(spec.packages).sort(), [...packages].sort());
const gateway = spec.consumes[0];
assert.equal(gateway.headers.Authorization, "Bearer <intakeToken>");
assert.deepEqual(gateway.required_endpoints.map(e => e.method + " " + e.path).sort(),
  ["POST /api/intake/bugs", "POST /api/intake/feature-requests", "POST /api/intake/telemetry"]);
check("README-part2.md");
check("spec/README.md");
check("docs/setup/part2-index.md");
scan("docs/setup");
for (const dir of packages) {
  assert(scan("packages/" + dir), "Missing SDK: " + dir);
  check("docs/setup/" + dir.split("/").at(-1) + ".md");
}
console.log("Part 2 verified: 11 packages, 12 guides and three intake routes.");
