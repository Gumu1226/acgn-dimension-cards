"""ACGN官网专用静态发布接收器。只在本机监听，由 Nginx 转交 HTTPS 请求。"""
import gzip
import hashlib
import json
import os
import re
import shutil
import struct
import tarfile
import tempfile
import time
import traceback
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path

ROOT = Path('/srv/acgn/official')
ISSUER = 'https://token.actions.githubusercontent.com'
REPO = 'Gumu1226/acgn-dimension-cards'
FLOW = REPO + '/.github/workflows/publish-pilot.yml@refs/heads/main'
API = '/_acgn/publish/'
LIMIT = 2 * 1024 ** 3
RELEASE = r'release-[a-f0-9]{12}'
FONT = r'fonts-[a-f0-9]{16}'
FILE = re.compile(rf'(?:index\.html|{FONT}/[\w-]+\.(?:woff|txt)|{RELEASE}/(?:src|assets)/(?:[\w-]+/)*[\w.-]+\.(?:js|css|bin|png|webp|mp4))', re.ASCII)
RUN = re.compile(r'[0-9]{1,20}-[0-9]{1,6}')


def require(ok, message):
    if not ok:
        raise ValueError(message)


def identity(claims):
    require(claims.get('repository_id') == '1485006647' and claims.get('repository_owner_id') == '207898668'
            and claims.get('repository') == REPO and claims.get('ref') == 'refs/heads/main'
            and claims.get('workflow_ref') == FLOW and claims.get('event_name') in ('push', 'workflow_dispatch')
            and claims.get('runner_environment') == 'github-hosted'
            and re.fullmatch('[a-f0-9]{40}', claims.get('sha', '')), 'workflow')
    run = str(claims.get('run_id')) + '-' + str(claims.get('run_attempt'))
    require(RUN.fullmatch(run), 'run')
    return run


def authorize(headers, op):
    import jwt
    token = headers.get('Authorization', '')
    digest = headers.get('X-Content-SHA256', '')
    require(re.fullmatch('Bearer [A-Za-z0-9_.-]{100,12000}', token) and re.fullmatch('[a-f0-9]{64}', digest), 'headers')
    token = token[7:]
    audience = 'https://acgncards.com' + API + op + '/' + digest
    key = keys.get_signing_key_from_jwt(token)
    claims = jwt.decode(token, key.key, algorithms=['RS256'], issuer=ISSUER, audience=audience,
                        options={'require': ['exp', 'iat', 'nbf', 'aud', 'iss', 'sub'], 'strict_aud': True})
    return identity(claims), digest, claims['sha']


def write_state(obj):
    tmp = ROOT / 'state.new'
    tmp.write_text(json.dumps(obj))
    os.replace(tmp, ROOT / 'state.json')


def point(name):
    tmp = ROOT / 'live.new'
    tmp.unlink(missing_ok=True)
    tmp.symlink_to(name)
    os.replace(tmp, ROOT / 'live')


def state():
    f = ROOT / 'state.json'
    return json.loads(f.read_text()) if f.exists() else {}


def expire():
    s = state()
    if s.get('until') and time.time() >= s['until']:
        point(s['previous'])
        write_state({'failed': s['run']})
        print('expired, restored', s['previous'], flush=True)


def unpack(archive, stage):
    size = 0
    with tarfile.open(fileobj=archive, mode='r:') as tar:
        for i, entry in enumerate(tar):
            size += entry.size
            require(i < 12000 and entry.isreg() and 0 < entry.size <= 128*1024**2 and size <= LIMIT
                    and not entry.sparse and FILE.fullmatch(entry.name) and '..' not in entry.name, 'asset')
            dst = stage / entry.name
            dst.parent.mkdir(parents=True, exist_ok=True)
            with tar.extractfile(entry) as src, dst.open('xb') as stream:
                shutil.copyfileobj(src, stream)
            if dst.suffix in ('.js', '.css', '.html', '.txt'):
                with dst.open('rb') as src, gzip.open(str(dst)+'.gz', 'wb', compresslevel=6) as out:
                    shutil.copyfileobj(src, out)


def describe(folder):
    html = (folder / 'index.html').read_text()
    page = re.search(rf'<base href="\./({RELEASE})/">', html)[1]
    fonts = re.search(rf'data-fonts="({FONT})"', html)[1]
    script = (folder / page / 'src/data/print-offsets.js').read_text()
    require(script.startswith('export default ') and script.strip().endswith(';'), 'index')
    offsets = json.loads(script.strip()[15:-1])
    first = next(iter(offsets))
    media = first.split('/')[1] if first.startswith('../') else page
    require(re.fullmatch(RELEASE, media), 'media')
    return page, fonts, media, offsets


def inventory(folder):
    page, fonts, media, offsets = describe(folder)
    bundles = {}
    for ref, ends in offsets.items():
        match = re.fullmatch(rf'(?:\./|\.\./{media}/)(assets/print-bundles/[0-9]+-(?:front|back|thumb)\.bin)', ref)
        require(match and 1 <= len(ends) <= 32, 'offsets')
        path = media + '/' + match[1]
        data = (folder / path).read_bytes()
        require(len(data) == ends[-1] and data.startswith(struct.pack('<'+'I'*(len(ends)+1), len(ends), *ends)), 'bundle')
        bundles[path] = {'size': len(data), 'hash': hashlib.sha256(data).hexdigest()}
    require(len(bundles) == len(offsets), 'duplicate')
    info = {'page': page, 'media': media, 'files': bundles,
            'index': hashlib.sha256((folder/'index.html').read_bytes()).hexdigest()}
    (folder/'acgn-prints.txt').write_text(json.dumps(info, separators=(',', ':')))
    return info


def prepare(archive, run, expected):
    old = (ROOT / 'live').resolve(strict=True)
    require(hashlib.sha256((old/'index.html').read_bytes()).hexdigest() == expected, 'changed')
    previous, old_fonts, old_media, _ = describe(old)
    stage = Path(tempfile.mkdtemp(dir=ROOT, prefix='incoming-'))
    try:
        unpack(archive, stage)
        page, fonts, media, _ = describe(stage)
        require((stage/page/'src/main.js').is_file() and (stage/fonts).is_dir()
                and '<title>ACGN官网</title>' in (stage/'index.html').read_text(), 'entry')
        require(media in (page, old_media), 'missing media')
        # 只带上仍在使用的旧页面、字体和实际卡包。相同版本路径不得换内容。
        for name in {previous, old_fonts, old_media}:
            for src in (old/name).rglob('*'):
                if not src.is_file() or src.suffix == '.gz' and (stage/src.relative_to(old)).exists():
                    continue
                dst = stage/src.relative_to(old)
                if dst.exists():
                    require(dst.read_bytes() == src.read_bytes(), 'immutable')
                else:
                    dst.parent.mkdir(parents=True, exist_ok=True)
                    os.link(src, dst)
        info = inventory(stage)
        if media != page:
            previous_info = json.loads((old/'acgn-prints.txt').read_text())
            require(info['files'] == previous_info['files'], 'reused bundle mismatch')
        stage.chmod(0o755)
        stage.rename(ROOT/run)
        return info['page']
    finally:
        if stage.exists():
            shutil.rmtree(stage)


def apply(op, run, sha, digest, stream, length, expected):
    expire()
    s = state()
    if op == 'stage':
        require('until' not in s and not (ROOT/run).exists() and 0 < length <= LIMIT, 'stage')
        with tempfile.TemporaryFile(dir=ROOT) as archive:
            h = hashlib.sha256()
            while length:
                part = stream.read(min(1024*1024, length))
                require(part, 'short upload')
                h.update(part)
                archive.write(part)
                length -= len(part)
            require(h.hexdigest() == digest, 'digest')
            archive.seek(0)
            page = prepare(archive, run, expected)
        write_state({'run': run, 'digest': digest, 'sha': sha, 'page': page, 'previous': os.readlink(ROOT/'live')})
        return page
    require(length == 0 and (s.get('run'), s.get('sha'), s.get('digest')) == (run, sha, digest), 'transaction')
    if op == 'activate':
        require('until' not in s and os.readlink(ROOT/'live') == s['previous'], 'active')
        write_state({**s, 'until': time.time()+900})
        point(run)
    elif op == 'revert':
        if 'until' in s:
            point(s['previous'])
        write_state({'failed': run})
    elif op == 'confirm':
        require('until' in s and os.readlink(ROOT/'live') == run, 'inactive')
        write_state({'confirmed': run, 'previous': s['previous'], 'sha': sha})
        for item in ROOT.iterdir():
            if RUN.fullmatch(item.name) and item.name not in (run, s['previous']):
                shutil.rmtree(item, ignore_errors=True)
    else:
        raise ValueError('action')
    return s['page']


class Server(HTTPServer):
    def service_actions(self):
        expire()


class Handler(BaseHTTPRequestHandler):
    def do_POST(self):
        self.connection.settimeout(90)
        op = self.path.removeprefix(API)
        try:
            require(self.path == API+op and op in ('stage', 'activate', 'confirm', 'revert'), 'path')
            run, digest, sha = authorize(self.headers, op)
        except Exception as exc:
            print('authentication rejected', type(exc).__name__, flush=True)
            return self.send_error(403)
        try:
            page = apply(op, run, sha, digest, self.rfile, int(self.headers.get('Content-Length', '0')),
                         self.headers.get('X-Previous-Index', ''))
        except Exception:
            traceback.print_exc()
            return self.send_error(409)
        self.send_response(200)
        self.send_header('Cache-Control', 'no-store')
        self.end_headers()
        self.wfile.write(page.encode())


if __name__ == '__main__':
    import jwt
    keys = jwt.PyJWKClient(ISSUER+'/.well-known/jwks', timeout=15)
    Server(('127.0.0.1', 18743), Handler).serve_forever(poll_interval=5)
