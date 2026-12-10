"""Qualify a GitHub merge revision for the generated-metrics audit policy."""

import json
import os
from pathlib import Path
import re
import subprocess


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


def metrics_only(base, head, merge):
    parents = re.findall(rb"^parent ([0-9a-f]{40})$",
                         git("cat-file", "commit", merge).split(b"\n\n", 1)[0], re.M)
    if parents != [base.encode(), head.encode()]:
        raise ValueError("GitHub merge revision does not match the PR base and head")

    changes = git("diff", "--raw", "--no-abbrev", "--no-renames", "-z", base, merge)
    fields = changes.split(b"\0")
    if not changes or fields[-1] != b"" or (len(fields) - 1) % 2:
        return False

    for header, raw_path in zip(fields[:-1:2], fields[1::2]):
        expected_type = METRICS.get(os.fsdecode(raw_path))
        if expected_type is None:
            return False
        old_mode, new_mode, _, blob, status = header.decode("ascii").split()
        if (old_mode, new_mode, status) != (":100644", "100644", "M"):
            return False
        if int(git("cat-file", "-s", blob)) > 10 * 1024 * 1024:
            raise ValueError(f"Oversized metrics report: {os.fsdecode(raw_path)}")
        report = json.loads(git("cat-file", "blob", blob), parse_constant=reject_constant)
        if not isinstance(report, expected_type):
            raise ValueError(f"Unexpected metrics report format: {os.fsdecode(raw_path)}")
    return True


def main():
    if not re.fullmatch(r"automation/metrics-[0-9]+-[0-9]+", os.environ["HEAD_REF"]):
        return
    base, head, merge = (os.environ[key] for key in ("BASE_SHA", "HEAD_SHA", "GITHUB_SHA"))
    if not all(re.fullmatch(r"[0-9a-f]{40}", revision) for revision in (base, head, merge)):
        raise ValueError("Invalid PR revision")
    if metrics_only(base, head, merge):
        with Path(os.environ["GITHUB_OUTPUT"]).open("a", encoding="utf-8") as output:
            output.write("metrics_only=true\n")
        print("Verified generated metrics-only PR")


if __name__ == "__main__":
    main()
