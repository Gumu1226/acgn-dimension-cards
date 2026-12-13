import hashlib
import io
import json
import os
import struct
import tarfile
import tempfile
import unittest
from pathlib import Path
import receiver as r

OLD = 'release-' + '1'*12
PAGE = 'release-' + '2'*12
FONTS = 'fonts-' + '3'*16
PACK = 'assets/print-bundles/0-front.bin'
SHA = 'a'*40


def files(page, fresh):
    offsets = {('./' if fresh else '../'+OLD+'/') + PACK: [12]}
    site = {'index.html': f'<html data-fonts="{FONTS}"><base href="./{page}/"><title>ACGN官网</title>'.encode(),
            page+'/src/main.js': b'main', FONTS+'/archive-bold.woff': b'font',
            page+'/src/data/print-offsets.js': ('export default '+json.dumps(offsets)+';').encode()}
    if fresh:
        site[page+'/'+PACK] = struct.pack('<III', 1, 12, 0)
    return site


def archive(items):
    data = io.BytesIO()
    with tarfile.open(fileobj=data, mode='w') as out:
        for key, content in items.items():
            item = tarfile.TarInfo(key)
            item.size = len(content)
            out.addfile(item, io.BytesIO(content))
    return data.getvalue()


class Publication(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.addCleanup(setattr, r, 'ROOT', r.ROOT)
        r.ROOT = Path(temp.name)
        self.live = r.ROOT/'live'
        self.live.symlink_to('seed')
        for name, data in files(OLD, True).items():
            p = r.ROOT/'seed'/name
            p.parent.mkdir(exist_ok=True, parents=True)
            p.write_bytes(data)
        self.base = r.inventory(self.live)['index']
        self.payload = archive(files(PAGE, False))

    def send(self, op, run='1-1', digest=None):
        data = self.payload if op == 'stage' else b''
        return r.apply(op, run, SHA, digest or hashlib.sha256(self.payload).hexdigest(),
                       io.BytesIO(data), len(data), self.base)

    def test_workflow(self):
        claims = dict(repository_id='1485006647', repository_owner_id='207898668',
                      repository=r.REPO, ref='refs/heads/main', workflow_ref=r.FLOW,
                      event_name='push', runner_environment='github-hosted', sha=SHA, run_id='12', run_attempt='1')
        self.assertEqual(r.identity(claims), '12-1')
        for k in claims:
            with self.assertRaises(ValueError):
                r.identity({**claims, k: 'other'})

    def test_reuse_and_revert(self):
        self.send('stage')
        self.assertEqual(os.readlink(self.live), 'seed')
        with self.assertRaises(ValueError):
            self.send('activate', '2-1')
        self.send('activate')
        self.assertTrue((self.live/OLD/PACK).samefile(r.ROOT/'seed'/OLD/PACK))
        self.assertTrue((self.live/OLD/'src/main.js').is_file())
        self.send('revert')
        self.assertEqual(os.readlink(self.live), 'seed')
        with self.assertRaises(ValueError):
            self.send('activate')

    def test_fresh(self):
        self.payload = archive(files(PAGE, True))
        for action in ['stage', 'activate', 'confirm']:
            self.assertEqual(self.send(action), PAGE)
        self.assertTrue((self.live/OLD/PACK).is_file())
        self.assertTrue((self.live/PAGE/PACK).is_file())
        with self.assertRaises(ValueError):
            self.send('revert')

    def test_timeout(self):
        self.send('stage')
        self.send('activate')
        r.write_state({**r.state(), 'until': 1})
        r.expire()
        self.assertEqual(os.readlink(self.live), 'seed')

    def test_invalid(self):
        with self.assertRaises(ValueError):
            self.send('stage', digest='bad')
        for key in ['../file', '/index.html', 'credentials', OLD+'/src/main.js', OLD+'/'+PACK]:
            self.payload = archive({**files(PAGE, False), key:b'x'})
            with self.assertRaises(ValueError):
                self.send('stage')
        self.assertEqual(os.readlink(self.live), 'seed')
        self.assertFalse((r.ROOT/'1-1').exists())


if __name__ == '__main__':
    unittest.main()
