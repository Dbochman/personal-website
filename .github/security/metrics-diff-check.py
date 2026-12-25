"""Validate generated data directly from Git objects without application packages."""

from datetime import date, datetime, timedelta, timezone
import json
import math
import os
from pathlib import Path
import re
import subprocess
import sys


METRICS = {
    "docs/metrics/ga4-blog-daily.json": dict,
    "docs/metrics/ga4-history.json": list,
    "docs/metrics/github-billing-history.json": list,
    "docs/metrics/latest-multi-page.json": list,
    "docs/metrics/latest.json": dict,
    "docs/metrics/search-console-history.json": list,
}


def git(*args):
    return subprocess.run(
        ["git", "-c", "credential.helper=", *args],
        check=True, capture_output=True, timeout=30,
    ).stdout


def reject_constant(value):
    raise ValueError(f"Non-JSON number in metrics report: {value}")


def unique_keys(pairs):
    result = dict(pairs)
    if len(result) != len(pairs):
        raise ValueError("Duplicate JSON key in metrics report")
    return result


def read_report(blob, expected_type):
    if int(git("cat-file", "-s", blob)) > 10 * 1024 * 1024:
        raise ValueError("Oversized metrics report")
    report = json.loads(git("cat-file", "blob", blob).decode("utf8"),
                        parse_constant=reject_constant, object_pairs_hook=unique_keys)
    if not isinstance(report, expected_type):
        raise ValueError("Unexpected metrics report format")
    # Reject overflow (e.g. 1e999) as well as literal NaN/Infinity.
    json.dumps(report, allow_nan=False)
    return report


def timestamp(value):
    parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
    if parsed.tzinfo is None or parsed > datetime.now(timezone.utc) + timedelta(minutes=10):
        raise ValueError("Invalid collection time")
    return parsed


def check_numbers(row, *keys):
    for key in keys:
        value = row.get(key) if isinstance(row, dict) else None
        if type(value) not in (int, float) or not math.isfinite(value) or value < 0:
            raise ValueError(f"Invalid metric: {key}")


def check_strings(row, *keys):
    for key in keys:
        if not isinstance(row, dict) or not isinstance(row.get(key), str):
            raise ValueError(f"Invalid text field: {key}")


def check_rows(rows, labels, numbers):
    if not isinstance(rows, list):
        raise ValueError("Expected an array of report rows")
    for row in rows:
        check_strings(row, *labels)
        check_numbers(row, *numbers)


def check_billing(row):
    check_numbers(row.get("summary"), "totalMinutes", "totalGrossAmount",
                  "totalDiscountAmount", "totalNetAmount")
    check_strings(row.get("period"), "start", "end", "description")
    check_numbers(row.get("storage"), "gbHours", "grossAmount")
    runners = row.get("byRunner")
    if not isinstance(runners, dict) or not {"linux", "macos", "windows"} <= runners.keys():
        raise ValueError("Missing billing runner breakdown")
    for runner in runners.values():
        check_numbers(runner, "minutes", "grossAmount")
    check_rows(row.get("byRepository"), ("name",), ("minutes", "grossAmount"))


def check_traffic(row):
    counts = ("sessions", "users")
    check_numbers(row.get("summary"), *counts, "pageViews", "averageSessionDuration", "bounceRate")
    check_strings(row.get("period"), "description", "startDate", "endDate")
    check_rows(row.get("topPages"), ("page",), (*counts, "pageViews"))
    check_rows(row.get("blogPages", []), ("page",), (*counts, "pageViews"))
    check_rows(row.get("deviceBreakdown"), ("device",), counts)
    if "trafficSources" in row:
        check_rows(row["trafficSources"].get("channels"), ("channel",), counts)
        check_rows(row["trafficSources"].get("sources"), ("source", "medium"), counts)
    tools = row.get("toolInteractions")
    if tools is not None:
        check_numbers(tools, "total")
        check_rows(tools.get("byTool"), ("name",), ("total",))
        for tool in tools["byTool"]:
            check_rows(tool.get("actions"), ("action",), ("count",))


def validate_report(path, report, previous):
    name = Path(path).name
    if not report:
        raise ValueError("Empty metrics report")
    if name == "ga4-blog-daily.json":
        coverage = report["coverage"]
        start = date.fromisoformat(coverage["startDate"])
        end = date.fromisoformat(coverage["endDate"])
        if (report["schemaVersion"] != 1 or report["timeZone"] != previous["timeZone"]
                or coverage["startDate"] != previous["coverage"]["startDate"]
                or end < date.fromisoformat(previous["coverage"]["endDate"])
                or timestamp(report["collectedAt"]) < timestamp(previous["collectedAt"])
                or not report["days"] or len(report["days"]) != (end - start).days + 1):
            raise ValueError("Missing or regressing daily blog coverage")
        for index, day in enumerate(report["days"]):
            if day["date"] != (start + timedelta(days=index)).isoformat() or not isinstance(day["pages"], list):
                raise ValueError("Invalid daily blog row")
            pages = set()
            for row in day["pages"]:
                page = row["page"]
                if page in pages or not page.startswith("/blog/") or page == "/blog/":
                    raise ValueError("Invalid or duplicate blog page")
                pages.add(page)
                check_numbers(row, "pageViews", "users", "sessions")
            if day["pageViews"] != sum(row["pageViews"] for row in day["pages"]):
                raise ValueError("Incorrect daily blog total")
    elif name == "latest.json":
        if timestamp(report["generated"]) < timestamp(previous["generated"]):
            raise ValueError("Regressing summary")
        for key in ("analytics", "searchConsole"):
            if timestamp(report[key]["lastCheck"]) < timestamp(previous[key]["lastCheck"]):
                raise ValueError("Regressing summary source")
        check_numbers(report["analytics"], "sessions_7d", "users_7d", "pageviews_7d", "avgSessionDuration", "bounceRate")
        check_rows(report["analytics"].get("topPages"), ("page",), ("pageViews",))
        check_numbers(report["searchConsole"], "clicks", "impressions", "averageCTR", "averagePosition")
        if "webVitals" in report:
            for metric in report["webVitals"]["metrics"].values():
                check_numbers(metric, "average", "count")
    elif name == "latest-multi-page.json":
        for row in report:
            timestamp(row["collectedAt"])
            check_numbers(row, "performance", "accessibility", "seo", "bestPractices")
            check_strings(row, "page", "url", "lcp", "fcp", "cls", "tbt")
    else:
        dates = [date.fromisoformat(row["date"]) for row in report]
        if dates != sorted(set(dates)) or len(report) < len(previous):
            raise ValueError("Truncated, duplicate or unordered history")
        for row in report:
            if name == "github-billing-history.json":
                check_billing(row)
            elif name == "ga4-history.json":
                check_traffic(row)
            else:
                check_numbers(row["summary"], "totalClicks", "totalImpressions", "averageCTR", "averagePosition")
                check_rows(row.get("topPages", []), ("page",), ("clicks", "impressions", "ctr", "position"))
        key = "collectedAt" if name == "search-console-history.json" else "timestamp"
        if (dates[-1] < date.fromisoformat(previous[-1]["date"])
                or timestamp(report[-1][key]) < timestamp(previous[-1][key])):
            raise ValueError("Regressing history")
        if name == "ga4-history.json":
            period = report[-1]["period"]
            if (period["dataState"] != "finalized"
                    or date.fromisoformat(period["endDate"]) < date.fromisoformat(previous[-1]["period"]["endDate"])):
                raise ValueError("Incomplete or regressing GA4 coverage")


def metrics_only(base, head, merge):
    parents = re.findall(rb"^parent ([0-9a-f]{40})$",
                         git("cat-file", "commit", merge).split(b"\n\n", 1)[0], re.M)
    if parents != [base.encode(), head.encode()]:
        raise ValueError("GitHub merge revision does not match the PR base and head")
    return reports_only(base, merge)


def reports_only(base, revision):
    changes = git("diff", "--raw", "--no-abbrev", "--no-renames", "-z", base, revision)
    fields = changes.split(b"\0")
    if not changes or fields[-1] != b"" or (len(fields) - 1) % 2:
        return False

    reports = []
    for header, raw_path in zip(fields[:-1:2], fields[1::2]):
        expected_type = METRICS.get(os.fsdecode(raw_path))
        if expected_type is None:
            return False
        old_mode, new_mode, old, blob, status = header.decode("ascii").split()
        if (old_mode, new_mode, status) != (":100644", "100644", "M"):
            return False
        reports.append((os.fsdecode(raw_path), expected_type, old, blob))
    for path, expected_type, old, blob in reports:
        validate_report(path, read_report(blob, expected_type), read_report(old, expected_type))
        print(f"Validated {path}")
    return True


def main():
    push = sys.argv[1:] == ["--push"]
    if not push and not re.fullmatch(r"automation/metrics-[0-9]+-[0-9]+", os.environ["HEAD_REF"]):
        return
    base, merge = os.environ["BASE_SHA"], os.environ["GITHUB_SHA"]
    head = merge if push else os.environ["HEAD_SHA"]
    if not all(re.fullmatch(r"[0-9a-f]{40}", revision) for revision in (base, head, merge)):
        raise ValueError("Invalid PR revision")
    verified = reports_only(base, merge) if push else metrics_only(base, head, merge)
    if verified:
        with Path(os.environ["GITHUB_OUTPUT"]).open("a", encoding="utf-8") as output:
            output.write("metrics_only=true\n")
        print("Verified generated metrics-only update")


if __name__ == "__main__":
    main()
