"""Run the actual built Next.js server, then test the HTTP and browser release gates."""
import os
import pathlib
import socket
import subprocess
import sys
import time
import urllib.error
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parents[1]
with socket.socket() as sock:
    sock.bind(('127.0.0.1', 0))
    port = sock.getsockname()[1]
origin = f'http://127.0.0.1:{port}'
env = dict(os.environ, MARGIN_AI_ENABLE_RESTRICTED_TESTING='false')
# Invoke Node directly to ensure terminating the process stops Next, not just npm.
cli = ROOT/'node_modules'/'next'/'dist'/'bin'/'next'
if not cli.is_file(): raise SystemExit('Next.js dependencies unavailable. Run npm install and npm run build first.')
server = subprocess.Popen(['node', str(cli), 'start', '-H', '127.0.0.1', '-p', str(port)], cwd=ROOT, env=env)
try:
    for _ in range(100):
        if server.poll() is not None: raise RuntimeError('Next.js production server exited')
        try:
            with urllib.request.urlopen(origin+'/', timeout=1) as response:
                assert response.geturl() == origin+'/index.html', response.geturl()
                assert b'./boot.js' in response.read()
                assert response.headers['X-Content-Type-Options']=='nosniff'
                assert response.headers['X-Frame-Options']=='DENY'
                break
        except (OSError, urllib.error.URLError): time.sleep(.2)
    else: raise RuntimeError('Next.js production server failed to become ready')
    with urllib.request.urlopen(origin+'/sw.js',timeout=5) as response:
        assert 'no-cache' in response.headers.get('Cache-Control','')
    request=urllib.request.Request(origin+'/api/assistant',data=b'{"text":"Cash sales 5k"}',headers={'Content-Type':'application/json'},method='POST')
    try:
        urllib.request.urlopen(request,timeout=5)
        raise AssertionError('Experimental AI must be disabled in the public release')
    except urllib.error.HTTPError as exc:
        assert exc.code==503, exc.code
        assert b'AI disabled' in exc.read()
    print('PASS: built Next.js redirect, security headers, worker revalidation, disabled AI endpoint',flush=True)
    subprocess.run([sys.executable,str(ROOT/'tests/browser_smoke.py')],cwd=ROOT,env=dict(env,MARGIN_TEST_URL=origin+'/index.html'),check=True)
finally:
    server.terminate()
    try:server.wait(timeout=10)
    except subprocess.TimeoutExpired:server.kill();server.wait()
