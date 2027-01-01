"""Makes approved demos live: stores their files where the backend reads them, then adds them to its manifest.

    python publish.py lat-pulldown --backend ../../../urec-live-backend    these exercises
    python publish.py --backend ../../../urec-live-backend                 every live demo again, for another storage

The storage is the backend's own, from the same variables: MEDIA_STORAGE (local, the default, or s3), MEDIA_LOCAL_DIR,
and MEDIA_S3_ENDPOINT, MEDIA_S3_BUCKET, MEDIA_S3_ACCESS_KEY and MEDIA_S3_SECRET_KEY. The manifest is only changed once
every file is stored. Commit and deploy it, and the demos are live."""
import argparse
import json
import os
import sys
from pathlib import Path

from demos import output

HERE = Path(__file__).resolve().parent
PREFIX = "exercise-demos/"                                  # as in the backend's ExerciseDemoService
MANIFEST = Path("src/main/resources/exercise-demos/manifest.json")


def storage(env):
    """Where the files go, and a function that stores one."""
    kind = env.get("MEDIA_STORAGE", "").strip().lower() or "local"
    if kind == "local":
        folder = Path(env.get("MEDIA_LOCAL_DIR") or Path.home() / ".urec-live" / "chat-media")

        def write(name, data):
            path = folder / PREFIX / name
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(data)
        return str(folder / PREFIX), write
    if kind != "s3":
        sys.exit(f"MEDIA_STORAGE must be local or s3, not {kind}")
    names = [f"MEDIA_S3_{n}" for n in ("ENDPOINT", "BUCKET", "ACCESS_KEY", "SECRET_KEY")]
    missing = [n for n in names if not env.get(n, "").strip()]
    if missing:
        sys.exit(f"MEDIA_STORAGE=s3 needs {', '.join(missing)}")
    endpoint, bucket, access, secret = (env[n].strip() for n in names)
    import boto3
    from botocore.config import Config

    # the backend's own settings for Cloudflare R2, which doesn't support every checksum
    client = boto3.client("s3", endpoint_url=endpoint, region_name="auto", aws_access_key_id=access, aws_secret_access_key=secret,
                          config=Config(s3={"addressing_style": "path"}, request_checksum_calculation="when_required",
                                        response_checksum_validation="when_required"))
    return f"bucket {bucket}, {PREFIX}", lambda name, data: client.put_object(
        Bucket=bucket, Key=PREFIX + name, Body=data, ContentType="image/webp")


def read(path):
    return {d["key"]: d for d in json.loads(path.read_text(encoding="utf-8"))["demos"]}


def main(args=None):
    ask = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ask.add_argument("exercises", nargs="*", help="catalog ids of approved exercises. None: every demo that's live already")
    ask.add_argument("--backend", type=Path, required=True, help="the backend's folder")
    ask.add_argument("--from", dest="source", type=Path, default=HERE / "out", help="where the rendered files are")
    a = ask.parse_args(args)
    manifest = a.backend / MANIFEST
    if not manifest.is_file():
        sys.exit(f"{manifest} doesn't exist. Is {a.backend} the backend, on a branch with the exercise demos?")
    known = read(a.source / "manifest.json" if a.exercises else manifest)
    unknown = [k for k in a.exercises if k not in known]
    if unknown:
        sys.exit(f"Not rendered yet: {', '.join(unknown)}")
    demos = [known[k] for k in a.exercises or known]
    files = [v[kind] for d in demos for v in d["views"] for kind in ("file", "poster")]
    missing = [f for f in files if not (a.source / f).is_file()]
    if missing:
        sys.exit(f"{a.source} doesn't have {', '.join(missing)}")
    where, store = storage(os.environ)
    for f in files:
        store(f, (a.source / f).read_bytes())
    print(f"Stored {len(files)} files of {len(demos)} exercises in {where}")
    if a.exercises:
        output.write_manifest(manifest, demos)
        print(f"Added to {manifest}. Commit and deploy it to make them live.")


if __name__ == "__main__":
    main()
