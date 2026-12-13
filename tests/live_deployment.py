"""Read-only deployment verification. No account, records or AI requests."""
from pathlib import Path
from urllib.request import Request, urlopen
from urllib.parse import urlsplit
import hashlib
import time

ROOT=Path(__file__).resolve().parents[1]/'public'
BASE='https://exploremargin.vercel.app'
ASSETS=('index.html','sw.js','style.css','manifest.webmanifest','icon.svg','boot.js',*(p.relative_to(ROOT).as_posix() for p in sorted((ROOT/'modules').glob('*.js'))))

def check():
    for asset in ASSETS:
        with urlopen(Request(BASE+'/'+asset,headers={'Cache-Control':'no-cache','User-Agent':'Margin release verification'}),timeout=15) as response:
            if urlsplit(response.geturl()).netloc!=urlsplit(BASE).netloc:
                raise RuntimeError(f'Unexpected redirect for {asset}')
            actual=response.read(2_000_000)
            expected=(ROOT/asset).read_bytes()
            if hashlib.sha256(actual).digest()!=hashlib.sha256(expected).digest():
                raise RuntimeError(f'{asset} differs from this source revision')
            if response.headers.get('X-Content-Type-Options','').lower()!='nosniff':
                raise RuntimeError(f'Missing nosniff on {asset}')
            if asset=='index.html' and response.headers.get('X-Frame-Options','').upper()!='DENY':
                raise RuntimeError('Missing frame protection')
            if asset=='sw.js' and 'no-cache' not in response.headers.get('Cache-Control','').lower():
                raise RuntimeError('Worker must revalidate')
            print('Verified',asset,hashlib.sha256(actual).hexdigest(),flush=True)
    print('Live deployment assets and headers match the source revision.')

for attempt in range(6):
    try:
        check()
        break
    except Exception as exc:
        print(f'Attempt {attempt+1}: {exc}',flush=True)
        if attempt==5: raise
        time.sleep(15)
