"""Run with tests/visual/paused-quality/server.mjs and a synthetic /quality fixture."""

import os
from playwright.sync_api import sync_playwright

base = os.getenv("PANEL_FIXTURE", "http://127.0.0.1:8082/quality/")
inspect = """els=>els.filter(el=>el.offsetWidth).map(el=>{
 let r=el.getBoundingClientRect()
 return [[r.x,r.y,r.width,r.height],...[el,...el.querySelectorAll('*')].map(e=>{
 let c=getComputedStyle(e)
 return [c.color,c.backgroundColor,c.backgroundImage,c.borderColor,c.opacity,c.boxShadow,c.animationName,c.fill,c.stroke]})]})"""
with sync_playwright() as pw:
    b = pw.chromium.launch(
        executable_path=os.getenv("QH_CHROMIUM", "/usr/bin/chromium"),
        args=["--no-sandbox"],
    )
    for route, cards in [
        ("tv", ".tv-terminal-bed-card"),
        ("diaria", ".qh-daily-bed"),
    ]:
        p = b.new_page(
            reduced_motion="reduce",
            has_touch=True,
            locale="pt-BR",
            timezone_id="America/Sao_Paulo",
        )
        p.set_default_timeout(12000)
        p.goto(base + route)
        p.locator(cards).first.wait_for()
        t = p.locator(".panel-theme-toggle")
        themed = p.locator(
            ".tv-staff-row-in, .panel-status-row, .tv-live-indicator"
            if route == "tv"
            else ".daily-live-indicator"
        )
        for w in (320, 360, 375, 390, 430, 768, 1024, 1366, 1920):
            p.set_viewport_size(
                {
                    "width": w,
                    "height": (
                        768
                        if w == 1366
                        else 1080 if w == 1920 else 900 if w >= 768 else 844
                    ),
                }
            )
            p.wait_for_timeout(100)
            header = p.locator("header").bounding_box()
            before = p.locator(cards).evaluate_all(inspect)
            light = themed.evaluate_all(inspect)
            assert len(light) >= (3 if route == "tv" else 1)
            reads = p.evaluate("window.__qualityReads")
            t.tap()
            assert p.evaluate("localStorage.getItem('painel:theme')") == "dark"
            p.wait_for_timeout(110)
            after = p.locator(cards).evaluate_all(inspect)
            assert len(before) == len(after) > 0
            for (rect, *original), (new_rect, *current) in zip(before, after):
                assert rect == new_rect and original != current, (route, w, rect)
                # A theme switch may recolor cards but must preserve their icons and motion.
                assert [item[6] for item in original] == [item[6] for item in current]
            dark = themed.evaluate_all(inspect)
            assert len(dark) == len(light)
            for (rect, *original), (new_rect, *current) in zip(light, dark):
                assert rect == new_rect and original != current, (route, w, rect)
            assert p.locator("header").bounding_box() == header
            t.tap()
            assert p.evaluate("window.__qualityReads") == reads
            assert p.evaluate("document.documentElement.scrollWidth<=innerWidth")
            print("stable", route, w, len(before), flush=True)
        p.set_viewport_size({"width": 390, "height": 844})
        for theme in ["light", "dark"]:
            t.scroll_into_view_if_needed()
            if theme == "dark":
                t.tap()
            selector = ".tv-terminal-bed-card" if route == "tv" else ".qh-daily-bed"
            p.locator(selector).first.tap()
            dialog = p.locator("[role=dialog]")
            dialog.wait_for()
            assert dialog.evaluate("e=>e.scrollWidth<=e.clientWidth")
            p.keyboard.press("Escape")
            dialog.wait_for(state="hidden")
            if route == "diaria":
                f = p.locator(".qh-block-filter").nth(1)
                f.tap()
                assert f.get_attribute("aria-pressed") == "true"
                p.locator(".qh-block-filter").first.tap()
                p.locator(".qh-floor-button").first.tap()
                dialog.wait_for()
                p.keyboard.press("Escape")
            else:
                p.get_by_role("button", name="Finalizados", exact=False).tap()
                dialog.wait_for()
                p.keyboard.press("Escape")
        p.close()
        for theme in ["light", "dark"]:
            p = b.new_page(
                viewport=dict(width=1366, height=768), reduced_motion="no-preference"
            )
            p.goto(base + route)
            p.locator(cards).first.wait_for()
            if theme == "dark":
                p.locator(".panel-theme-toggle").press("Enter")
            region = p.locator(
                ".terminal-bed-cards .scrollbar-hidden"
                if route == "tv"
                else ".daily-panel-page"
            )
            p.wait_for_timeout(3600)
            assert region.evaluate("e=>e.scrollTop") > 0, (route, theme)
            p.mouse.move(330, 470)
            p.mouse.wheel(0, 120)
            p.wait_for_timeout(330)
            pos = region.evaluate("e=>e.scrollTop")
            p.wait_for_timeout(600)
            assert pos == region.evaluate("e=>e.scrollTop"), (route, theme)
            print("scroll and pause", route, theme, flush=True)
            p.close()
