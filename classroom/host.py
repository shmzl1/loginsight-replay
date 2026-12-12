"""Windows classroom launcher. All child processes and projections belong to this run."""
import ctypes
import html
import http.client
import json
import os
from pathlib import Path
import queue
import secrets
import shutil
import subprocess
import sys
import tempfile
import threading
import time
import tkinter as tk
from tkinter import ttk, messagebox
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlsplit
from urllib.request import build_opener, ProxyHandler, Request
from xml.etree import ElementTree

from project_sessions import load_source

HERE = Path(__file__).resolve().parent
PROJECT = HERE.parent
RELEASE = PROJECT.parent / "release"
HOME = Path(os.environ["LOCALAPPDATA"]) / "LogInsightClass15"
ACTIVE = HOME / "active.json"
QUESTION = "只查看当前页面，告诉我搜索框的占位文字，不修改文件。"
LOCAL = build_opener(ProxyHandler({}))
HIDE = subprocess.CREATE_NO_WINDOW
RESUME_TIMEOUT = 180
REHEARSAL = os.getenv("LOGINSIGHT_CLASS_REHEARSAL") == "1"


def read_json(path):
    return json.loads(path.read_text(encoding="utf-8-sig"))


def application_root():
    version = ElementTree.parse(PROJECT / "pom.xml").findtext("{*}version")
    app_jar = Path("app/target") / f"loginsight-app-{version}.jar"
    plugin_jar = Path("plugins/jsonl/target") / f"loginsight-jsonl-{version}.jar"
    for root in (PROJECT, RELEASE / "CodexTrace"):
        if (root / app_jar).is_file() and (root / plugin_jar).is_file() and (root / "app/target/lib").is_dir():
            return root, root / app_jar, root / plugin_jar
    raise RuntimeError("请完整解压交付包，或在仓库根目录执行 mvn -B -ntp clean verify。")


def stop_previous():
    if ACTIVE.is_file():
        old = read_json(ACTIVE)
        port = int(old["port"])
        req = Request(f"http://127.0.0.1:{port}/stop", data=b"", headers={"X-Class-Key": old["key"]})
        try:
            LOCAL.open(req, timeout=2).close()
        except OSError:
            return
        for _ in range(80):
            if not ACTIVE.is_file() or read_json(ACTIVE)["key"] != old["key"]:
                return
            time.sleep(.1)
        raise RuntimeError("上次课堂进程尚未退出，请稍后重启。")


def codex_exe():
    found = shutil.which("codex.exe") or shutil.which("codex")
    if found:
        return found
    hits = list((Path.home()/".vscode/extensions").glob("openai.chatgpt-*/bin/windows-x86_64/codex.exe"))
    return str(max(hits, key=lambda p:p.stat().st_mtime)) if hits else None


def stop_child(process):
    """Reap this run's child even if Windows cannot start or finish taskkill."""
    if process.poll() is not None:
        return True
    try:
        subprocess.run(["taskkill", "/PID", str(process.pid), "/T", "/F"],
                       capture_output=True, creationflags=HIDE, timeout=5)
    except (OSError, subprocess.TimeoutExpired):
        pass
    try:
        if process.poll() is None:
            process.kill()
        process.wait(timeout=5)
        return True
    except (OSError, subprocess.TimeoutExpired):
        return process.poll() is not None


class Lesson:
    def __init__(self):
        self.app, self.jar, self.plugin_jar = application_root()
        HOME.mkdir(exist_ok=True)
        self.work = Path(tempfile.mkdtemp(prefix="run-", dir=HOME))
        self.sessions = self.work/"sessions"
        self.downloads = self.work/"downloads"
        self.sessions.mkdir()
        self.downloads.mkdir()
        self.children = []
        self.actions = queue.Queue()
        self.key = secrets.token_urlsafe(24)
        self.finished = threading.Event()
        self.bindings = {}
        self.signatures = {}
        self.baseline = set()
        self.cli = None if "--offline" in sys.argv else codex_exe()
        self.live = False
        try:
            if "--offline" in sys.argv:
                raise ValueError("选用本地回放")
            binding = read_json(HOME/"binding.json")
            self.bindings = {"A":binding["A"], "B":binding["rehearsalB" if REHEARSAL else "B"]}
            for r in load_source(self.bindings["B"],"class-b"):
                tid=r["payload"].get("turn_id")
                if tid and tid != "class-b-turn-1":
                    self.baseline.add(tid)
            self.project()
            self.live = bool(self.cli)
        except (OSError, KeyError, ValueError):
            self.bindings.clear()
        self.resume_lock = threading.Lock()
        self.resume_result = ""
        self.busy = False

    def project(self):
        for alias, bound in self.bindings.items():
            stat = Path(bound["raw"]).stat()
            sig = (stat.st_size,stat.st_mtime_ns)
            if self.signatures.get(alias)==sig:
                continue
            lines=[json.dumps(r,ensure_ascii=False,separators=(",",":")) for r in load_source(bound,"class-"+alias.lower())
                   if alias!="B" or r["payload"].get("turn_id") not in self.baseline]
            target=self.sessions/("rollout-"+alias+".jsonl")
            tmp=target.with_suffix(".tmp")
            tmp.write_bytes(("\n".join(lines)+"\n").encode())
            os.replace(tmp,target)
            self.signatures[alias]=sig

    def watch(self):
        while not self.finished.wait(.8):
            try:
                self.project()
            except (OSError,ValueError):
                continue

    def start_java(self, plugin):
        java=shutil.which("java")
        if not java:
            raise RuntimeError("找不到 Java 17 或更新版本。")
        cmd=[java,"-Dfile.encoding=UTF-8","-Dloginsight.sessions="+str(self.sessions),
             "-Dloginsight.demo="+str(HERE/"samples"),"-cp",str(self.jar)+os.pathsep+str(self.jar.parent/"lib/*"),
             "org.loginsight.app.ReplayServer","0"]
        if plugin:
            cmd.append(str(self.plugin_jar))
        p=subprocess.Popen(cmd,cwd=self.app,stdout=subprocess.PIPE,stderr=subprocess.DEVNULL,creationflags=HIDE)
        self.children.append(p)
        ready=queue.Queue()
        threading.Thread(target=lambda:ready.put(p.stdout.readline()),daemon=True).start()
        addr=ready.get(timeout=20).decode().strip()
        if not addr.startswith("http://127.0.0.1:"):
            raise RuntimeError("Java 服务启动失败，请检查运行环境和发行物。")
        LOCAL.open(addr+"/replay",timeout=3).close()
        return urlsplit(addr).port

    def send(self, text):
        with self.resume_lock:
            if self.busy or not self.live or text != QUESTION:
                return False
            self.busy = True
            self.resume_result = ""
        def worker():
            result = "续轮启动或执行失败，请点击本地回放。"
            p = None
            try:
                b=self.bindings["B"]
                cmd=[self.cli,"exec","-s","read-only","resume","--skip-git-repo-check",b["id"],"-"]
                p=subprocess.Popen(cmd,cwd=b["cwd"],stdin=subprocess.PIPE,stdout=subprocess.DEVNULL,
                                   stderr=subprocess.DEVNULL,creationflags=HIDE)
                self.children.append(p)
                p.communicate((QUESTION+"\n").encode("utf-8"),timeout=RESUME_TIMEOUT)
                result="本轮已返回，请查看看板。" if p.returncode==0 else "实时服务未成功，请点击本地回放。"
            except subprocess.TimeoutExpired:
                if stop_child(p):
                    result = "续轮超时，进程已结束。请点击本地回放。"
                else:
                    result = "续轮超时，未能结束进程。请点击本地回放。"
            except OSError:
                if p is not None:
                    stop_child(p)
            finally:
                with self.resume_lock:
                    self.resume_result = result
                    self.busy = False
        try:
            threading.Thread(target=worker,daemon=True).start()
        except RuntimeError:
            with self.resume_lock:
                self.resume_result = "续轮启动失败，请点击本地回放。"
                self.busy = False
            return False
        return True

    def gui(self):
        self.root=tk.Tk()
        self.root.withdraw()
        def window(title):
            w=tk.Toplevel(self.root)
            w.title(title);w.geometry("710x410+70+90");w.configure(bg="#edf4ef")
            w.protocol("WM_DELETE_WINDOW",w.withdraw)
            w.withdraw()
            return w
        self.padwin=window("课堂空白记事本")
        ttk.Label(self.padwin,text="课堂空白记事本",font=("Microsoft YaHei",18)).pack(anchor="w",padx=16,pady=8)
        def paste_draft():
            try:
                value=self.padwin.clipboard_get()
            except tk.TclError:
                return
            self.pad.delete("1.0","end")
            self.pad.insert("1.0",value.replace("\r\n","\n"))
            self.pad.focus_force()
        self.paste_draft = paste_draft
        ttk.Button(self.padwin,text="重新从剪贴板粘贴",command=paste_draft).pack(anchor="w",padx=16)
        self.pad=tk.Text(self.padwin,font=("Microsoft YaHei",12),wrap="word")
        self.pad.pack(expand=True,fill="both",padx=15,pady=10)
        def saved(_):
            if self.pad.edit_modified():
                (self.work/"底稿.txt").write_bytes(self.pad.get("1.0","end-1c").encode())
                self.pad.edit_modified(False)
        self.pad.bind("<<Modified>>",saved)
        self.root.after(100,self.tick)

    def tick(self):
        while not self.actions.empty():
            cmd,arg=self.actions.get()
            if cmd=="stop":
                self.root.quit();return
            win,edit=self.padwin,self.pad
            win.deiconify();win.lift();win.attributes("-topmost",True);win.focus_force();edit.focus_force()
            win.after(350,lambda w=win:w.attributes("-topmost",False))
            self.paste_draft()
        self.root.after(100,self.tick)

    def run(self):
        self.gui()
        self.basic=self.start_java(False)
        self.plugin=self.start_java(True)
        threading.Thread(target=self.watch,daemon=True).start()
        server=ThreadingHTTPServer(("127.0.0.1",0),Handler)
        server.room=self
        threading.Thread(target=server.serve_forever,daemon=True).start()
        port=server.server_port
        self.addr=f"http://127.0.0.1:{port}"
        profile=self.work/"edge"
        prefs=profile/"Default/Preferences";prefs.parent.mkdir(parents=True)
        prefs.write_text(json.dumps({"download":{"default_directory":str(self.downloads),"prompt_for_download":False},
                                    "credentials_enable_service":False,"browser":{"show_home_button":False}}))
        edge=next((p for base in [os.getenv("ProgramFiles(x86)",""),os.getenv("ProgramFiles","")]
                   if (p:=Path(base)/"Microsoft/Edge/Application/msedge.exe").exists()),None)
        if not edge:
            raise RuntimeError("找不到 Microsoft Edge。")
        cmd=[str(edge),"--user-data-dir="+str(profile),"--no-first-run","--no-default-browser-check",
             "--disable-sync","--disable-background-networking","--disable-features=msEdgeFirstRunExperience",
             "--app="+self.addr,"--window-size=1366,768"]
        if REHEARSAL:
            cmd.append("--remote-debugging-port=0")
        self.children.append(subprocess.Popen(cmd,cwd=self.work))
        ACTIVE.write_text(json.dumps({"port":port,"key":self.key,"work":str(self.work),"live":self.live}),encoding="utf8")
        try:self.root.mainloop()
        finally:server.shutdown();server.server_close()

    def close(self):
        self.finished.set()
        for p in reversed(self.children):
            stop_child(p)
        if ACTIVE.is_file() and read_json(ACTIVE)["key"]==self.key:ACTIVE.unlink()


class Handler(BaseHTTPRequestHandler):
    def log_message(self,*args):
        pass

    def reply(self,code,data=b"",mime="text/plain; charset=utf-8"):
        if isinstance(data,str):data=data.encode()
        self.send_response(code);self.send_header("Content-Type",mime);self.send_header("Content-Length",str(len(data)))
        self.send_header("Cache-Control","no-store");self.send_header("X-Content-Type-Options","nosniff")
        self.send_header("Content-Security-Policy","default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'self'; object-src 'none'; base-uri 'none'")
        self.end_headers()
        try:self.wfile.write(data)
        except (BrokenPipeError,ConnectionResetError):pass

    def local(self):
        return self.headers.get("Host")==f"127.0.0.1:{self.server.server_port}"

    def relay(self,port,path,body=None):
        conn=http.client.HTTPConnection("127.0.0.1",port,timeout=25)
        try:
            conn.request("GET" if body is None else "POST",path,body,{"Content-Type":"application/json"})
            r=conn.getresponse();self.reply(r.status,r.read(),r.getheader("Content-Type"))
        finally:conn.close()

    def do_POST(self):
        room=self.server.room
        if not self.local():return self.reply(403)
        if self.path=="/stop" and secrets.compare_digest(self.headers.get("X-Class-Key",""),room.key):
            room.actions.put(("stop",None));return self.reply(200)
        if self.headers.get("Origin")!=room.addr:return self.reply(403)
        if self.path=="/submit" and self.headers.get("X-Classroom")=="local":
            try:
                n = int(self.headers.get("Content-Length", "0"))
                if not 0 < n <= 1024:
                    return self.reply(400)
                payload = json.loads(self.rfile.read(n))
            except ValueError:
                return self.reply(400)
            if not isinstance(payload, dict) or not isinstance(payload.get("prompt"), str):
                return self.reply(400)
            text = payload["prompt"]
            if room.send(text):return self.reply(200,"已发送到真实会话 B。请返回看板观察；如无响应可点本地回放。")
            return self.reply(409,"请核对固定指令，或等待上一轮结束。")
        if self.path=="/window/pad" and self.headers.get("X-Classroom")=="local":
            room.actions.put((self.path.split("/")[-1],None));return self.reply(200)
        if self.path not in ("/api/board","/api/shared-session","/api/import","/api/buckets","/api/requests","/api/timeline"):return self.reply(404)
        if self.headers.get("Content-Type")!="application/json":return self.reply(415)
        try:n=int(self.headers.get("Content-Length","0"))
        except ValueError:return self.reply(400)
        if not 0<n<=8*1024*1024:return self.reply(413)
        basic=urlsplit(self.headers.get("Referer","")).path=="/basic"
        return self.relay(room.basic if basic else room.plugin,self.path,self.rfile.read(n))

    def do_GET(self):
        if not self.local():return self.reply(403)
        path=urlsplit(self.path).path
        room=self.server.room
        if path=="/health":
            with room.resume_lock:
                status = {"live": room.live, "busy": room.busy, "result": room.resume_result}
            return self.reply(200,json.dumps(status),"application/json")
        if path=="/exported":
            files=sorted(room.downloads.glob("*.md"),key=lambda p:p.stat().st_mtime,reverse=True)
            text=files[0].read_text(encoding="utf8") if files else "尚未导出。请先点击导出 Markdown。"
            return self.reply(200,'<meta charset=utf-8><title>已导出的 Markdown</title><h2>已导出的 Markdown</h2><pre style="white-space:pre-wrap;font:17px monospace">'+html.escape(text)+'</pre>',"text/html; charset=utf-8")
        routes={"/board":"/board","/basic":"/replay","/plugin":"/replay","/replay":"/replay"}
        if path in routes or path in ["/board-font.ttf","/board.css","/board.js","/app.js","/app.css"]:
            return self.relay(room.basic if path=="/basic" else room.plugin,routes.get(path,path))
        mapping={"/continue":HERE/"continue.html","/continue.js":HERE/"continue.js","/":HERE/"room.html","/lesson.js":HERE/"lesson.js","/guide.html":HERE/"guide.html",
                 "/release/RELEASE.md":RELEASE/"RELEASE.md","/bad.txt":HERE/"bad.txt",
                 "/samples/README.md":HERE/"samples/README.md"}
        for name in ["campus.txt","quota.jsonl","shared/excel-id.jsonl"]:
            mapping["/samples/"+name]=PROJECT/"samples"/name
        mapping["/samples/bad.txt"]=HERE/"bad.txt"
        for file in (HERE/"evidence").iterdir():
            if file.is_file():mapping["/evidence/"+file.name]=file
        for name in ["README.md","LICENSE","docs/DESIGN.docx"]:
            mapping["/"+name]=PROJECT/name
        f=mapping.get(path)
        if f is None or not f.is_file():return self.reply(404)
        mime={".html":"text/html; charset=utf-8",".js":"text/javascript; charset=utf-8",".css":"text/css; charset=utf-8",
              ".png":"image/png",".docx":"application/vnd.openxmlformats-officedocument.wordprocessingml.document"}
        self.reply(200,f.read_bytes(),mime.get(f.suffix,"text/plain; charset=utf-8"))


def main():
    stop_previous()
    if "--stop" in sys.argv:return
    room=Lesson()
    try:room.run()
    finally:room.close()


if __name__=="__main__":
    try:main()
    except Exception as ex:
        messagebox.showerror("课堂启动",str(ex))
