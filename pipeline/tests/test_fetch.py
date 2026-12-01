"""fetch.py: one User-Agent, no redirects, capped reads (against a local HTTP server)."""

import http.server
import io
import pathlib
import sys
import threading
import unittest

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1]))

from fetch import MIB, USER_AGENT, open_url, read_capped


class Handler(http.server.BaseHTTPRequestHandler):
    def do_GET(self):
        if self.path == '/moved':
            self.send_response(302)
            self.send_header('Location', '/data')
            self.end_headers()
            return
        body = self.headers.get('User-Agent', '').encode()
        self.send_response(200)
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, *args):
        pass


class FetchTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.server = http.server.HTTPServer(('127.0.0.1', 0), Handler)
        cls.base = f'http://127.0.0.1:{cls.server.server_address[1]}'
        threading.Thread(target=cls.server.serve_forever, daemon=True).start()

    @classmethod
    def tearDownClass(cls):
        cls.server.shutdown()
        cls.server.server_close()

    def test_sends_the_pipeline_user_agent(self):
        with open_url(self.base + '/data', redirect_message='moved', timeout=5) as r:
            self.assertEqual(r.read().decode(), USER_AGENT)

    def test_a_redirect_is_never_followed(self):
        with self.assertRaisesRegex(ValueError, 'redirected; review'):
            open_url(self.base + '/moved', redirect_message='redirected; review', timeout=5)

    def test_reads_are_capped(self):
        self.assertEqual(read_capped(io.BytesIO(b'abc'), 3, 'Feed'), b'abc')
        out = io.BytesIO()
        self.assertEqual(read_capped(io.BytesIO(b'abc'), 3, 'Feed', out), 3)
        self.assertEqual(out.getvalue(), b'abc')
        with self.assertRaisesRegex(ValueError, 'EPA workbook exceeds 1 MiB download limit'):
            read_capped(io.BytesIO(b'x' * (MIB + 1)), MIB, 'EPA workbook')


if __name__ == '__main__':
    unittest.main()
