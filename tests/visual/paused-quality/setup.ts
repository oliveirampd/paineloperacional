import { UPDATES_VERSION } from '../../../src/lib/updates';
localStorage.setItem('updates:lastSeenVersion',UPDATES_VERSION);
import fixture from './fixture.json';
const scenario=new URLSearchParams(location.search).get('state')??'default';
const page=location.pathname.includes('diaria')?'/diaria':'/tv';
const NativeDate=Date;
if (scenario === 'terminal') {
  const rows = fixture.discharges;
  const ago = (minutes: number) => new NativeDate(fixture.NOW - minutes * 60000).toISOString();
  for (const [i, minutes] of [4, 59, 72, 716].entries()) {
    rows.push({ ...rows[0], id: 'wait' + i, external_id: 'listo:answer:wait' + i,
      bed_number: 'Leito ' + (1114 + i), source_available_at: i ? ago(minutes) : null,
      status_updated_at: ago(minutes) });
  }
  for (const [i, minutes] of [74, 75, 76].entries()) {
    rows.push({ ...rows[2], id: 'test' + i, external_id: 'listo:answer:test' + i,
      bed_number: 'Leito ' + (1418 + i), cleaning_started_at: ago(minutes),
      status_updated_at: ago(minutes) });
  }
  for (let i = 0; i < 54; i++) {
    rows.push({ ...rows[5], id: 'done' + i, external_id: 'snapshot:last-completed:done' + i,
      bed_number: 'Leito ' + (2100 + i), assigned_staff_id: i % 3 ? 's0' : null, completed_at: ago(i) });
  }
  rows.push({ ...rows[5], id: 'box69', external_id: 'listo:box:bed:69',
    unit: 'BLOCO E 3 ANDAR', bed_number: 'Box 69', completed_at: ago(2) });
  const paused = rows.find(row => row.status === 'paused');
  if (paused) Object.assign(paused, { service_order: '12345' });
}
class FixedDate extends NativeDate { constructor(...args:any[]){super(...(args.length?args:[fixture.NOW]) as [any]);} static now(){return fixture.NOW;} }
window.Date=FixedDate as DateConstructor;
class FixtureSocket extends EventTarget {
 static CONNECTING=0;static OPEN=1;static CLOSING=2;static CLOSED=3;
 CONNECTING=0;OPEN=1;CLOSING=2;CLOSED=3;readyState=0;binaryType='blob';bufferedAmount=0;url:string;protocol='';extensions='';
 onopen:any;onmessage:any;onclose:any;onerror:any;
 constructor(url:string){super();this.url=url;queueMicrotask(()=>{this.readyState=1;this.emit('open',new Event('open'));});}
 emit(type:string,event:Event){(this as any)['on'+type]?.(event);this.dispatchEvent(event);}
 send(raw:string){const m=JSON.parse(raw);queueMicrotask(()=>{const payload=Array.isArray(m)?m[4]:m.payload;const changes=(payload?.config?.postgres_changes??[]).map((change:any,id:number)=>({...change,id}));const response={status:'ok',response:{postgres_changes:changes}};this.emit('message',new MessageEvent('message',{data:JSON.stringify(Array.isArray(m)?[m[0],m[1],m[2],'phx_reply',response]:{event:'phx_reply',topic:m.topic,ref:m.ref,payload:response})}));});}
 close(){this.readyState=3;this.emit('close',new CloseEvent('close'));}
}
const NativeSocket=window.WebSocket;
window.WebSocket=class { constructor(url:string,protocols?:string|string[]){return url.includes('qh-fixture.supabase.co')?new FixtureSocket(url):new NativeSocket(url,protocols);} static OPEN=1;static CLOSED=3;static CONNECTING=0;static CLOSING=2;} as any;
(window as any).__qualityUpdate = () => {
  const row=fixture.discharges.find(row=>row.status==='paused');
  if(row)row.pause_reason='Motivo atualizado pela origem durante a edição';
  window.dispatchEvent(new Event('online'));
};
const nativeFetch=window.fetch.bind(window);
(window as any).__qualityReads=0;(window as any).__qualityWrites=0;
window.fetch=async(input,init)=>{
 const url=new URL(typeof input==='string'?input:input instanceof Request?input.url:input.toString(),location.origin);
 const json=(data:any)=>Promise.resolve(new Response(JSON.stringify(data),{headers:{'Content-Type':'application/json'}}));
 if(url.pathname.includes('/rest/v1/')){
  (window as any).__qualityReads++;
  if((init?.method??'GET')!=='GET'){(window as any).__qualityWrites++;return json([]);}
  if(scenario==='error')throw new Error('Synthetic unavailable data');
  if(scenario==='loading')await new Promise(r=>setTimeout(r,30000));
  if(scenario==='empty')return json([]);
  return json(url.pathname.endsWith('/staff')?fixture.staff:url.pathname.endsWith('/discharge_predictions')?[]:fixture.discharges);
 }
 if(url.pathname==='/api/public/panel-status')return json({enabled:true,revision:0,updated_at:new NativeDate(fixture.NOW).toISOString()});
 if(url.pathname==='/api/public/sync-health')return json({status:'healthy',ageSeconds:0,checkedAt:new NativeDate(fixture.NOW).toISOString()});
 if(url.pathname.includes('/_serverFn/')){
  const name=atob(url.pathname.split('/').pop()!);
  if(name.includes('getDailyBeds'))return json({result:{events:fixture.events,at:new NativeDate(fixture.NOW).toISOString(),stale:false}});
  if(name.includes('getLastCompletedDischarge'))return json({result:{bedNumber:'Leito exemplo',unit:'BLOCO D 7 ANDAR',staffName:'Colaborador exemplo',startedAt:new NativeDate(fixture.NOW-180*60000).toISOString(),completedAt:new NativeDate(fixture.NOW-120*60000).toISOString(),durationMinutes:60,sourceAnswerId:12345}});
  (window as any).__qualityWrites++;return json({result:{ok:true}});
 }
 if(url.origin===location.origin)return nativeFetch(input,init);
 throw new Error('External request blocked by synthetic fixture');
};
history.replaceState({},'',page+location.search);
await import('../entry');
if(scenario==='expanded'||scenario==='focus'){
 const timer=setInterval(()=>{const button=document.querySelector<HTMLButtonElement>('[data-paused-trigger]');if(!button)return;if(scenario==='expanded')button.click();else button.focus();document.documentElement.dataset.qualityState=scenario;clearInterval(timer);},50);
}

const readyTimer=setInterval(()=>{
  const dataReady=page==='/tv' ? !!document.querySelector('.tv-terminal-bed-card') && (window as any).__qualityReads>=2 : !!document.querySelector('[data-bed-code]') && (window as any).__qualityReads>=1;
  if(dataReady){document.documentElement.dataset.qualityReady='true';clearInterval(readyTimer);}
},50);
