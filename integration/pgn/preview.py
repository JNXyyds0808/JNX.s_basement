"""Isolated HTTP integration runner. The public build has no access to this API."""
import os
from datetime import timedelta
from time import monotonic
from pathlib import Path
from tempfile import TemporaryDirectory
from subprocess import run
from fastapi import FastAPI
from fastapi.staticfiles import StaticFiles
from sandbox import mount, START
import uvicorn

if __name__ == "__main__":
    os.environ.setdefault("TMPDIR", "/dev/shm")
    with TemporaryDirectory() as work:
        target=Path(work)/'preview'
        run(['node',str(Path(__file__).with_name('build-preview.cjs')),str(target),'--api'],check=True)
        app=FastAPI(docs_url=None,redoc_url=None,openapi_url=None)
        opened = monotonic()
        mount(app, clock=lambda: START + timedelta(hours=12, seconds=monotonic()-opened))
        app.mount('/',StaticFiles(directory=target,html=True,follow_symlink=True))
        uvicorn.run(app,host="127.0.0.1",port=5190,access_log=False)
