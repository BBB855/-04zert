# VPS-те жұмыс істейді: базадағы сұраныс бойынша CS2 контейнерін ашады/өшіреді
import os, time, socket, secrets, subprocess
from supabase import create_client  # pip install supabase

db = create_client(os.environ["SUPABASE_URL"], os.environ["SUPABASE_SERVICE_KEY"])
IP = os.environ["PUBLIC_IP"]
TOKENS = os.environ["GSLT_TOKENS"].split(",")  # бір серверге бір токен

def docker(*a):
    return subprocess.run(["docker", *a], capture_output=True, text=True)

def containers():  # {server_id: slot}
    out = docker("ps", "-a", "--filter", "label=sid", "--format", '{{.Label "sid"}} {{.Label "slot"}}').stdout
    return {l.split()[0]: int(l.split()[1]) for l in out.splitlines()}

def is_open(port):
    try:
        socket.create_connection((IP, port), timeout=2).close()
        return True
    except OSError:
        return False

def tick():
    rows = db.table("servers").select("*").order("created_at").execute().data
    ids = {r["id"] for r in rows}
    run = containers()
    for sid, slot in list(run.items()):
        if sid not in ids:
            docker("rm", "-f", f"cs2-{slot}")
            del run[sid]
    for r in rows:
        sid, upd = r["id"], None
        if r["status"] == "pending":
            free = [i for i in range(len(TOKENS)) if i not in run.values()]
            if not free:
                continue
            i = free[0]
            port = 27015 + i * 10
            gtype, gmode = 0, 1 if r["size"] == 5 else 2  # 5v5 competitive, 1v1/2v2 wingman
            env = {"SRCDS_TOKEN": TOKENS[i], "CS2_PORT": port, "CS2_STARTMAP": r["map"],
                   "CS2_GAMETYPE": gtype, "CS2_GAMEMODE": gmode, "CS2_RCONPW": secrets.token_hex(16),
                   "TV_ENABLE": 0, "CS2_MAXPLAYERS": r["size"] * 2}
            args = [x for k, v in env.items() for x in ("-e", f"{k}={v}")]
            res = docker("run", "-d", "--name", f"cs2-{i}", "--network", "host",
                         "--label", f"sid={sid}", "--label", f"slot={i}",
                         "-v", f"cs2-data-{i}:/home/steam/cs2-dedicated", *args, "joedwards32/cs2")
            if res.returncode == 0:
                run[sid] = i
                upd = {"status": "starting", "address": f"{IP}:{port}"}
            else:
                print(res.stderr)
                upd = {"status": "error"}
        elif r["status"] == "starting" and sid in run and is_open(27015 + run[sid] * 10):
            upd = {"status": "running"}
        if upd:
            db.table("servers").update(upd).eq("id", sid).execute()

while True:
    try:
        tick()
    except Exception as e:
        print(e)
    time.sleep(5)
