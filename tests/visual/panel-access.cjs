// Local synthetic browser checks. No external authentication or production writes.
const { chromium } = require("playwright");
const { spawn } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const out = process.argv[2] || "/tmp/panel-access-visual";
fs.mkdirSync(out, { recursive: true });
const html = `<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1"></head><body><div id="root"></div><script type="module">import R from '/@react-refresh';R.injectIntoGlobalHook(window);window.$RefreshReg$=()=>{};window.$RefreshSig$=()=>type=>type;window.__vite_plugin_react_preamble_installed__=true;</script><script type="module" src="/tests/visual/entry.tsx"></script></body></html>`;
const server = spawn(process.execPath,["node_modules/vite/bin/vite.js","--host","127.0.0.1","--port","8081"],{
  env:{...process.env,VITE_SUPABASE_URL:"https://qh-fixture.supabase.co",VITE_SUPABASE_PUBLISHABLE_KEY:"fixture-publishable-key"},stdio:["ignore","pipe","pipe"] });
let logs=""; server.stdout.on("data",d=>logs+=d); server.stderr.on("data",d=>logs+=d);
(async()=>{
  let browser;
  try {
    for(let i=0;i<100&&!logs.includes("Local:");i++) await new Promise(r=>setTimeout(r,100));
    assert(logs.includes("Local:"),logs);
    browser=await chromium.launch({executablePath:process.env.QH_CHROMIUM,args:["--no-sandbox"]});
    let config={enabled:true,revision:0,updated_at:new Date().toISOString()}, writes=0, dataReads=0, statusReads=0, statusFault="none";
    const setup=async(context,authorized=false)=>{
      if(authorized) await context.addInitScript(()=>localStorage.setItem("sb-qh-fixture-auth-token",JSON.stringify({
        access_token:"synthetic-access",refresh_token:"synthetic-refresh",token_type:"bearer",expires_at:Math.floor(Date.now()/1000)+3600,
        user:{id:"fixture",email:"synthetic@example.invalid",aud:"authenticated",role:"authenticated",app_metadata:{},user_metadata:{}} } )));
      await context.routeWebSocket("**/realtime/**",ws=>ws.close());
      await context.route("**/*",async r=>{
        const req=r.request(),url=new URL(req.url());
        if(req.isNavigationRequest()&&url.hostname==="127.0.0.1") return r.fulfill({contentType:"text/html",body:html});
        if(url.pathname==="/api/public/panel-status"){
          statusReads++;
          if(statusFault==="once"){statusFault="none";return r.fulfill({status:503,json:{enabled:false}});}
          if(statusFault==="persistent")return r.fulfill({status:503,json:{enabled:false}});
          return r.fulfill({json:config});
        }
        if(url.pathname==="/api/public/sync-health")return r.fulfill({json:{status:"healthy"}});
        if(url.pathname.includes("/rest/v1/")){dataReads++;return r.fulfill({json:[],headers:{"access-control-allow-origin":"*"}});}
        if(url.pathname.includes("/_serverFn/")){
          const meta=Buffer.from(url.pathname.split("/").pop(),"base64").toString();
          if(meta.includes("getPanelAdministration"))return r.fulfill({json:{result:config}});
          if(meta.includes("setPanelAvailability")){writes++;config={...config,enabled:!config.enabled,revision:config.revision+1};return r.fulfill({json:{result:config}});}
          if(meta.includes("getDailyBeds"))return r.fulfill({json:{result:{events:[],at:new Date().toISOString(),stale:false}}});
          throw new Error("Unexpected server function: "+meta);
        }
        if(url.hostname!=="127.0.0.1")return r.fulfill({status:204,body:""});
        return r.continue();
      });
    };
    const context=await browser.newContext(); await setup(context); const p=await context.newPage();
    await p.goto("http://127.0.0.1:8081/tv");await p.getByRole("heading",{name:"Painel de Higienização Terminal",exact:true}).waitFor();
    // A failed status check must not pretend the owner switched the panel off.
    statusFault="once";
    await p.waitForTimeout(5500);
    assert(await p.getByRole("heading",{name:"Painel de Higienização Terminal",exact:true}).isVisible());
    assert.equal(await p.getByRole("heading",{name:"Painel temporariamente indisponível"}).count(),0);
    await p.waitForTimeout(5000);
    statusFault="persistent";
    await p.getByRole("heading",{name:"Reconectando ao painel…"}).waitFor({timeout:17000});
    assert.equal(await p.getByRole("heading",{name:"Painel de Higienização Terminal",exact:true}).count(),0);
    assert.equal(await p.getByRole("heading",{name:"Painel temporariamente indisponível"}).count(),0);
    for(const width of [320,390,768,1366,1920,3840]){
      await p.setViewportSize({width,height:width>1000?1080:640});
      assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      if([320,1920].includes(width))await p.screenshot({path:path.join(out,`reconnecting-${width}.png`)});
    }
    statusFault="none";
    await p.getByRole("heading",{name:"Painel de Higienização Terminal",exact:true}).waitFor({timeout:9000});
    config.enabled=false;
    await p.getByRole("heading",{name:"Painel temporariamente indisponível"}).waitFor({timeout:9000});
    const countAfterOff=dataReads;
    assert.equal(await p.getByRole("link").count(),0);assert.equal(await p.locator("input").count(),0);
    assert.equal((await p.locator("body").innerText()).trim(),"Painel temporariamente indisponível");
    assert.equal(await p.locator(".panel-power-symbol").evaluate(el=>getComputedStyle(el).animationName),"panel-power-down");
    const ambient=p.locator(".panel-power-ambient");
    await ambient.waitFor();
    const before=await ambient.evaluate(el=>el.toDataURL());
    await p.waitForTimeout(1100);
    assert.notEqual(await ambient.evaluate(el=>el.toDataURL()),before,"Ambient animation must keep moving after entry");
    await p.mouse.click(90,100); await p.waitForTimeout(250);
    const sizes=[];
    for(const width of [320,390,1920,3840]){
      await p.setViewportSize({width,height:width>1000?1080:640});
      await p.waitForTimeout(150);
      const geometry=await p.evaluate(()=>({width:innerWidth,pageWidth:document.documentElement.scrollWidth}));
      assert(geometry.pageWidth<=width);sizes.push({screen:"off",...geometry});
      if([320,1920].includes(width))await p.screenshot({path:path.join(out,`unavailable-${width}.png`)});
    }
    await p.emulateMedia({reducedMotion:"reduce"});assert.equal(await p.locator(".panel-power-symbol").evaluate(el=>getComputedStyle(el).animationName),"none");
    // MediaQueryList dispatches its change event asynchronously.
    await p.waitForFunction(() => {
      const el = document.querySelector(".panel-power-ambient");
      return el.getContext("2d").getImageData(0, 0, el.width, el.height).data.every(v => v === 0);
    }, undefined, { timeout: 1500 });
    assert(await ambient.evaluate(el=>el.getContext("2d").getImageData(0,0,el.width,el.height).data.every(v=>v===0)),"Reduced motion must stop and clear the ambient effect");
    await p.waitForTimeout(5200);assert.equal(dataReads,countAfterOff);
    config.enabled=true;
    await p.getByRole("heading",{name:"Painel de Higienização Terminal",exact:true}).waitFor({timeout:9000});
    // The admin URL remains reachable while all public screens are disabled.
    config.enabled=false;await p.goto("http://127.0.0.1:8081/admin");
    await p.getByRole("button",{name:"Receber link de acesso"}).waitFor();
    assert.equal(await p.getByRole("switch").count(),0);
    const adminContext=await browser.newContext();await setup(adminContext,true);const admin=await adminContext.newPage();
    await admin.goto("http://127.0.0.1:8081/admin");await admin.getByRole("switch").waitFor();
    for(const width of [320,390,768,1920]){
      await admin.setViewportSize({width,height:width>1000?1080:720});
      await admin.getByRole("switch").click();
      await admin.getByRole("button",{name:"Cancelar",exact:true}).click();
      assert.equal(writes,0);
      const geometry=await admin.evaluate(()=>({width:innerWidth,pageWidth:document.documentElement.scrollWidth}));
      assert(geometry.pageWidth<=width);sizes.push({screen:"admin",...geometry});
    }
    await admin.getByRole("switch").click();await admin.getByRole("button",{name:"Confirmar ativação"}).click();
    await admin.getByText("Painel ligado. A coleta foi retomada e as telas voltam automaticamente.",{exact:true}).waitFor();
    assert.equal(writes,1);assert.equal(await admin.getByRole("switch").getAttribute("aria-checked"),"true");
    await admin.getByRole("switch").click();await admin.getByRole("button",{name:"Confirmar desligamento"}).click();
    await admin.getByText("Painel desligado. A coleta foi pausada; as telas abertas serão bloqueadas automaticamente (normalmente em até 5 segundos).",{exact:true}).waitFor();
    assert.equal(writes,2);assert.equal(await admin.getByRole("switch").getAttribute("aria-checked"),"false");
    await admin.setViewportSize({width:390,height:844});await admin.screenshot({path:path.join(out,"admin-390.png")});
    fs.writeFileSync(path.join(out,"report.json"),JSON.stringify({sizes,writes,statusReads,publicDataStopped:true,automaticResume:true,reducedMotion:true,noPublicContactOrAdminLinks:true},null,2));
    console.log("Panel availability: public removal/resume, owner controls, confirmation, responsive layouts and reduced motion passed.");
  } finally { if(browser)await browser.close();server.kill("SIGTERM"); }
})().catch(e=>{console.error(e);process.exit(1);});
