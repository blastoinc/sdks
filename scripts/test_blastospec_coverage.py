#!/usr/bin/env python3
"""Tests for the BlastoSpec coverage checks. Run: python3 scripts/test_blastospec_coverage.py"""
import json
import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SCRIPT = ROOT / "scripts" / "blastospec_coverage.py"
sys.dont_write_bytecode = True
# python3 -m unittest scripts/... does not put scripts/ on the import path.
sys.path.insert(0, str(SCRIPT.parent))
import blastospec_coverage as coverage  # noqa: E402


def write(path, text):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text, encoding="utf-8")


def found(source):
    return {(method + " " + path).strip() for method, path in coverage.blasto_routes(source)}


class BlastoRoutes(unittest.TestCase):
    def test_absolute_routes(self):
        cases = {
            '@GET("/reports")': "GET /reports",
            '@post("/api/reports")': "POST /api/reports",
            'if (action === "PUT /api/reports") {}': "PUT /api/reports",
            'if (action === "GET /device") {}': "GET /device",
            'if (path == "/api/reports") {}': "/api/reports",
            'if (path === "/reports") {}': "/reports",
            'if (url.pathname === "/reports") {}': "/reports",
            'return `/icons/${name}.svg` === path;': "/icons/${name}.svg",
            'const paths = ["/api/reports"];': "/api/reports",
        }
        for source, route in cases.items():
            with self.subTest(source):
                self.assertIn(route, found(source))

    def test_match_arms(self):
        source = 'match (path) { "/api/a" => one(), "/b" | "/c" => two(), _ => none() }'
        self.assertEqual(found(source), {"/api/a", "/b", "/c"})

    def test_prefixes(self):
        source = '''
            if (path.startsWith("/api/v1/files/")) {}
            if (action.startsWith("POST /api/totp/")) {}
            const file = action.stripPrefix("GET packages/");
            if (value.startsWith("https://") || value.startsWith("bearer ")) {}
        '''
        self.assertEqual(found(source), {"/api/v1/files/*", "POST /api/totp/*", "GET packages/*"})

    def test_relative_tables(self):
        self.assertEqual(found('if (key === "POST audit/:id/undo") {}'), {"POST audit/:id/undo"})
        self.assertEqual(found('if (rest === "invites/redeem" || rest === "") {}'), {"invites/redeem"})
        self.assertEqual(found('const row = record(rest.stripPrefix("billing/"), "products deals", "none");'), {"products", "deals"})
        self.assertEqual(found('const part = record(rest, "tenants", "extend status");'), {"tenants", "{}/extend", "{}/status"})

    def test_comments_and_assertions_are_not_routes(self):
        source = '''
            /// Answers "GET /api/comment".
            /* path === "/api/block" */
            const link = "https://example.test"; if (path === "/api/real") {}
test(command("route.resolve", ["GET", "/api/absent; still a string"]) ===
    "missing /api/absent");
test(route("GET /api/absent") === "missing");
if (path === "/api/after") {}
        '''
        self.assertEqual(found(source), {"/api/real", "/api/after"})

    def test_code_routes_skips_commented_out_blasto_routes(self):
        source = '''
            // path === "/api/retired"
            // if (action === "GET /api/retired-action") {}
            /* if (url.pathname === "/api/retired-block") {}
               "POST /api/retired-table" */
            if (path === "/api/live") {} // was path === "/api/retired-trailing"
            if (action === "POST /api/items/:id") {}
        '''
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            write(root / "src" / "routes.blasto", source)
            self.assertEqual(coverage.code_routes(root), {
                "/api/live": "src/routes.blasto",
                "POST /api/items/{}": "src/routes.blasto",
            })

    def test_commented_out_blasto_commands_are_skipped(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            write(root / "src" / "help.blasto", "/*\n  blasto retired\n*/\nconst help = `\n  blasto live\n`;\n")
            self.assertEqual(coverage.cli_commands(root), {"blasto live"})

    def test_repository_routes_are_scanned(self):
        routes = coverage.code_routes(ROOT)
        for route in ["POST /api/intake/bugs", "POST /api/intake/feature-requests", "POST /api/intake/telemetry"]:
            with self.subTest(route):
                self.assertIn(route, routes)


class SpecAskCheck(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name)
        write(self.root / "CLAUDE.md", "See spec/app.blastospec.\n")
        write(self.root / "AGENTS.md", "See spec/app.blastospec.\n")
        write(
            self.root / ".github" / "pull_request_template.md",
            "Update the BlastoSpec when behavior changes.\n",
        )
        write(
            self.root / "src" / "main.rs",
            "const HELP: &str = \"\n  blasto spec ask [folder] question\n\";\n",
        )

    def tearDown(self):
        self.tmp.cleanup()

    def run_check(self, spec_text, settings=None, env=None):
        write(self.root / "spec" / "app.blastospec", spec_text)
        if settings is not None:
            write(self.root / "blastospec.enforcement.json", json.dumps(settings))
        merged = os.environ.copy()
        merged.pop("BLASTOSPEC_SPEC_ASK_CHECK", None)
        merged["GITHUB_ACTIONS"] = "true"
        if env:
            merged.update(env)
        result = subprocess.run(
            [sys.executable, str(SCRIPT), "--root", str(self.root), "--json"],
            check=False,
            capture_output=True,
            text=True,
            env=merged,
        )
        return result, json.loads(result.stdout)

    def test_missing_command_is_a_finding(self):
        result, report = self.run_check(
            '{"purpose":"A shop cart."}',
            {"spec_ask_check": "warn", "coverage_check": "off", "require_spec": "off",
             "cross_repo": "off", "scheduled_review": "off", "pr_reminder": "off"},
        )
        self.assertEqual(result.returncode, 0)
        self.assertTrue(any("blasto spec ask" in item for item in report["findings"]["spec_ask_check"]))

    def test_described_command_passes(self):
        result, report = self.run_check(
            '{"purpose":"blasto spec ask answers a question from the specs and works offline."}',
            {"spec_ask_check": "required", "coverage_check": "off", "require_spec": "off",
             "cross_repo": "off", "scheduled_review": "off", "pr_reminder": "off"},
        )
        self.assertEqual(result.returncode, 0, result.stdout)
        self.assertEqual(report["findings"]["spec_ask_check"], [])

    def test_required_fails_when_the_spec_omits_ask(self):
        result, report = self.run_check(
            '{"purpose":"A shop cart."}',
            {"spec_ask_check": "required", "coverage_check": "off", "require_spec": "off",
             "cross_repo": "off", "scheduled_review": "off", "pr_reminder": "off"},
        )
        self.assertEqual(result.returncode, 1)
        self.assertTrue(report["fail"])

    def test_off_skips_the_check(self):
        result, report = self.run_check(
            '{"purpose":"A shop cart."}',
            {"spec_ask_check": "off", "coverage_check": "off", "require_spec": "off",
             "cross_repo": "off", "scheduled_review": "off", "pr_reminder": "off"},
        )
        self.assertEqual(result.returncode, 0)
        self.assertEqual(report["findings"]["spec_ask_check"], [])
        self.assertIn("spec_ask_check: off", subprocess.run(
            [sys.executable, str(SCRIPT), "--root", str(self.root)],
            check=False, capture_output=True, text=True,
            env={**os.environ, "BLASTOSPEC_SPEC_ASK_CHECK": "off", "GITHUB_ACTIONS": "true"},
        ).stdout)

    def test_environment_variable_overrides_the_file(self):
        result, report = self.run_check(
            '{"purpose":"A shop cart."}',
            {"spec_ask_check": "warn", "coverage_check": "off", "require_spec": "off",
             "cross_repo": "off", "scheduled_review": "off", "pr_reminder": "off"},
            env={"BLASTOSPEC_SPEC_ASK_CHECK": "required"},
        )
        self.assertEqual(result.returncode, 1)
        self.assertEqual(report["level"]["spec_ask_check"], "required")

    def test_partial_description_asks_for_question_and_offline(self):
        _, report = self.run_check(
            '{"purpose":"Use blasto spec ask."}',
            {"spec_ask_check": "warn", "coverage_check": "off", "require_spec": "off",
             "cross_repo": "off", "scheduled_review": "off", "pr_reminder": "off"},
        )
        findings = " ".join(report["findings"]["spec_ask_check"])
        self.assertIn("question", findings)
        self.assertIn("offline", findings)


class Enforcement(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.root = Path(directory.name)
        self.put("CLAUDE.md", "Read spec/service.blastospec.")
        self.put("AGENTS.md", "Read spec/service.blastospec.")
        self.put(coverage.SETTINGS_FILE, (ROOT / coverage.SETTINGS_FILE).read_text(encoding="utf-8"))
        self.spec("/api/listed")

    def put(self, name, text):
        write(self.root / name, text)

    def spec(self, *paths):
        self.put("spec/service.blastospec", json.dumps({"endpoints": [{"method": "GET", "path": p} for p in paths]}))

    def check(self, **variables):
        env = {k: v for k, v in os.environ.items() if not k.startswith("BLASTOSPEC_") and k != "GITHUB_ACTIONS"}
        done = subprocess.run([sys.executable, str(SCRIPT), "--root", str(self.root)], env={**env, **variables}, capture_output=True, text=True)
        return done.returncode, done.stdout

    def test_repository_requires_coverage_and_spec(self):
        level = json.loads((ROOT / coverage.SETTINGS_FILE).read_text(encoding="utf-8"))
        self.assertEqual((level["coverage_check"], level["require_spec"]), ("required", "required"))

    def test_listed_route_passes(self):
        self.put("blasto/routes.blasto", 'if (action === "GET /api/listed") {}')
        # The workflow passes unset repository variables as empty strings.
        self.assertEqual(self.check(BLASTOSPEC_COVERAGE_CHECK="", BLASTOSPEC_REQUIRE_SPEC="")[0], 0)

    def test_unlisted_routes_fail(self):
        for source in ['if (action === "GET /api/extra") {}', 'if (action === "GET /extra") {}', 'if (path.startsWith("/api/extra/")) {}',
                       'const part = record(rest, "extra", "none");']:
            with self.subTest(source):
                self.put("blasto/routes.blasto", source)
                code, output = self.check()
                self.assertEqual(code, 1, output)
                self.assertIn("extra", output)
                self.assertIn("(blasto/routes.blasto) is not listed", output)

    def test_unlisted_command_fails(self):
        self.put("blasto/help.blasto", "const help = `\n  blasto extra\n`;")
        code, output = self.check()
        self.assertEqual(code, 1, output)
        self.assertIn("CLI command 'blasto extra'", output)

    def test_relative_route_needs_an_entry_under_a_mount(self):
        self.put("blasto/routes.blasto", 'if (path.startsWith("/api/admin/trust/")) {}')
        self.put("blasto/trust.blasto", 'if (key === "GET usage") {}')
        # The same path on a consumed service is not an entry for this one.
        self.spec("/api/admin/trust/audit", "/api/trust/usage")
        self.assertEqual(self.check()[0], 1)
        self.spec("/api/admin/trust/usage")
        self.assertEqual(self.check()[0], 0)

    def test_missing_spec_or_pointer_fails(self):
        self.put("AGENTS.md", "No pointer.")
        self.assertEqual(self.check()[0], 1)
        self.put("AGENTS.md", "Read spec/service.blastospec.")
        (self.root / "spec/service.blastospec").unlink()
        self.assertEqual(self.check()[0], 1)


if __name__ == "__main__":
    unittest.main()
