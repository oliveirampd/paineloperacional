import { UPDATES_VERSION } from '../../../src/lib/updates';
localStorage.setItem('updates:lastSeenVersion',UPDATES_VERSION);
import fixture from './fixture.json';
const scenario=new URLSearchParams(location.search).get('state')??'default';
const page=location.pathname.includes('diaria')?'/diaria':'/tv';
const NativeDate=Date;
class FixedDate extends NativeDate { constructor(...args:any[]){super(...(args.length?args:[fixture.NOW]) as [any]);} static now(){return fixture.NOW;} }
window.Date=FixedDate as DateConstructor;
if (scenario === "cross-shift") {
  const original = fixture.discharges.find((row) =>
    row.external_id?.startsWith("snapshot:last-completed:"),
  )!;
  const add = (name: string, hoursAgo: number, unit = "BLOCO D 11 ANDAR") => {
    const id = String(fixture.discharges.length);
    const prefix = name.startsWith("Box") ? "listo:box:" : "snapshot:last-completed:";
    const end = fixture.NOW - hoursAgo * 3600000;
    const completed_at = new Date(end).toISOString();
    fixture.discharges.push({
      ...original,
      id: "extra-" + id,
      bed_number: name,
      unit,
      external_id: prefix + "extra-" + id,
      last_answer_id: id,
      cleaning_started_at: new Date(end - 1800000).toISOString(),
      source_available_at: new Date(end - 2400000).toISOString(),
      status_updated_at: completed_at,
      completed_at,
    });
  };
  add("Leito 1114", 4);
  add("Leito 1114", 9); // Same bed, separate cycle.
  add("Box 69", 6, "BLOCO C 3 ANDAR");
  add("Box 68", 17, "BLOCO C 3 ANDAR");
  add("Leito 1118", 36);
  add("Leito 1119", 37);
  add("Leito 1120", -1);
  const start = new URLSearchParams(location.search).get("start");
  if (start) fixture.NOW = Date.parse(start);
  Object.assign(window, { setFixtureTime: (ms: number) => (fixture.NOW = ms) });
}
if (scenario === "cross-shift") {
  // Synthetic replay through the same reload handler as a reconnection.
  Object.assign(window, {
    replay(changes: Record<string, object>, remove: string[] = []) {
      fixture.discharges = fixture.discharges.filter((d) => !remove.includes(d.id));
      for (const row of fixture.discharges) Object.assign(row, changes[row.id] ?? {});
      window.dispatchEvent(new Event("online"));
    },
  });
}
if (scenario === "routines") {
  const template = fixture.events[0];
  const states = [null, "in_progress", "completed"];
  for (let i = 0; i < 9; i++) {
    const bed = String(1857 - i);
    fixture.events = fixture.events.filter((e) => e.bed !== bed);
    ["concorrente", "camareira"].forEach((kind, side) => {
      const status = states[side ? i % 3 : Math.floor(i / 3)];
      if (status)
        fixture.events.push({
          ...template,
          bed,
          kind,
          status,
          count: 1,
          completedAt: status === "completed" ? template.at : null,
        });
    });
  }
  Object.assign(window, {
    finishRoutine() {
      const event = fixture.events.find((e) => e.bed === "1853" && e.kind === "concorrente")!;
      event.status = "completed";
      event.completedAt = new Date(fixture.NOW).toISOString();
    },
  });
}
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
    const name = atob(url.pathname.split("/").pop()!.replaceAll("_", "/").replaceAll("-", "+"));
    if (name.includes("getDailyBeds"))
      return json({
        result: {
          events: fixture.events,
          at: new NativeDate(fixture.NOW).toISOString(),
          stale: false,
        },
      });
    if (name.includes("getLastCompletedDischarge")) {
      const stats = window as Window & { __historyReads?: number };
      stats.__historyReads = (stats.__historyReads ?? 0) + 1;
      if (scenario === "history-error") throw new Error("Synthetic history unavailable");
      if (scenario === "history-empty") return json({ result: null });
      if (scenario === "history-loading") await new Promise((r) => setTimeout(r, 2500));
      return json({
        result: {
          bedNumber: "Leito exemplo",
          unit: "BLOCO D 7 ANDAR",
          staffName: "Colaborador exemplo",
          startedAt: new NativeDate(fixture.NOW - 180 * 60000).toISOString(),
          completedAt: new NativeDate(fixture.NOW - 120 * 60000).toISOString(),
          durationMinutes: 60,
          sourceAnswerId: 12345,
        },
      });
    }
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
