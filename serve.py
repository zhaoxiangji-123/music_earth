#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
带 HTTP Range（断点续传）支持的本地静态服务器。

为什么需要它：启动.cmd 原来用的是 `python -m http.server`，而 Python 自带的
SimpleHTTPRequestHandler **不支持 Range 请求** —— 它忽略 Range 头，永远回
200 + 整个文件，也不发 Accept-Ranges。实测（python 3.12.8）：

    GET /audio/the-end.mp3   Range: bytes=0-1023
      → 200, Content-Length: 9391655, Accept-Ranges: (缺失)

对浏览器里的 <audio> 来说，这意味着**没有可 seek 的区间**（el.seekable 为空）。
而 `loop = true` 的实现就是"放到结尾后 seek 回 0" —— 没有 seek 能力，
这个 seek 静默失败，于是音乐放完一遍就停住，不循环。
同理，城市音乐的交叉淡出（按 currentTime 做淡入淡出）也一辈子走不到。

这个脚本只做一件事：把 Range 补上。其余行为与原版一致（目录列表、
index.html、按扩展名猜 MIME 类型）。

用法：  python serve.py [端口] [绑定地址]
默认：  8777 127.0.0.1
"""

import os
import re
import sys
import http.server
import socketserver

RANGE_RE = re.compile(r"^bytes=(\d*)-(\d*)$")
CHUNK = 64 * 1024


class RangeHandler(http.server.SimpleHTTPRequestHandler):
    # 关掉把请求路径回显到日志里的噪音（音频会被反复请求）
    def log_message(self, fmt, *args):
        if os.environ.get("GLOBE_VERBOSE"):
            super().log_message(fmt, *args)

    # ── 只发一次 Accept-Ranges ──
    def send_accept_ranges(self):
        if not getattr(self, "_ar_sent", False):
            self.send_header("Accept-Ranges", "bytes")
            self._ar_sent = True

    def end_headers(self):
        # 无论哪条分支（200 / 206 / 404…）都声明支持 Range，
        # 浏览器看到它才愿意把资源当成"可 seek"的。
        self.send_accept_ranges()
        super().end_headers()

    def send_head(self):
        rng = self.headers.get("Range")
        if rng is None or self.command not in ("GET", "HEAD"):
            return super().send_head()

        path = self.translate_path(self.path)
        if os.path.isdir(path):
            return super().send_head()
        try:
            f = open(path, "rb")
        except OSError:
            self.send_error(404, "File not found")
            return None

        try:
            fs = os.fstat(f.fileno())
            size = fs[6]

            m = RANGE_RE.match(rng.strip())
            if m is None:
                # 不认识的 Range（多段、或格式怪异）→ 退化成整文件，但已声明支持
                self.send_response(200)
                self.send_header("Content-Type", self.guess_type(path))
                self.send_header("Content-Length", str(size))
                self.send_header("Last-Modified", self.date_time_string(fs.st_mtime))
                self.end_headers()
                return f

            first, last = m.group(1), m.group(2)
            if first == "":
                # bytes=-N  → 末尾 N 字节
                n = int(last or 0)
                if n <= 0:
                    self._send_416(size)
                    f.close()
                    return None
                start = max(0, size - n)
                end = size - 1
            else:
                start = int(first)
                end = int(last) if last else size - 1

            if start >= size or start > end:
                self._send_416(size)
                f.close()
                return None
            end = min(end, size - 1)

            self.send_response(206)
            self.send_header("Content-Type", self.guess_type(path))
            self.send_header(
                "Content-Range", "bytes %d-%d/%d" % (start, end, size)
            )
            self.send_header("Content-Length", str(end - start + 1))
            self.send_header("Last-Modified", self.date_time_string(fs.st_mtime))
            self.end_headers()
            f.seek(start)
            self._range_left = end - start + 1
            return f
        except Exception:
            f.close()
            raise

    def _send_416(self, size):
        self.send_response(416)
        self.send_header("Content-Range", "bytes */%d" % size)
        self.send_header("Content-Length", "0")
        self.end_headers()

    def copyfile(self, source, outputfile):
        left = getattr(self, "_range_left", None)
        if left is None:
            return super().copyfile(source, outputfile)
        self._range_left = None
        while left > 0:
            chunk = source.read(min(CHUNK, left))
            if not chunk:
                break
            outputfile.write(chunk)
            left -= len(chunk)


class ThreadingServer(socketserver.ThreadingTCPServer):
    daemon_threads = True
    allow_reuse_address = True


def main():
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8777
    bind = sys.argv[2] if len(sys.argv) > 2 else "127.0.0.1"
    root = os.path.dirname(os.path.abspath(__file__))
    os.chdir(root)
    handler = RangeHandler
    with ThreadingServer((bind, port), handler) as httpd:
        print("Range-capable static server")
        print("  root : %s" % root)
        print("  url  : http://%s:%d/" % (bind, port))
        print("  (Range/206 enabled -- audio can seek and loop)")
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            pass


if __name__ == "__main__":
    main()
