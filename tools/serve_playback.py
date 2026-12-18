#!/usr/bin/env python3
"""Lokale ontwikkelings-server voor www/house/playback.html (standalone, buiten Home Assistant).

Serveert op één poort (default 8767):
- de repo-root statisch (dus /www/house/playback.html en alles daaronder),
- de contract-JSONL-bestanden uit een --data dir (default /home/jeroen/MPC/git/moprecont-viz/bench/out):
  een pad dat niet in de repo-root bestaat, wordt in de data-dir gezocht. Zo werkt
  playback.html?file=bestest_hydronic.jsonl met de file-paden relatief aan de server-root,
- sinds increment 2b ook een control-API voor de live replay, de goals en een dynamische
  run-index (zie hieronder).

Alleen python3 stdlib (http.server); geen externe dependencies.

Usage:
    python3 tools/serve_playback.py                       # poort 8767, default data-dir
    python3 tools/serve_playback.py --data /pad/naar/out --port 8767
    python3 tools/serve_playback.py --root /pad/naar/repo # andere statische root
    python3 tools/serve_playback.py --moprecont /pad/naar/moprecont-viz --runs /tmp

Daarna: http://127.0.0.1:8767/ geeft een index; de pagina zelf op
http://127.0.0.1:8767/www/house/playback.html (zonder ?file= toont de API-bronnen:
live.jsonl + alle contract-bestanden uit de data-dir).

API (vastgepind in increment 2b; de pagina bouwt hierop):
  GET  /api/status  -> {"running": bool, "workers": int, "cycle": int, "mode": "live"|"idle"}
                       cycle = aantal voltooide cycli in live.jsonl (max k + 1), 0 als er geen is.
  POST /api/control body {"action": "start"|"stop", "workers": N, "days": D}
                       start: stop een eventuele draaiende replay en start
                       `python3 -m bench.replay --days D --step-s 3600 --workers N
                        --live <data>/live.jsonl --out <data>/replay_year.json`
                       in de --moprecont repo (cwd=--moprecont, PYTHONPATH=<moprecont>/src:
                       <moprecont>). Retour {"ok": true, "running": bool, ...}; bij een fout
                       400 met {"ok": false, "error": ...}.
  GET  /api/goals   -> huidig goals-object (schema = DEFAULT_GOALS hieronder, exact het
                       DEFAULT_GOALS uit moprecont bench/replay.py). Ontbreekt goals.json,
                       dan gelden de defaults; setpoints uit het bestand mergen over de defaults
                       (zelfde semantiek als bench/replay.load_goals()).
  POST /api/goals   body = goals-object -> schrijf atomisch naar <moprecont>/bench/goals.json,
                       retour {"ok": true}. De draaiende replay leest dit bestand elke cyclus
                       opnieuw in (load_goals) en pikt de wijziging dus zelf op.
  GET  /api/runs    -> lijst (JSON-array) van de .jsonl-bestanden in de data-dir:
                       [{"file": ..., "kind": "contract"|"live", "case": ..., "source": ...,
                         "steps": int, "mtime": float}, ...]
                       live.jsonl krijgt kind "live"; de rest is contract v1. Live eerst,
                       daarna nieuwste bovenaan.

Replay -> contract conversie (het synthetische jaar afspeelbaar maken):
  Zodra live.jsonl een "done"-regel heeft (replay klaar — via /api/control of handmatig
  gestart), converteert de server die naar <data>/replay_year.jsonl. Daarbij heeft de module
  van de parallelle agent (increment 2a) de voorkeur:
      <moprecont>/bench/replay_to_contract.py, aangeroepen als subprocess:
      `python3 -m bench.replay_to_contract <live.jsonl> <out.jsonl> [--case <naam>] [--t0 <epoch>]`
      (cwd=<moprecont>, PYTHONPATH=<moprecont>/src:<moprecont>;/interface geverifieerd tegen de
      geleverde module — die kent geen --report: het --out-rapport is alleen een samenvatting,
      de live-feed is de series-bron).
  Ontbreekt die module of faalt de aanroep, dan valt de server terug op
  tools/replay_live_to_contract.py in deze repo (zelfde positionele CLI + --case, stdlib-only,
  dezelfde veld-mapping). 

BOPTEST-watcher:
  Een --runs dir (default /tmp) wordt elke ~5 s gescand op nieuwe/gewijzigde run_boptest.py
  output-JSONs: bestandsnaam c0_*.json/c2_*.json, of een *.json waarvan de inhoud
  "logs"/"baseline"/"mpc" bevat. Bij een nieuwe of gewijzigde run wordt de adapter aangeroepen
  als subprocess in de --moprecont repo:
      `python3 -m bench.boptest_to_contract <input.json> <data>/<naam>.jsonl`
  en verschijnt het resultaat binnen enkele seconden in /api/runs (en dus in de pagina, zonder
  herladen). Mislukte conversies worden max elke 30 s opnieuw geprobeerd (dan is het bestand
  misschien nog half geschreven).
"""
import argparse
import fnmatch
import functools
import html
import http.server
import json
import os
import posixpath
import signal
import subprocess
import sys
import threading
import time
import urllib.parse

REPO_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DEFAULT_DATA = "/home/jeroen/MPC/git/moprecont-viz/bench/out"
DEFAULT_MOPRECONT = "/home/jeroen/MPC/git/moprecont-viz"
DEFAULT_RUNS = "/tmp"
DEFAULT_PORT = 8767

LIVE_NAME = "live.jsonl"
REPLAY_OUT = "replay_year.json"
REPLAY_CONTRACT = "replay_year.jsonl"
GOALS_REL = os.path.join("bench", "goals.json")
BOPTEST_PATTERNS = ("c0_*.json", "c2_*.json")
TAIL_BYTES = 1 << 18          # 256 KiB staart-lezen voor status/done-detectie

# Exact DEFAULT_GOALS uit moprecont bench/replay.py (regel ~115-123). De replay zelf blijft de
# eigenaar van dit schema: dit is een spiegel voor GET /api/goals wanneer goals.json (deels)
# ontbreekt.
DEFAULT_GOALS = {
    "setpoints": {"Living room": 21.0, "kitchen": 21.0, "bedroom": 21.0, "study": 20.8},
    "presence": "home", "away_k": 2.0, "away_hours": 8,
    "preheat": False, "precool": False,
    "ev_target": 90, "ev_min": 35, "ev_ready": "07:30:00",
    "battery_mode": "bill", "battery_safety": 10,
    "hp_supply": 35,
}


def log(msg):
    print(f"[serve] {msg}", flush=True)


def load_goals(moprecont):
    """Spiegelt bench/replay.load_goals(): bestand overschrijft defaults, setpoints mergen."""
    try:
        with open(os.path.join(moprecont, GOALS_REL)) as f:
            g = json.load(f)
        if not isinstance(g, dict):
            g = {}
    except Exception:
        g = {}
    out = {k: v for k, v in DEFAULT_GOALS.items() if k != "setpoints"}
    out.update({k: v for k, v in g.items() if k != "setpoints"})
    out["setpoints"] = {**DEFAULT_GOALS["setpoints"], **(g.get("setpoints") or {})}
    return out


def save_goals(moprecont, obj):
    """Schrijf het goals-object atomisch naar <moprecont>/bench/goals.json."""
    if not isinstance(obj, dict):
        raise ValueError("goals-body moet een JSON-object zijn")
    if "setpoints" in obj and not isinstance(obj["setpoints"], dict):
        raise ValueError("goals.setpoints moet een object zijn")
    path = os.path.join(moprecont, GOALS_REL)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    tmp = path + ".tmp"
    with open(tmp, "w") as f:
        json.dump(obj, f, indent=1)
    os.replace(tmp, path)


def _pythonpath(moprecont):
    parts = [os.path.join(moprecont, "src"), moprecont]
    if os.environ.get("PYTHONPATH"):
        parts.append(os.environ["PYTHONPATH"])
    return os.pathsep.join(parts)


def _tail(path, max_bytes=TAIL_BYTES):
    """Laatste max_bytes van een bestand als tekst (leeg bij ontbrekend bestand)."""
    try:
        with open(path, "rb") as f:
            f.seek(0, os.SEEK_END)
            size = f.tell()
            f.seek(max(0, size - max_bytes))
            return f.read().decode("utf-8", "replace")
    except OSError:
        return ""


def live_cycle(data_dir):
    """Aantal voltooide cycli in live.jsonl = max k + 1 over rec-regels (done-regels tellen niet)."""
    cycle = 0
    for ln in _tail(os.path.join(data_dir, LIVE_NAME)).splitlines():
        ln = ln.strip()
        if not ln or '"k"' not in ln:
            continue
        try:
            r = json.loads(ln)
        except Exception:
            continue
        if r.get("done"):
            continue
        k = r.get("k")
        if isinstance(k, (int, float)):
            cycle = max(cycle, int(k) + 1)
    return cycle


def live_done(data_dir):
    """True als live.jsonl een afsluitende done-regel heeft (replay is klaar)."""
    return '"done": true' in _tail(os.path.join(data_dir, LIVE_NAME), 1 << 16)


class ServerState:
    """Gedeelde staat: draaiende replay, watcher-cache en conversie-administratie."""

    def __init__(self, data_dir, moprecont, runs_dir, watch_interval=5.0):
        self.data_dir = os.path.abspath(data_dir)
        self.moprecont = os.path.abspath(moprecont)
        self.runs_dir = os.path.abspath(runs_dir)
        self.watch_interval = watch_interval
        self.lock = threading.RLock()
        self.convert_lock = threading.Lock()
        self.stop_event = threading.Event()
        self.proc = None
        self.workers = 0
        self.days = None
        self.log_path = os.path.join(self.data_dir, "replay_control.log")
        self.boptest_seen = {}            # pad -> (sig, ok, laatste_poging)
        self.replay_converted_sig = None  # sig van live.jsonl waarvan de conversie klaarstaat
        self._meta_cache = {}             # pad -> (sig, meta, steps)

    def env(self):
        return dict(os.environ, PYTHONPATH=_pythonpath(self.moprecont))


# ---------- replay besturing ----------

def _stop_locked(st):
    p = st.proc
    if p and p.poll() is None:
        try:
            os.killpg(p.pid, signal.SIGTERM)
            p.wait(timeout=10)
        except Exception:
            try:
                os.killpg(p.pid, signal.SIGKILL)
            except ProcessLookupError:
                pass
        log(f"replay gestopt (pid {p.pid})")
    st.proc = None


def control_start(st, workers, days):
    with st.lock:
        _stop_locked(st)
        os.makedirs(st.data_dir, exist_ok=True)
        for n in (LIVE_NAME, LIVE_NAME + ".plan", REPLAY_OUT, REPLAY_CONTRACT):  # verse run
            try:
                os.remove(os.path.join(st.data_dir, n))
            except FileNotFoundError:
                pass
        # ook achtergebleven fragmenten van een vorige (gecrashte) parallelle run opruimen
        try:
            for n in os.listdir(st.data_dir):
                if any(fnmatch.fnmatch(n, pat) for pat in
                       (".live.part*", ".report.part*", ".worker*.log")):
                    try:
                        os.remove(os.path.join(st.data_dir, n))
                    except OSError:
                        pass
        except OSError:
            pass
        live = os.path.join(st.data_dir, LIVE_NAME)
        out = os.path.join(st.data_dir, REPLAY_OUT)
        cmd = [sys.executable, "-m", "bench.replay", "--days", str(days), "--step-s", "3600",
               "--workers", str(workers), "--live", live, "--out", out]
        logf = open(st.log_path, "a")
        proc = subprocess.Popen(cmd, cwd=st.moprecont, env=st.env(), stdout=logf,
                                stderr=subprocess.STDOUT, start_new_session=True)
        st.proc, st.workers, st.days = proc, workers, days
        st.replay_converted_sig = None
        threading.Thread(target=_monitor, args=(st, proc), daemon=True).start()
        log(f"replay gestart: workers={workers} days={days} pid={proc.pid} "
            f"(log: {st.log_path})")
        return {"ok": True, "running": True, "workers": workers, "days": days, "pid": proc.pid}


def control_stop(st):
    with st.lock:
        _stop_locked(st)
        return {"ok": True, "running": False}


def _monitor(st, proc):
    """Wacht op het einde van de replay en converteer dan het synthetische jaar naar contract."""
    rc = proc.wait()
    with st.lock:
        if st.proc is not proc:
            return                      # vervangen door een nieuwe run of handmatig gestopt
    if not live_done(st.data_dir):
        log(f"WAARSCHUWING: replay (pid {proc.pid}) eindigde met rc={rc} zonder done-regel in "
            f"live.jsonl — geen conversie. Crash in de replay? Zie {st.log_path}")
        return
    try:
        if convert_finished_replay(st):
            log(f"replay klaar: {REPLAY_CONTRACT} staat in de data-dir")
    except Exception as e:
        log(f"replay-conversie mislukt: {e}")


def status_dict(st):
    with st.lock:
        running = st.proc is not None and st.proc.poll() is None
        workers = st.workers
    cycle = live_cycle(st.data_dir)
    return {"running": running, "workers": workers, "cycle": cycle,
            "mode": "live" if running else "idle"}


# ---------- conversie replay -> contract ----------

def run_replay_converter(st, live, out, case):
    """Roep de replay->contract converter aan; voorkeur voor de moprecont-module (increment 2a),
    anders de fallback in deze repo. Interface geverifieerd tegen de geleverde module:
      python3 -m bench.replay_to_contract <live.jsonl> <out.jsonl> [--case <naam>] [--t0 <epoch>]
    """
    attempts = []
    if os.path.exists(os.path.join(st.moprecont, "bench", "replay_to_contract.py")):
        attempts.append(("moprecont bench/replay_to_contract",
                         [sys.executable, "-m", "bench.replay_to_contract", live, out,
                          "--case", case], st.moprecont))
    attempts.append(("tools/replay_live_to_contract.py (fallback)",
                     [sys.executable, os.path.join(REPO_ROOT, "tools", "replay_live_to_contract.py"),
                      live, out, "--case", case], REPO_ROOT))
    for name, cmd, cwd in attempts:
        try:
            r = subprocess.run(cmd, cwd=cwd, env=st.env(), capture_output=True, text=True,
                               timeout=600)
            if r.returncode == 0 and os.path.exists(out):
                log(f"conversie via {name}: {os.path.basename(out)}")
                return True
            log(f"converter {name} faalde (rc={r.returncode}): "
                f"{(r.stderr or r.stdout or '')[-400:]}")
        except Exception as e:
            log(f"converter {name} fout: {e}")
    return False


def convert_finished_replay(st):
    """Converteer live.jsonl -> replay_year.jsonl als de replay klaar is; True bij nieuwe conversie."""
    with st.convert_lock:
        live = os.path.join(st.data_dir, LIVE_NAME)
        if not os.path.isfile(live) or not live_done(st.data_dir):
            return False
        sig = (os.stat(live).st_mtime_ns, os.stat(live).st_size)
        out = os.path.join(st.data_dir, REPLAY_CONTRACT)
        if st.replay_converted_sig == sig and os.path.exists(out):
            return False
        ok = run_replay_converter(st, live, out, case="replay_year")
        if ok:
            st.replay_converted_sig = sig
        return ok


# ---------- BOPTEST-watcher ----------

def _looks_like_boptest_run(path):
    name = os.path.basename(path)
    if any(fnmatch.fnmatch(name, pat) for pat in BOPTEST_PATTERNS):
        return True
    if not name.endswith(".json"):
        return False
    try:
        if os.path.getsize(path) > 512 * 1024 * 1024:
            return False
        with open(path, "rb") as f:
            head = f.read(1 << 20)
    except OSError:
        return False
    return b'"logs"' in head and b'"baseline"' in head and b'"mpc"' in head


def run_boptest_converter(st, input_path, out_path):
    """Roep de BOPTEST-adapter aan als subprocess in de --moprecont repo."""
    cmd = [sys.executable, "-m", "bench.boptest_to_contract", input_path, out_path]
    try:
        r = subprocess.run(cmd, cwd=st.moprecont, env=st.env(), capture_output=True, text=True,
                           timeout=300)
        if r.returncode == 0 and os.path.exists(out_path):
            log(f"boptest-run geconverteerd: {os.path.basename(input_path)} -> "
                f"{os.path.basename(out_path)}")
            return True
        log(f"boptest-conversie faalde voor {os.path.basename(input_path)} (rc={r.returncode}): "
            f"{(r.stderr or r.stdout or '')[-400:]}")
    except Exception as e:
        log(f"boptest-conversie fout voor {os.path.basename(input_path)}: {e}")
    return False


def scan_runs_once(st):
    """Eén watcher-ronde: afgeronde replay converteren + nieuwe/gewijzigde BOPTEST-runs oppakken.

    Geeft de lijst van nieuw geschreven contract-bestanden (basenames)."""
    written = []
    try:
        if convert_finished_replay(st):
            written.append(REPLAY_CONTRACT)
    except Exception as e:
        log(f"watcher: replay-conversie: {e}")
    runs_root = os.path.realpath(st.runs_dir)
    if runs_root == os.path.realpath(st.data_dir):
        return written                      # nooit de eigen output-dir watchen
    try:
        names = sorted(os.listdir(st.runs_dir))
    except OSError:
        return written
    for n in names:
        if n.startswith(".") or not n.endswith(".json"):
            continue
        path = os.path.join(st.runs_dir, n)
        if not os.path.isfile(path):
            continue
        try:
            stt = os.stat(path)
        except OSError:
            continue
        sig = (stt.st_mtime_ns, stt.st_size)
        prev = st.boptest_seen.get(path)
        if prev and prev[0] == sig:
            if prev[1]:
                continue                                   # al succesvol geconverteerd
            if time.time() - prev[2] < 30:
                continue                                   # retry-backoff na een mislukte poging
        if not _looks_like_boptest_run(path):
            st.boptest_seen[path] = (sig, True, time.time())   # geen run-JSON; bij wijziging opnieuw
            continue
        out = os.path.join(st.data_dir, os.path.splitext(n)[0] + ".jsonl")
        ok = run_boptest_converter(st, path, out)
        st.boptest_seen[path] = (sig, ok, time.time())
        if ok:
            written.append(os.path.basename(out))
    return written


def start_watcher(st):
    """Start de watcher-thread (poll-interval st.watch_interval, default 5 s)."""
    def loop():
        while not st.stop_event.is_set():
            try:
                scan_runs_once(st)
            except Exception as e:
                log(f"watcher: {e}")
            st.stop_event.wait(st.watch_interval)
    t = threading.Thread(target=loop, daemon=True, name="runs-watcher")
    t.start()
    return t


# ---------- /api/runs ----------

def _file_meta(st, path, kind):
    """(meta, steps) voor een .jsonl in de data-dir, gecachet op (mtime_ns, size)."""
    try:
        stt = os.stat(path)
    except OSError:
        return {}, 0
    sig = (stt.st_mtime_ns, stt.st_size)
    hit = st._meta_cache.get(path)
    if hit and hit[0] == sig:
        return hit[1], hit[2]
    meta, steps = {}, 0
    try:
        with open(path, "rb") as f:
            raw = f.read()
        lines = raw.split(b"\n")
        if kind == "live":
            # rec-regels hebben "k"; de done-regel telt niet mee als stap
            steps = sum(1 for ln in lines if b'"k"' in ln and b'"done"' not in ln)
            meta = {"case": "Live synthetisch jaar", "source": "replay"}
        else:
            first = next((ln for ln in lines if ln.strip()), b"")
            try:
                head = json.loads(first)
                if isinstance(head.get("meta"), dict):
                    meta = head["meta"]
            except Exception:
                pass
            steps = max(0, sum(1 for ln in lines if ln.strip()) - 1)
    except OSError:
        pass
    st._meta_cache[path] = (sig, meta, steps)
    return meta, steps


def runs_list(st):
    """Lijst van contract-bestanden in de data-dir, inclusief live.jsonl als die er is."""
    out = []
    try:
        names = sorted(os.listdir(st.data_dir))
    except OSError:
        names = []
    for n in names:
        if n.startswith(".") or not n.endswith(".jsonl"):
            continue                                   # verborgen worker-fragmenten e.d. overslaan
        path = os.path.join(st.data_dir, n)
        if not os.path.isfile(path):
            continue
        kind = "live" if n == LIVE_NAME else "contract"
        meta, steps = _file_meta(st, path, kind)
        try:
            mtime = os.stat(path).st_mtime
        except OSError:
            continue
        out.append({"file": n, "kind": kind,
                    "case": meta.get("case") or n,
                    "source": meta.get("source") or ("replay" if kind == "live" else "?"),
                    "steps": steps, "mtime": mtime})
    out.sort(key=lambda r: (0 if r["kind"] == "live" else 1, -r["mtime"], r["file"]))
    return out


# ---------- HTTP handler ----------

class PlaybackHandler(http.server.SimpleHTTPRequestHandler):
    """Statische repo-root + data-dir fallback + de increment-2b control-API."""

    data_dir = DEFAULT_DATA
    moprecont = DEFAULT_MOPRECONT
    runs_dir = DEFAULT_RUNS
    watch_interval = 5.0
    extensions_map = {
        **http.server.SimpleHTTPRequestHandler.extensions_map,
        ".jsonl": "application/x-ndjson",
        ".json": "application/json",
    }

    @classmethod
    def get_state(cls):
        st = cls.__dict__.get("_state")
        if st is None:
            st = ServerState(cls.data_dir, cls.moprecont, cls.runs_dir,
                             getattr(cls, "watch_interval", 5.0))
            cls._state = st
        return st

    # -- statisch (ongewijzigd gedrag uit increment 1) --

    def translate_path(self, path):
        p = super().translate_path(path)          # repo-root (directory=), traversal-veilig
        if os.path.exists(p):
            return p
        # fallback: dezelfde relatieve pad in de data-dir (alleen bestanden, binnen de data-dir)
        raw = urllib.parse.unquote(path.split("?", 1)[0].split("#", 1)[0])
        rel = posixpath.normpath(raw).lstrip("/")
        root = os.path.realpath(self.data_dir)
        cand = os.path.realpath(os.path.join(root, rel))
        if rel and rel != "." and cand.startswith(root + os.sep) and os.path.isfile(cand):
            return cand
        return p                                   # bestaat nergens -> de gewone 404

    def log_message(self, fmt, *args):
        # API-polls niet loggen (de pagina pollt elke paar seconden); self.path is hier altijd gezet
        if str(getattr(self, "path", "")).split("?", 1)[0].startswith("/api/"):
            return
        super().log_message(fmt, *args)

    def end_headers(self):
        if self.path.split("?", 1)[0].startswith("/api/"):
            self.send_header("Cache-Control", "no-store")
        super().end_headers()

    # -- API --

    def _json(self, obj, code=200):
        b = json.dumps(obj).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(b)))
        self.end_headers()
        self.wfile.write(b)

    def _body(self):
        ln = int(self.headers.get("Content-Length") or 0)
        raw = self.rfile.read(ln) if ln else b""
        try:
            return json.loads(raw or b"{}"), None
        except Exception as e:
            return None, f"ongeldige JSON-body: {e}"

    def do_GET(self):
        p = urllib.parse.urlparse(self.path).path
        st = self.get_state()
        if p == "/api/status":
            return self._json(status_dict(st))
        if p == "/api/goals":
            return self._json(load_goals(st.moprecont))
        if p == "/api/runs":
            return self._json(runs_list(st))
        if p in ("/", "/index.html"):
            return self._index()
        return super().do_GET()

    def do_POST(self):
        p = urllib.parse.urlparse(self.path).path
        st = self.get_state()
        if p == "/api/goals":
            body, err = self._body()
            if err:
                return self._json({"ok": False, "error": err}, 400)
            try:
                save_goals(st.moprecont, body)
            except ValueError as e:
                return self._json({"ok": False, "error": str(e)}, 400)
            log("goals geschreven naar bench/goals.json")
            return self._json({"ok": True})
        if p == "/api/control":
            body, err = self._body()
            if err:
                return self._json({"ok": False, "error": err}, 400)
            if not isinstance(body, dict):
                return self._json({"ok": False, "error": "body moet een JSON-object zijn"}, 400)
            action = body.get("action")
            if action == "stop":
                return self._json(control_stop(st))
            if action != "start":
                return self._json({"ok": False, "error": "action moet 'start' of 'stop' zijn"}, 400)
            try:
                workers = int(body["workers"]) if body.get("workers") is not None else (st.workers or 4)
                days = float(body["days"]) if body.get("days") is not None else (st.days or 7)
            except (TypeError, ValueError):
                return self._json({"ok": False, "error": "workers/days moeten numeriek zijn"}, 400)
            if not 1 <= workers <= 64:
                return self._json({"ok": False, "error": "workers moet tussen 1 en 64 liggen"}, 400)
            if not 0.02 <= days <= 366:
                return self._json({"ok": False, "error": "days moet tussen 0.02 en 366 liggen"}, 400)
            if not os.path.isdir(os.path.join(st.moprecont, "bench")):
                return self._json({"ok": False,
                                   "error": f"geen bench/ in --moprecont {st.moprecont}"}, 400)
            return self._json(control_start(st, workers, days))
        return self._json({"ok": False, "error": "unknown endpoint"}, 404)

    # -- index --

    def _index(self):
        """Kleine index: links naar playback.html per JSONL-bestand in de data-dir + API-info."""
        st = self.get_state()
        try:
            runs = runs_list(st)
        except Exception:
            runs = []
        names = [r["file"] for r in runs if r["kind"] != "live"]
        links = "\n".join(
            f'<li><a href="/www/house/playback.html?file={urllib.parse.quote(r["file"])}">'
            f'{html.escape(r["file"])}</a>'
            f' <span style="color:#8FA5B4">({html.escape(str(r["case"]))}, {r["steps"]} stappen)</span></li>'
            for r in runs if r["kind"] != "live") or \
            "<li>geen contract-bestanden in de data-dir</li>"
        all_links = "".join(f"&file={urllib.parse.quote(n)}" for n in names)
        body = f"""<!doctype html><html lang="nl"><head><meta charset="utf-8">
<title>playback dev-server</title>
<style>body{{background:#1C2630;color:#EAF0F4;font:13px/1.6 Verdana,sans-serif;max-width:760px;margin:40px auto;padding:0 16px}}
a{{color:#FF8A3D}} code{{color:#8FA5B4}} li{{margin:4px 0}}</style></head><body>
<h1>Playback dev-server</h1>
<p>Repo-root: <code>{html.escape(self.directory)}</code><br>
Data-dir: <code>{html.escape(st.data_dir)}</code><br>
Moprecont: <code>{html.escape(st.moprecont)}</code> · runs-watcher: <code>{html.escape(st.runs_dir)}</code></p>
<p><a href="/www/house/playback.html">Playback-pagina zonder parameters</a> — toont de live-bron en alle
runs uit <code>/api/runs</code> (nieuwe BOPTEST-runs verschijnen automatisch terwijl je speelt).</p>
<p>Open de afspeelpagina met één bestand, of alle bestanden tegelijk (sync-toggle vergelijkt de cases):</p>
<ul>{links}</ul>
<p><a href="/www/house/playback.html?file={urllib.parse.quote(names[0]) if names else ''}{all_links}">Alle cases samen afspelen</a></p>
<p>API: <code>GET /api/status</code> · <code>POST /api/control</code> ({{"action":"start"|"stop","workers":N,"days":D}}) ·
<code>GET/POST /api/goals</code> · <code>GET /api/runs</code>.
Zelf samenstellen: <code>/www/house/playback.html?file=&lt;pad&gt;&amp;file=&lt;pad&gt;</code>
(paden relatief aan de server-root; de data-dir dient als fallback).</p>
</body></html>"""
        data = body.encode("utf-8")
        self.send_response(200)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)


def main():
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--port", type=int, default=DEFAULT_PORT)
    ap.add_argument("--bind", default="127.0.0.1")
    ap.add_argument("--data", default=DEFAULT_DATA, help="dir met contract-JSONL-bestanden")
    ap.add_argument("--root", default=REPO_ROOT, help="statische root (default: repo-root)")
    ap.add_argument("--moprecont", default=DEFAULT_MOPRECONT,
                    help="moprecont-viz repo (bench.replay, bench.goals.json, adapters)")
    ap.add_argument("--runs", default=DEFAULT_RUNS,
                    help="dir die de watcher scant op nieuwe run_boptest.py output-JSONs")
    ap.add_argument("--watch-interval", type=float, default=5.0,
                    help="poll-interval van de runs-watcher in seconden (default 5)")
    args = ap.parse_args()

    handler = type("BoundPlaybackHandler", (PlaybackHandler,),
                   {"data_dir": os.path.abspath(args.data),
                    "moprecont": os.path.abspath(args.moprecont),
                    "runs_dir": os.path.abspath(args.runs),
                    "watch_interval": args.watch_interval})
    st = handler.get_state()
    os.makedirs(st.data_dir, exist_ok=True)
    start_watcher(st)
    srv = http.server.ThreadingHTTPServer((args.bind, args.port),
                                          functools.partial(handler, directory=args.root))
    print(f"playback dev-server op http://{args.bind}:{args.port}/")
    print(f"  statisch:  {args.root}")
    print(f"  data:      {st.data_dir} (fallback voor paden die niet in de root bestaan)")
    print(f"  moprecont: {st.moprecont} (replay-besturing + goals + adapters)")
    print(f"  runs:      {st.runs_dir} (watcher elke {args.watch_interval}s)")
    print(f"  pagina:    http://{args.bind}:{args.port}/www/house/playback.html")
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        st.stop_event.set()
        control_stop(st)
        srv.server_close()


if __name__ == "__main__":
    main()
