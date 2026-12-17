"""Serve the app on the home network: python serve.py  (then open http://<this-PC-IP>:8080 on the phone)."""
import http.server, os, socketserver

os.chdir(os.path.dirname(os.path.abspath(__file__)))

class Handler(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map,
                      '.js': 'text/javascript', '.json': 'application/manifest+json',
                      '.html': 'text/html; charset=utf-8', '.png': 'image/png', '': 'application/octet-stream'}
    def end_headers(self):
        self.send_header('Cache-Control', 'no-cache')
        super().end_headers()

socketserver.ThreadingTCPServer.allow_reuse_address = True
with socketserver.ThreadingTCPServer(('0.0.0.0', 8080), Handler) as httpd:
    print('Serving on port 8080')
    httpd.serve_forever()
