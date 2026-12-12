"""Verify the actual published assets over HTTP, including subdirectory hosting."""
import contextlib
import functools
import http.server
import json
import pathlib
import shutil
import tempfile
import threading
import urllib.request
ROOT = pathlib.Path(__file__).resolve().parents[1]
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args): pass
with tempfile.TemporaryDirectory() as tmp:
    site=pathlib.Path(tmp)
    shutil.copytree(ROOT/'public', site/'margin')
    shutil.copytree(ROOT/'public', site, dirs_exist_ok=True)
    handler=functools.partial(Quiet,directory=tmp)
    with http.server.ThreadingHTTPServer(('127.0.0.1',0),handler) as server:
        thread=threading.Thread(target=server.serve_forever,daemon=True);thread.start()
        try:
            origin=f'http://127.0.0.1:{server.server_port}'
            def get(path):
                with urllib.request.urlopen(origin+path,timeout=3) as response:
                    assert response.status==200,path
                    return response.read(),response.headers.get_content_type()
            for prefix in ('/','/margin/'):
                html,mime=get(prefix);assert mime=='text/html' and b'./boot.js' in html
                for asset in ['index.html','boot.js','style.css','modules/daily.js','modules/savings-view.js','modules/records-view.js','modules/ui.js','modules/engine.js','modules/storage.js','modules/workspace.js','modules/workflow.js','modules/draft-guard.js','modules/financial-view.js','modules/assistant.js','modules/reports.js','modules/backup.js','sw.js','manifest.webmanifest','icon.svg']:
                    body,mime=get(prefix+asset);assert body,asset
                    if asset.endswith('.js'): assert mime in ('text/javascript','application/javascript'),(asset,mime)
                manifest=json.loads(get(prefix+'manifest.webmanifest')[0]);assert manifest['start_url']=='./index.html'
                assert b'MARGIN_AI_API_KEY' not in get(prefix+'modules/ui.js')[0] and b'GROQ_API_KEY' not in get(prefix+'modules/ui.js')[0]
                print('PASS: static application assets and MIME types at',prefix)
        finally:
            server.shutdown();thread.join()
