"""Validate a tracker snapshot and rehearse a local legacy-schema restore."""

import argparse
from hashlib import sha256
import json
from pathlib import Path
import sqlite3
import sys
from urllib.parse import urlsplit


def unique_fields(pairs):
    result = {}
    for key, value in pairs:
        if key in result:
            raise ValueError("Duplicate JSON field")
        result[key] = value
    return result


def validate(data):
    if not isinstance(data, dict):
        raise ValueError("Expected a tracker object")
    ids = {}
    counts = {}
    for collection in ("problems", "attempts", "zetamac"):
        rows = data.get(collection, [] if collection == "zetamac" else None)
        if not isinstance(rows, list):
            raise ValueError(f"Invalid collection: {collection}")
        known = set()
        for record in rows:
            record_id = record.get("id") if isinstance(record, dict) else None
            if not isinstance(record_id, str) or not record_id.strip() or record_id in known:
                raise ValueError(f"Missing or duplicate ID in {collection}")
            known.add(record_id)
        ids[collection] = known
        counts[collection] = len(rows)
    if any(not isinstance(a.get("problemId"), str) or a["problemId"] not in ids["problems"]
           for a in data["attempts"]):
        raise ValueError("Orphan attempt")
    source_keys = set()
    for problem in data["problems"]:
        url = urlsplit(problem.get("url", ""))
        host = (url.hostname or "").removeprefix("www.")
        path = url.path.rstrip("/")
        if url.scheme not in ("http", "https") or not host or not path:
            raise ValueError("Invalid problem URL")
        source_keys.add((host, path.lower() if host == "quantguide.io" else path))
    return {
        **counts,
        "zetamacFieldPresent": "zetamac" in data,
        "duplicateSourceKeys": counts["problems"] - len(source_keys),
    }


def restore(data, revision):
    schema = Path(__file__).resolve().parents[1] / "drizzle/0000_premium_butterfly.sql"
    payload = json.dumps(data, ensure_ascii=False, separators=(",", ":"), allow_nan=False)
    with sqlite3.connect(":memory:") as db:
        db.executescript(schema.read_text())
        db.execute(
            "INSERT INTO tracker_data (user_id, payload, revision) VALUES (?, ?, ?)",
            ("phase0-local-only", payload, revision),
        )
        db.commit()
        restored, restored_revision = db.execute(
            "SELECT payload, revision FROM tracker_data WHERE user_id = ?",
            ("phase0-local-only",),
        ).fetchone()
        if (restored, restored_revision) != (payload, revision):
            raise ValueError("Restored row differs from input")
        if validate(json.loads(restored)) != validate(data):
            raise ValueError("Restored record counts differ")
        if db.execute("PRAGMA integrity_check").fetchone() != ("ok",):
            raise ValueError("SQLite integrity check failed")
        changed = db.execute(
            "UPDATE tracker_data SET revision = revision + 1 WHERE user_id = ? AND revision = ?",
            ("phase0-local-only", revision - 1),
        ).rowcount
        if changed != 0:
            raise ValueError("Stale revision changed the restored row")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("snapshot", type=Path)
    parser.add_argument("--legacy", action="store_true", help="Validate a bare snapshot without an account revision")
    args = parser.parse_args()
    raw = args.snapshot.read_bytes()
    artifact = json.loads(raw, object_pairs_hook=unique_fields)
    if args.legacy:
        data, revision = artifact, None
    else:
        if not isinstance(artifact, dict):
            raise ValueError("Expected an account export envelope")
        data, revision = artifact.get("data"), artifact.get("revision")
        if type(revision) is not int or not 1 <= revision <= 2**53 - 1:
            raise ValueError("Invalid account revision")
    report = validate(data)
    restore(data, revision if revision is not None else 1)
    report.update(revision=revision, sha256=sha256(raw).hexdigest(), sqliteRestore="passed")
    print(json.dumps(report, indent=2))


if __name__ == "__main__":
    try:
        main()
    except (OSError, TypeError, ValueError, sqlite3.Error):
        sys.exit("Snapshot validation or restore failed. Inspect the file locally.")
