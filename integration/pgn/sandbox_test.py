"""In-process HTTP tests. No remote requests, accounts or personal images."""
from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta
from io import BytesIO
import json
import unittest
from uuid import uuid4

from fastapi import FastAPI
from fastapi.testclient import TestClient
from PIL import Image
from sandbox import mount, PREFIX, START, END, MAX_FILE, pillow_heif

BUILDING, ROAD = "B-3BB83D6C7D", "R-55D7D62590"
HEADERS = {"Origin": "https://testserver", "X-PGN": "1"}


def sample(color, fmt):
    buf = BytesIO()
    exif = Image.Exif()
    exif[270] = "private metadata"
    Image.new("RGB", (64, 64), color).save(buf, fmt, exif=exif)
    return buf.getvalue()


class Sandbox(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.app = FastAPI()
        mount(cls.app, clock=lambda: cls.now)

    def new_client(self):
        client = TestClient(self.app, base_url="https://testserver")
        self.addCleanup(client.close)
        response = client.get(PREFIX + "/session")
        self.assertIn("no-store", response.headers["Cache-Control"])
        self.assertEqual(response.json()["role"], "member")
        return client

    def setUp(self):
        type(self).now = START
        self.c = self.new_client()

    def post(self, path, **body):
        return self.c.post(PREFIX + path, headers=HEADERS, json=body)

    def photos(self):
        return self.c.get(PREFIX + "/photos").json()["rows"]

    def upload(self, color="red", fmt="PNG", *, key=None, raw=None, targets=(BUILDING,), **changes):
        ext, mime = {"JPEG": ("jpg", "image/jpeg"), "PNG": ("png", "image/png"),
                     "HEIF": ("heic", "image/heic")}[fmt]
        data = dict(lon=-73.72643, lat=40.78739, targets=json.dumps(targets), rightsAccepted="true", note="test")
        data.update(changes)
        files = {"file": ("test." + ext, raw if raw is not None else sample(color, fmt), mime)}
        return self.c.post(PREFIX + "/photos", data=data, files=files,
                           headers={**HEADERS, "Idempotency-Key": key or str(uuid4())})

    def approve(self, key):
        return self.post(f"/photos/{key}/review", version=1, status="approved")

    def test_roles_cookie_scope_and_retries(self):
        self.assertEqual(self.c.post(PREFIX+"/role", json={"role": "reviewer"},
                                     headers={"X-PGN": "1", "Origin": "https://wrong.test"}).status_code, 403)
        self.assertEqual(self.c.post(PREFIX+"/role", json={"role": "reviewer"},
                                     headers={"Origin": "https://testserver"}).status_code, 403)
        token = str(uuid4())
        first = self.upload(key=token)
        key = first.json()["id"]
        self.assertEqual(first.status_code, 201)
        self.assertEqual(self.upload(key=token).json()["id"], key)
        self.assertEqual(self.upload(key=token, note="changed").status_code, 409)
        self.assertEqual(self.upload().status_code, 409)
        self.assertEqual(self.approve(key).status_code, 403)
        other = self.new_client()
        self.assertEqual(other.get(PREFIX+"/photos").json()["rows"], [])
        self.assertEqual(other.get(PREFIX+f"/photos/{key}/preview").status_code, 404)
        self.assertEqual(other.post(PREFIX+f"/photos/{key}/withdraw", json={"version": 1}, headers=HEADERS).status_code, 404)
        other.post(PREFIX+"/role", json={"role": "reviewer"}, headers=HEADERS)
        self.assertEqual(other.post(PREFIX+f"/photos/{key}/review", json={"status": "approved", "version": 1},
                                    headers=HEADERS).status_code, 404)
        self.post("/role", role="reviewer")
        self.assertEqual(self.upload("blue").status_code, 403)
        with ThreadPoolExecutor(max_workers=2) as pool:
            responses = list(pool.map(self.approve, [key, key]))
        self.assertEqual(sorted(r.status_code for r in responses), [200, 409])
        self.assertEqual(other.get(PREFIX+"/state").json()["photos"], [])
        self.assertEqual(self.post("/role", role="member").json()["points"], 10)

    def test_concurrent_daily_bonus_and_withdrawal(self):
        keys = [self.upload("red", targets=(BUILDING, ROAD)).json()["id"],
                self.upload("blue", "JPEG").json()["id"]]
        self.post("/role", role="reviewer")
        with ThreadPoolExecutor(max_workers=2) as pool:
            self.assertEqual(sorted(x.json()["award"] for x in pool.map(self.approve, keys)), [0, 10])
        state = lambda: self.c.get(PREFIX+"/state").json()
        self.assertEqual(state(), {"photos": [BUILDING, ROAD], "needs": [], "restored": []})
        self.post("/role", role="member")
        for i, key in enumerate(keys):
            self.assertEqual(self.post(f"/photos/{key}/withdraw", version=1).status_code, 409)
            row = self.post(f"/photos/{key}/withdraw", version=2).json()
            self.assertEqual((row["status"], row["lon"], row["lat"], row["note"], row["targets"]),
                             ("withdrawn", None, None, "", []))
            self.assertEqual(self.c.get(PREFIX+f"/photos/{key}/preview").status_code, 404)
            self.assertEqual(state()["photos"], [BUILDING] if i == 0 else [])
        self.assertEqual(self.upload().status_code, 409)
        third = self.upload("green").json()["id"]
        self.post("/role", role="reviewer")
        self.assertEqual(self.approve(third).json()["award"], 0)
        self.assertEqual(self.post("/role", role="member").json()["points"], 10)

    def test_seven_submission_days_late_review(self):
        keys = []
        for d in range(-1, 8):
            type(self).now = START + timedelta(days=d)
            self.assertEqual(self.c.get(PREFIX+"/session").json()["active"], 0 <= d < 7)
            keys.append(self.upload((d+5, 0, 255)).json()["id"])
        self.assertEqual(type(self).now, END)
        self.assertEqual([r["id"] for r in self.photos()], list(reversed(keys)))
        self.post("/role", role="reviewer")
        self.assertEqual([self.approve(k).json()["award"] for k in keys], [0] + [10]*7 + [0])
        self.assertEqual(self.post("/role", role="member").json()["points"], 70)

    def test_upload_validation_and_privacy(self):
        for invalid in (dict(targets=["R-0000000000"]), dict(targets=[]), dict(targets=[ROAD, ROAD]),
                        dict(lat=0), dict(heading=360), dict(rightsAccepted="false"), dict(note="x"*501)):
            self.assertEqual(self.upload(**invalid).status_code, 422)
        self.assertEqual(self.upload(raw=b"x"*(MAX_FILE+1)).status_code, 413)
        self.assertEqual(self.upload(fmt="HEIF", raw=b"not HEIC").status_code, 415)
        formats = ["PNG", "JPEG"] + (["HEIF"] if pillow_heif else [])
        keys = []
        for color, fmt in zip(["green", "blue", "yellow"], formats):
            r = self.upload(color, fmt)
            self.assertEqual(r.status_code, 201)
            key = r.json()["id"]
            keys.append(key)
            preview = self.c.get(PREFIX+f"/photos/{key}/preview")
            self.assertIn("no-store", preview.headers["Cache-Control"])
            with Image.open(BytesIO(preview.content)) as image:
                self.assertEqual(image.format, "JPEG")
                self.assertFalse(image.getexif())
        self.assertEqual(len(self.photos()), len(formats))
        self.post("/role", role="reviewer")
        for key, status in zip(keys, ["retake", "rejected"]):
            url = f"/photos/{key}/review"
            self.assertEqual(self.post(url, version=1, status=status).status_code, 422)
            self.assertEqual(self.post(url, version=1, status=status, reason="test").json()["award"], 0)
        self.assertEqual(self.c.get(PREFIX+"/state").json()["photos"], [])

    def test_drive_reference_private_and_optional(self):
        ref = "test_Private-DRIVE_0123"
        for bad in ("https://example.test/" + ref, "short", "x"*181, "照片编号abc123xyz"):
            self.assertEqual(self.upload(driveId=bad).status_code, 422)
        result = self.upload(driveId=ref)
        key = result.json()["id"]
        self.assertNotIn("driveId", result.json())
        self.assertEqual(self.photos()[0]["driveId"], ref)
        self.post("/role", role="reviewer")
        self.assertNotIn("driveId", self.photos()[0])
        self.assertNotIn("driveId", self.approve(key).json())
        self.assertNotIn(ref, self.c.get(PREFIX+"/state").text)
        self.post("/role", role="member")
        self.assertEqual(self.photos()[0]["driveId"], ref)
        self.post(f"/photos/{key}/withdraw", version=2)
        self.assertIsNone(self.photos()[0]["driveId"])


if __name__ == "__main__":
    unittest.main()
