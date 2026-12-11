"""Run the skill capture against a local synthetic app in the same network namespace."""
import argparse,pathlib,socket,subprocess,time,os
p=argparse.ArgumentParser();p.add_argument('--out',required=True);p.add_argument('--config',default='docs/visual/paused-panel/capture.json');a=p.parse_args()
log=open('/tmp/paused-quality-server-current.log','w')
server=subprocess.Popen(['node','tests/visual/paused-quality/server.mjs'],stdout=log,stderr=log)
try:
 for _ in range(100):
  try:
   with socket.create_connection(('127.0.0.1',8082),timeout=.2):break
  except OSError:time.sleep(.1)
 else:raise RuntimeError('Fixture server did not start')
 result=subprocess.run(['python','/home/agent/.codex/skills/remote-skills/skill-6b1a802f87f08191b9a3713a361ab57f/scripts/capture.py','--config',a.config,'--out',a.out,'--chromium','/tmp/chromium'])
 raise SystemExit(result.returncode)
finally:
 server.terminate();server.wait(timeout=10);log.close()
