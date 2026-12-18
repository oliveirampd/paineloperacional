"""Run against the local Wrangler build with synthetic responses only."""

import os, json, re, pathlib
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright

base = "http://127.0.0.1:4181"
fixture = json.loads(
    pathlib.Path("tests/visual/paused-quality/fixture.json").read_text()
)
version = re.search(
    r'UPDATES_VERSION = "([^"]+)"', pathlib.Path("src/lib/updates.ts").read_text()
)[1]
errors = []


def respond(route):
    u = urlparse(route.request.url)
    if u.path == "/api/public/panel-status":
        return route.fulfill(json={"enabled": True, "revision": 1})
    if u.path == "/api/public/sync-health":
        return route.fulfill(json={"status": "healthy", "ageSeconds": 0})
    if u.path.startswith("/rest/v1/"):
        return route.fulfill(
            json=fixture.get(u.path.split("/")[-1], []),
            headers={"Access-Control-Allow-Origin": "*"},
        )
    if "/_serverFn/" in u.path:
        return route.fulfill(
            json={
                "result": {
                    "events": fixture["events"],
                    "at": "2026-11-05T18:45:00Z",
                    "stale": False,
                }
            }
        )
    if u.hostname != "127.0.0.1":
        return route.fulfill(
            status=204, body="", headers={"Access-Control-Allow-Origin": "*"}
        )
    return route.continue_()


with sync_playwright() as pw:
    b = pw.chromium.launch(
        executable_path=os.getenv("QH_CHROMIUM", "/usr/bin/chromium"),
        args=["--no-sandbox"],
    )
    for mobile in [False, True]:
        p = b.new_page(
            viewport={
                "width": 375 if mobile else 1366,
                "height": 844 if mobile else 768,
            },
            is_mobile=mobile,
            has_touch=mobile,
            color_scheme="dark",
            timezone_id="America/Sao_Paulo",
            reduced_motion="reduce",
        )
        p.set_default_timeout(18000)
        p.route("**/*", respond)
        p.route_web_socket("**/realtime/**", lambda ws: None)
        p.add_init_script(
            f"""localStorage.setItem('updates:lastSeenVersion','{version}');
  new MutationObserver((_,obs)=>{{if (document.querySelector('main,.panel-power-on')){{obs.disconnect();window.firstPanelTheme=document.documentElement.dataset.panelTheme || "light"}}}}).observe(document,{{childList:true,subtree:true}})"""
        )
        p.on("pageerror", lambda e: errors.append(str(e)[:90]))
        p.on(
            "console",
            lambda m: (
                errors.append(m.text[:100])
                if m.type == "error"
                and ("React" in m.text or "hydrat" in m.text.lower())
                else None
            ),
        )
        t = p.locator(".panel-theme-toggle")
        for path in ["/tv", "/diaria", "/control", "/admin", "/"]:
            p.goto(base + path)
            t.wait_for()
            assert p.evaluate("window.firstPanelTheme") == "light"
            assert t.get_attribute("aria-label") == "Ativar modo escuro"
            if mobile:
                t.tap()
            else:
                t.focus()
                p.keyboard.press("Enter")
            assert p.evaluate("localStorage.getItem('painel:theme')") == "dark"
            p.emulate_media(color_scheme="light")
            p.reload()
            t.wait_for()
            assert p.evaluate("window.firstPanelTheme") == "dark"
            assert t.get_attribute("aria-label") == "Ativar tema institucional"
            if path == "/tv":
                p.locator('a[href="/diaria"]').first.click()
                p.wait_for_url("**/diaria")
                p.locator(".daily-panel-page").wait_for()
                assert t.get_attribute("aria-label") == "Ativar tema institucional"
            t.click()
            assert p.evaluate("localStorage.getItem('painel:theme')") == "light"
            assert p.evaluate("document.documentElement.scrollWidth<=innerWidth")
            print(path, mobile, "ok", flush=True)
        p.close()
    assert not errors, errors
