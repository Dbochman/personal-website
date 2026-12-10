import importlib.util
import os
from pathlib import Path
import subprocess
import tempfile
import unittest


spec = importlib.util.spec_from_file_location("metrics_diff", Path(__file__).with_name("metrics-diff-check.py"))
policy = importlib.util.module_from_spec(spec)
spec.loader.exec_module(policy)


class MetricsDiffTests(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        previous = Path.cwd()
        os.chdir(directory.name)
        self.addCleanup(os.chdir, previous)
        self.git("init", "-q")
        self.git("config", "user.name", "Fixture")
        self.git("config", "user.email", "fixture@example.invalid")
        self.report = Path("docs/metrics/ga4-history.json")
        self.report.parent.mkdir(parents=True)
        self.report.write_text("[]")
        Path("package-lock.json").write_text("{}")
        self.base = self.commit()

    def git(self, *args, **kwargs):
        return subprocess.check_output(["git", *args], text=True, **kwargs).strip()

    def commit(self):
        self.git("add", ".")
        self.git("commit", "-qm", "fixture")
        return self.git("rev-parse", "HEAD")

    def check_merge(self, head, tree=None):
        merge = self.git("commit-tree", tree or f"{head}^{{tree}}",
                         "-p", self.base, "-p", head, input="Synthetic merge\n")
        return policy.metrics_only(self.base, head, merge)

    def test_accepts_an_existing_generated_report_update(self):
        self.report.write_text('[{"date":"2026-12-09"}]')
        head = self.commit()
        self.assertTrue(self.check_merge(head))
        with self.assertRaisesRegex(ValueError, "does not match"):
            policy.metrics_only(self.base, head, head)

    def test_rejects_a_merge_with_extra_code_or_unrecognized_json(self):
        self.report.write_text('[{"date":"2026-12-09"}]')
        head = self.commit()
        Path("package-lock.json").write_text('{"changed":true}')
        self.assertFalse(self.check_merge(head, f"{self.commit()}^{{tree}}"))
        self.git("reset", "--hard", head)
        Path("docs/metrics/new.json").write_text("{}")
        self.assertFalse(self.check_merge(self.commit()))

    def test_rejects_report_deletion_and_symlinks(self):
        self.report.unlink()
        self.assertFalse(self.check_merge(self.commit()))
        self.report.symlink_to("../../package-lock.json")
        self.assertFalse(self.check_merge(self.commit()))

    def test_rejects_malformed_reports_and_wrong_json_types(self):
        self.report.write_text("{")
        with self.assertRaises(ValueError):
            self.check_merge(self.commit())
        self.report.write_text("[NaN]")
        with self.assertRaisesRegex(ValueError, "Non-JSON number"):
            self.check_merge(self.commit())
        self.report.write_text('{"object":"instead of array"}')
        with self.assertRaisesRegex(ValueError, "Unexpected metrics report format"):
            self.check_merge(self.commit())


if __name__ == "__main__":
    unittest.main()
