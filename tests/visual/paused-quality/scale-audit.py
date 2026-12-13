import json, pathlib, subprocess, socket, time, sys, os
from playwright.sync_api import sync_playwright
# Usage: python scale-audit.py <reference checkout> <output directory>
root=pathlib.Path.cwd();out=pathlib.Path(sys.argv[2]).resolve();out.mkdir(parents=True,exist_ok=True)
viewports=[(320,844),(390,844),(768,900),(1366,900),(1920,1080),(3840,2160)]
report={}; errors=[]
with sync_playwright() as pw:
 browser=pw.chromium.launch(executable_path=os.environ.get('QH_CHROMIUM','/tmp/chromium'),args=['--no-sandbox'])
 for tag,repo in [('before',pathlib.Path(sys.argv[1]).resolve()),('after',root)]:
  log=open('/tmp/terminal-'+tag+'.log','w');server=subprocess.Popen(['node','tests/visual/paused-quality/server.mjs'],cwd=repo,stdout=log,stderr=log)
  try:
   for i in range(150):
    try:
     with socket.create_connection(('127.0.0.1',8082),timeout=.2):break
    except OSError:time.sleep(.1)
   else:raise RuntimeError('fixture failed')
   report[tag]={}
   for w,h in viewports:
    ctx=browser.new_context(viewport={'width':w,'height':h},has_touch=w<1024,is_mobile=w<1024,locale='pt-BR',timezone_id='America/Sao_Paulo',reduced_motion='reduce')
    p=ctx.new_page();p.on('pageerror',lambda e:errors.append(str(e)))
    p.goto('http://127.0.0.1:8082/quality/tv');p.locator('html[data-quality-ready=true]').wait_for(timeout=60000);p.wait_for_timeout(200)
    metrics=p.evaluate('''()=>{const rect=e=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height}};const cards=[...document.querySelectorAll('.tv-terminal-bed-card')];const props=e=>{const c=getComputedStyle(e);return [c.fontFamily,c.fontSize,c.fontWeight,c.padding,c.gap]};return {overflow:document.documentElement.scrollWidth>innerWidth,first:rect(cards[0]),panel:rect(document.querySelector('.terminal-bed-cards')),kpis:[...document.querySelectorAll('.panel-kpi-card')].map(e=>e.innerText),cardSizes:cards.map(e=>({id:e.dataset.motionBed,r:rect(e),style:props(e),name:props(e.querySelector('div>span')),center:props(e.children[1].querySelector('span')||e.children[1]),text:e.innerText,accent:e.style.getPropertyValue('--qh-accent')})),visible:cards.filter(e=>{let r=e.getBoundingClientRect(),p=document.querySelector('.terminal-panel-content').getBoundingClientRect();return r.top>=p.top&&r.bottom<=Math.min(p.bottom,innerHeight)}).length}}''')
    assert not metrics['overflow'],(tag,w,'overflow');report[tag][str(w)]=metrics
    p.screenshot(path=str(out/f'{tag}-{w}.png'),full_page=True,animations='disabled')
    if tag=='after':
     assert len(metrics['kpis'])==5 and 'Média de vago sujo' in metrics['kpis'][-1];assert not p.get_by_text('Situação da operação',exact=True).count();assert not p.locator('.qh-recent').count();assert not p.locator('.tv-terminal-bed-card').filter(has_text='Registro ').count();assert not p.locator('.tv-terminal-bed-card').filter(has_text='Início ').count();assert not p.locator('.tv-terminal-bed-card .qh-bed-status').filter(has_text='Estourado').count()
     b=p.get_by_role('button',name='Finalizados ·',exact=False);reads=p.evaluate('window.__qualityReads');b.click();p.get_by_role('dialog',name='Finalizados recentes').wait_for();assert p.evaluate('document.documentElement.scrollWidth<=innerWidth');p.screenshot(path=str(out/f'finalizados-{w}.png'),full_page=True,animations='disabled');p.keyboard.press('Escape');assert not p.get_by_role('dialog',name='Finalizados recentes').count();assert b.evaluate('(e)=>document.activeElement===e');assert p.evaluate('window.__qualityReads')==reads
     card=p.locator('.tv-terminal-bed-card').first;card.click();p.get_by_text('Disponível no Listo',exact=True).wait_for();p.keyboard.press('Escape');
    ctx.close();print(tag,w,'first',round(metrics['first']['y']),'card',round(metrics['first']['w']),round(metrics['first']['h']),'visible',metrics['visible'],flush=True)
  finally:server.terminate();server.wait(timeout=15);log.close()
 browser.close()
for w,a in report['before'].items():
 b=report['after'][w];old={x['id']:x for x in a['cardSizes']};new={x['id']:x for x in b['cardSizes']};assert old.keys()==new.keys();assert all(abs(old[k]['r']['w']-new[k]['r']['w'])<.01 and old[k]['style']==new[k]['style'] and old[k]['name']==new[k]['name'] and new[k]['r']['h']<=old[k]['r']['h']+1 for k in old), f'scale regression {w}'
report['errors']=errors;assert not errors;(out/'scale-results.json').write_text(json.dumps(report,ensure_ascii=False,indent=2));print('errors',errors,flush=True)
