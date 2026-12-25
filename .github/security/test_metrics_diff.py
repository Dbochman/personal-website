from copy import deepcopy
import importlib.util
import json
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
        self.snapshot = {"date": "2026-12-08", "timestamp": "2026-12-08T15:00:00Z",
                         "summary": {"sessions": 3, "users": 2, "pageViews": 5,
                                     "averageSessionDuration": 10, "bounceRate": 0},
                         "topPages": [], "deviceBreakdown": [],
                         "period": {"description": "7d", "startDate": "2026-11-30",
                                    "endDate": "2026-12-06", "dataState": "finalized"}}
        self.report.write_text(json.dumps([self.snapshot]))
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
        self.report.write_text(json.dumps([dict(self.snapshot, timestamp="2026-12-08T16:00:00Z")]))
        head = self.commit()
        self.assertTrue(policy.reports_only(self.base, head))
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

    def test_rejects_regressions_duplicates_and_non_finite_metrics(self):
        for data in ([], [self.snapshot, self.snapshot],
                     [dict(self.snapshot, timestamp="2026-12-07T15:00:00Z")],
                     [dict(self.snapshot, summary=dict(self.snapshot["summary"], users=-1))]):
            self.report.write_text(json.dumps(data))
            with self.assertRaises(ValueError):
                self.check_merge(self.commit())
        for invalid in ('[{"a":1,"a":2}]', '[1e999]'):
            self.report.write_text(invalid)
            with self.assertRaises(ValueError):
                self.check_merge(self.commit())

    def test_checks_blog_coverage_and_totals_including_days_without_views(self):
        path = "docs/metrics/ga4-blog-daily.json"
        daily = {"schemaVersion": 1, "timeZone": "America/New_York", "collectedAt": "2026-12-08T15:00:00Z",
                 "coverage": {"startDate": "2026-12-06", "endDate": "2026-12-06"},
                 "days": [{"date": "2026-12-06", "pageViews": 0, "pages": []}]}
        policy.validate_report(path, daily, daily)
        for invalid in (dict(daily, days=[]), dict(daily, days=[dict(daily["days"][0], pageViews=2)]),
                        dict(daily, timeZone="UTC"), dict(daily, collectedAt="2026-12-07T15:00:00Z")):
            with self.assertRaises(ValueError):
                policy.validate_report(path, invalid, daily)

    def test_rejects_broken_traffic_chart_inputs(self):
        for change in ({"topPages": [{}]}, {"blogPages": {}}, {"deviceBreakdown": [None]},
                       {"trafficSources": {"channels": []}}, {"toolInteractions": {"total": 1}}):
            with self.subTest(change=change), self.assertRaises(ValueError):
                policy.check_traffic(dict(self.snapshot, **change))

    def test_rejects_missing_billing_fields_used_by_the_dashboard(self):
        path = "docs/metrics/github-billing-history.json"
        report = [{"date": "2026-12-08", "timestamp": "2026-12-08T15:00:00Z",
                   "period": {"start": "2026-12-01", "end": "2026-12-08", "description": "month"},
                   "summary": {"totalMinutes": 1, "totalGrossAmount": 1, "totalDiscountAmount": 1, "totalNetAmount": 0},
                   "byRunner": {runner: {"minutes": 1, "grossAmount": 1} for runner in ("linux", "macos", "windows")},
                   "byRepository": [{"name": "site", "minutes": 1, "grossAmount": 1}],
                   "storage": {"gbHours": 1, "grossAmount": 0}}]
        policy.validate_report(path, report, report)
        for keys in (("summary", "totalNetAmount"), ("summary", "totalDiscountAmount"),
                     ("byRunner", "linux", "grossAmount"), ("byRunner", "windows"),
                     ("byRepository", 0, "minutes"), ("byRepository",), ("period", "description"),
                     ("storage", "gbHours"), ("storage", "grossAmount")):
            invalid = deepcopy(report)
            obj = invalid[0]
            for key in keys[:-1]:
                obj = obj[key]
            del obj[keys[-1]]
            with self.subTest(keys=keys), self.assertRaises(ValueError):
                policy.validate_report(path, invalid, report)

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
