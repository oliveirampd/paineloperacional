"""Synthetic-only interaction checks; preserves real production route components."""
import json,pathlib,socket,subprocess,time,sys
from playwright.sync_api import sync_playwright
out=pathlib.Path(sys.argv[1]);out.mkdir(parents=True,exist_ok=True)
log=open('/tmp/paused-interactions-server.log','w');server=subprocess.Popen(['node','tests/visual/paused-quality/server.mjs'],stdout=log,stderr=log)
report={'fixture':'paused-operations-v1-20261105T184500Z','viewports':[],'checks':[],'errors':[]}
try:
 for _ in range(150):
  try:
   with socket.create_connection(('127.0.0.1',8082),timeout=.2):break
  except OSError:time.sleep(.1)
 else:raise RuntimeError('Fixture server did not start')
 with sync_playwright() as pw:
  browser=pw.chromium.launch(executable_path='/tmp/chromium',args=['--no-sandbox'])
  report['browser']=browser.version
  for width in [320,390,768,1366,1920,3840]:
   desktop=width>=1024
   ctx=browser.new_context(viewport={'width':width,'height':2160 if width==3840 else 1080 if width>=1920 else 900 if width>=768 else 844},has_touch=not desktop,is_mobile=not desktop,locale='pt-BR',timezone_id='America/Sao_Paulo',reduced_motion='reduce')
   p=ctx.new_page();p.on('pageerror',lambda e:report['errors'].append(str(e)))
   p.goto('http://127.0.0.1:8082/quality/tv');p.locator('.tv-terminal-bed-card').first.wait_for(timeout=45000)
   section=p.locator('[data-paused-section]');trigger=section.locator('[data-paused-trigger]')
   assert trigger.get_attribute('aria-expanded')=='false'
   assert section.bounding_box()['height'] <= trigger.bounding_box()['height']+2, 'collapsed strip must not reserve an empty table area'
   assert section.locator('[role=region]').get_attribute('inert') is not None
   closed=p.locator('.tv-terminal-bed-card').first.evaluate('(e)=>e.closest("section").getBoundingClientRect().height')
   protected=p.evaluate('''() => {
     const rect=e=>{const r=e.getBoundingClientRect();return [Math.round(r.x+scrollX),Math.round(r.y+scrollY),Math.round(r.width),Math.round(r.height)]};
     const cards=document.querySelector('.tv-terminal-bed-card').closest('section');
     const staff=[...document.querySelectorAll('section')].find(e=>e.querySelector('h2')?.textContent.includes('Colaboradores'));
     return {prefix:[0,0,innerWidth,Math.round(Math.min(cards.getBoundingClientRect().y+scrollY,staff.getBoundingClientRect().y+scrollY))],staff:rect(staff),cards:rect(cards)};
   }''')
   before_reads=p.evaluate('window.__qualityReads')
   if desktop:trigger.hover()
   else:trigger.tap()
   p.wait_for_timeout(250);assert trigger.get_attribute('aria-expanded')=='true'
   expanded=p.locator('.tv-terminal-bed-card').first.evaluate('(e)=>e.closest("section").getBoundingClientRect().height')
   assert closed-expanded>80,(width,closed,expanded)
   if not desktop:assert trigger.bounding_box()['height']>=44
   p.screenshot(path=str(out/f'expanded-{width}.png'),full_page=True)
   field=section.locator('input:visible').first;field.fill('98765')
   if desktop:p.mouse.move(1,1);p.wait_for_timeout(300);assert trigger.get_attribute('aria-expanded')=='true'
   assert field.input_value()=='98765'
   assert p.evaluate('window.__qualityReads')==before_reads,'toggle/hover must not fetch data'
   assert p.evaluate('window.__qualityWrites')==0,'editing must not save until intentional blur'
   p.evaluate('window.__qualityUpdate()');p.wait_for_timeout(150)
   assert field.input_value()=='98765';assert trigger.get_attribute('aria-expanded')=='true'
   field.press('Escape');p.wait_for_timeout(250)
   assert p.evaluate('window.__qualityWrites')==0,'Escape must cancel, not save the draft'
   if trigger.get_attribute('aria-expanded')=='false':
    if desktop:trigger.hover()
    else:trigger.tap()
   field=section.locator('input:visible').first;field.fill('12345');field.press('Tab');p.wait_for_timeout(150)
   assert p.evaluate('window.__qualityWrites')==1,'normal OS blur must save once'
   if trigger.get_attribute('aria-expanded')=='false':
    if desktop:trigger.hover()
    else:trigger.tap()
   section.get_by_label('Marcar leito como concluído com pendências').filter(visible=True).first.click();p.wait_for_timeout(100)
   assert p.evaluate('window.__qualityWrites')==2,'conclude must still call its existing action'
   scroll=section.locator('.scrollbar-hidden').first
   scroll.evaluate('(e)=>e.scrollTop=30');position=scroll.evaluate('(e)=>e.scrollTop')
   if desktop:p.mouse.move(1,1)
   else:trigger.tap()
   p.wait_for_timeout(300);assert trigger.get_attribute('aria-expanded')=='false'
   assert section.bounding_box()['height'] <= trigger.bounding_box()['height']+2, 'closing must remove the reserved table space'
   assert not section.locator('input').first.is_visible()
   if desktop:trigger.hover()
   else:trigger.tap()
   p.wait_for_timeout(100);assert scroll.evaluate('(e)=>e.scrollTop')>=position-1,'collapse must retain scroll'
   if desktop:p.mouse.move(1,1)
   else:trigger.tap()
   p.wait_for_timeout(300)
   if width==1920:
    p.keyboard.press('Tab');trigger.focus();p.wait_for_timeout(100);assert trigger.get_attribute('aria-expanded')=='true'
    p.screenshot(path=str(out/'keyboard-focus-1920.png'),full_page=True)
    trigger.press('Escape');assert trigger.get_attribute('aria-expanded')=='false'
    assert trigger.evaluate('(e)=>document.activeElement===e')
    trigger.press('Enter');assert trigger.get_attribute('aria-expanded')=='true'
    trigger.press('Enter');assert trigger.get_attribute('aria-expanded')=='false'
    report['checks'].append('keyboard focus/Enter/Escape and restored focus')
   dimensions=p.evaluate('({width:innerWidth,page:document.documentElement.scrollWidth})')
   assert dimensions['page']<=dimensions['width'],dimensions
   report['viewports'].append({'width':width,'collapsed_cards_height':round(closed),'expanded_cards_height':round(expanded),'gain_px':round(closed-expanded),'overflow':False,'os_save':True,'cancel':True,'complete':True,'refresh_preserved_draft':True,'scroll_retained':True,'protected':protected})
   ctx.close()
  for state in ['empty','loading','error']:
   ctx=browser.new_context(viewport={'width':390,'height':844},has_touch=True,is_mobile=True,reduced_motion='reduce');p=ctx.new_page()
   p.goto('http://127.0.0.1:8082/quality/tv?state='+state)
   trigger=p.locator('[data-paused-trigger]');trigger.wait_for(timeout=45000)
   if state=='empty':
    p.wait_for_timeout(300);assert 'Nenhuma pendência aberta' in trigger.inner_text();trigger.tap();assert p.get_by_text('Nenhum leito com pendência aberta.',exact=True).is_visible()
   elif state=='loading':p.get_by_text('Carregando dados do painel…',exact=True).wait_for(timeout=3000)
   else:p.get_by_text('Não foi possível atualizar os dados. Tentando novamente.',exact=True).wait_for(timeout=10000)
   p.screenshot(path=str(out/(state+'-390.png')),full_page=True);report['checks'].append(state+' 390px');ctx.close()
  # Motion-enabled path verifies the drawer animation and pointer delay too.
  ctx=browser.new_context(viewport={'width':1920,'height':1080},reduced_motion='no-preference');p=ctx.new_page();p.goto('http://127.0.0.1:8082/quality/tv');p.locator('.tv-terminal-bed-card').first.wait_for(timeout=45000)
  trigger=p.locator('[data-paused-trigger]');trigger.hover();p.wait_for_timeout(300);p.mouse.move(1,1);p.wait_for_timeout(60);trigger.hover();p.wait_for_timeout(250);assert trigger.get_attribute('aria-expanded')=='true'
  p.mouse.move(1,1);p.wait_for_timeout(450);assert trigger.get_attribute('aria-expanded')=='false'
  report['checks'].append('motion enabled: expansion, delayed collapse and rapid reentry');ctx.close();browser.close()
finally:
 (out/'report.json').write_text(json.dumps(report,indent=2,ensure_ascii=False));server.terminate();server.wait(timeout=10);log.close()
print(json.dumps(report,ensure_ascii=False))
