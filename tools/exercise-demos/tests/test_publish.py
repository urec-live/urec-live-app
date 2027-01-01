"""Making demos live: files first, then the backend's manifest."""
import json
import threading
from http.server import BaseHTTPRequestHandler, HTTPServer

import pytest

import publish

SECRET = "a-secret-that-must-stay-out-of-the-output"


def demo(key, tag):
    return {"key": key, "names": [key], "lead": "side", "loopMs": 7000, "views": [
        {"view": v, "label": v.title(), "file": f"{key}/{v}-{tag}.webp", "poster": f"{key}/{v}-poster-{tag}.webp"} for v in ("front", "side", "back")]}


@pytest.fixture
def places(tmp_path, monkeypatch):
    """Two rendered exercises, a backend in which another one is live, and an empty local storage."""
    for name in ("MEDIA_STORAGE", "MEDIA_S3_ENDPOINT", "MEDIA_S3_BUCKET", "MEDIA_S3_ACCESS_KEY", "MEDIA_S3_SECRET_KEY"):
        monkeypatch.delenv(name, raising=False)
    monkeypatch.setenv("MEDIA_LOCAL_DIR", str(tmp_path / "media"))
    rendered, backend = tmp_path / "out", tmp_path / "backend"
    squat, curl = demo("squat", "11111111"), demo("curl", "22222222")
    for d in (squat, curl):
        for v in d["views"]:
            for f in (v["file"], v["poster"]):
                (rendered / f).parent.mkdir(parents=True, exist_ok=True)
                (rendered / f).write_bytes(f.encode())
    (rendered / "manifest.json").write_text(json.dumps({"demos": [squat, curl]}))
    manifest = backend / publish.MANIFEST
    manifest.parent.mkdir(parents=True)
    manifest.write_text(json.dumps({"demos": [demo("row", "33333333")]}))
    return rendered, backend, manifest


def run(places, *exercises):
    publish.main([*exercises, "--from", str(places[0]), "--backend", str(places[1])])


def live(places):
    return [d["key"] for d in json.loads(places[2].read_text())["demos"]]


def test_only_the_named_exercise_goes_live(places, tmp_path):
    run(places, "squat")
    stored = tmp_path / "media" / "exercise-demos"
    assert sorted(p.relative_to(stored).as_posix() for p in stored.rglob("*.webp")) == sorted(
        f"squat/{v}{still}-11111111.webp" for v in ("front", "side", "back") for still in ("", "-poster"))
    assert (stored / "squat" / "side-11111111.webp").read_bytes() == b"squat/side-11111111.webp"
    assert live(places) == ["row", "squat"]                                 # the one that was live stays


def test_a_new_version_replaces_the_entry(places):
    places[2].write_text(json.dumps({"demos": [demo("squat", "00000000")]}))
    run(places, "squat")
    entries = json.loads(places[2].read_text())["demos"]
    assert [e["views"][0]["file"] for e in entries] == ["squat/front-11111111.webp"]


@pytest.mark.parametrize("break_it, message", [
    (lambda rendered: (rendered / "squat" / "back-11111111.webp").unlink(), "back-11111111.webp"),
    (lambda rendered: (rendered / "manifest.json").write_text('{"demos": []}'), "Not rendered yet: squat")])
def test_nothing_is_stored_when_something_is_missing(places, tmp_path, break_it, message):
    break_it(places[0])
    with pytest.raises(SystemExit, match=message):
        run(places, "squat")
    assert not (tmp_path / "media").exists() and live(places) == ["row"]


def test_without_names_it_stores_what_is_live_and_changes_nothing(places, tmp_path):
    places[2].write_text(json.dumps({"demos": [demo("curl", "22222222")]}))
    before = places[2].read_bytes()
    run(places)
    assert {p.parent.name for p in (tmp_path / "media").rglob("*.webp")} == {"curl"}
    assert places[2].read_bytes() == before


def test_a_folder_that_is_not_the_backend_is_refused(places, tmp_path):
    with pytest.raises(SystemExit, match="Is .* the backend"):
        publish.main(["squat", "--from", str(places[0]), "--backend", str(tmp_path)])


@pytest.fixture
def bucket(monkeypatch):
    """A stand-in for Cloudflare R2 that keeps what it's sent, or refuses it."""
    class Bucket(BaseHTTPRequestHandler):
        got, refuse = {}, False

        def do_PUT(self):
            body = self.rfile.read(int(self.headers["Content-Length"]))
            if not self.refuse:
                self.got[self.path] = (self.headers["Content-Type"], body, self.headers["Authorization"])
            self.send_response(403 if self.refuse else 200)
            self.send_header("Content-Length", "0")
            self.end_headers()

        def log_message(self, *_):
            pass

    Bucket.got = {}
    server = HTTPServer(("127.0.0.1", 0), Bucket)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    for name, value in {"MEDIA_STORAGE": "s3", "MEDIA_S3_ENDPOINT": f"http://127.0.0.1:{server.server_port}", "MEDIA_S3_BUCKET": "photos",
                        "MEDIA_S3_ACCESS_KEY": "an-access-key", "MEDIA_S3_SECRET_KEY": SECRET}.items():
        monkeypatch.setenv(name, value)
    yield Bucket
    server.shutdown()


def test_r2_gets_the_files_the_backend_will_ask_for(places, bucket, capsys):
    run(places, "squat")
    assert len(bucket.got) == 6 and live(places) == ["row", "squat"]
    kind, body, signed = bucket.got["/photos/exercise-demos/squat/side-11111111.webp"]
    assert (kind, body) == ("image/webp", b"squat/side-11111111.webp") and "an-access-key" in signed
    said = capsys.readouterr()
    assert SECRET not in said.out + said.err and "photos" in said.out


def test_a_refused_upload_leaves_the_manifest_alone(places, bucket):
    bucket.refuse = True
    with pytest.raises(Exception, match="403|Forbidden"):
        run(places, "squat")
    assert live(places) == ["row"]


def test_missing_r2_settings_are_named(places, bucket, monkeypatch):
    monkeypatch.setenv("MEDIA_S3_BUCKET", " ")
    monkeypatch.delenv("MEDIA_S3_SECRET_KEY")
    with pytest.raises(SystemExit, match="needs MEDIA_S3_BUCKET, MEDIA_S3_SECRET_KEY"):
        run(places, "squat")
