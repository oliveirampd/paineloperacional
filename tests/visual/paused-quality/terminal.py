from playwright.sync_api import sync_playwright
import os, pathlib, sys

out = pathlib.Path(sys.argv[1])
out.mkdir(parents=True, exist_ok=True)
url = "http://127.0.0.1:8082/quality/"
with sync_playwright() as pw:
    b = pw.chromium.launch(
        executable_path=os.getenv("QH_CHROMIUM", "/usr/bin/chromium"),
        args=["--no-sandbox"],
    )
    for w, h in [
        (320, 844),
        (390, 844),
        (768, 900),
        (1366, 900),
        (1920, 1080),
        (3840, 2160),
    ]:
        p = b.new_page(
            viewport=dict(width=w, height=h),
            locale="pt-BR",
            timezone_id="America/Sao_Paulo",
            reduced_motion="reduce",
            has_touch=w < 1000,
            is_mobile=w < 1000,
        )
        p.set_default_timeout(9000)
        p.on("pageerror", lambda e: print(str(e)[:160]))
        p.goto(url + "tv?state=terminal")
        p.locator("[data-motion-bed]").first.wait_for()
        p.evaluate("document.fonts.ready")
        assert p.evaluate(
            """()=>[...document.fonts].some(f=>f.family.includes('Source Sans 3')&&f.status==='loaded')"""
        )
        assert p.locator(".panel-kpi-card").count() == 5
        assert p.locator(".tv-kpi-value-change").all_inner_texts() == [
            "21",
            "9",
            "22",
            "8",
            "58m",
        ]
        print(w, flush=True)
        assert "Início" not in p.locator(".qh-bed-grid").inner_text()
        assert "Saída —" in p.locator(".qh-bed-grid").inner_text()
        assert "Registro" not in p.locator(".qh-bed-grid").inner_text()
        assert all(
            t in p.locator(".qh-bed-grid").inner_text()
            for t in ["4m", "59m", "1h 12m", "11h 56m"]
        )
        assert p.evaluate(
            """()=>[...document.querySelectorAll('.waiting-time,.tv-terminal-bed-card,.panel-kpi-card,.qh-bed-state,.tv-card-progress-track')].every(e=>e.scrollWidth<=e.clientWidth+1 && e.getBoundingClientRect().right<=innerWidth)"""
        )
        c = p.locator('[data-motion-bed^="listo:answer:test"]')
        colors = c.evaluate_all(
            """cs=>cs.map(e=>[getComputedStyle(e).backgroundColor,getComputedStyle(e.querySelector('.tv-card-progress-fill')).backgroundColor,e.getAttribute('aria-description')])"""
        )
        assert (
            len(colors) == 3
            and colors[0] == colors[1]
            and colors[0][0] == colors[2][0]
            and colors[0][1] != colors[2][1]
            and colors[1][2]
            and not colors[2][2]
        ), colors
        t = p.locator("button[aria-haspopup=dialog]").filter(has_text="Finalizados")
        d = p.locator("dialog")
        if w < 1000:
            p.evaluate("window.scrollTo(0,120)")
        y = p.evaluate("scrollY")
        r = p.evaluate("window.__qualityReads")
        if w < 1000:
            t.tap()
        else:
            t.focus()
            p.keyboard.press("Enter")
        d.wait_for()
        assert d.locator("li").count() > 50
        assert d.evaluate("e=>e.scrollWidth<=e.clientWidth")
        assert d.locator("button").evaluate("e=>document.activeElement===e")
        p.keyboard.press("Tab")
        p.keyboard.press("PageDown")
        p.wait_for_timeout(350)
        assert d.locator("[role=region]").evaluate(
            "e=>e.scrollTop>0 && e.scrollWidth<=e.clientWidth"
        )
        p.screenshot(path=str(out / f"consulta-{w}.png"))
        p.keyboard.press("Tab")
        assert d.locator("button").evaluate("e=>document.activeElement===e")
        p.keyboard.press("Shift+Tab")
        assert d.locator("[role=region]").evaluate("e=>document.activeElement===e")
        p.keyboard.press("Escape")
        d.wait_for(state="hidden")
        p.wait_for_timeout(100)
        assert t.evaluate("e=>document.activeElement===e")
        assert p.evaluate("scrollY") == y, (y, p.evaluate("scrollY"))
        t.click()
        d.locator("button").click()
        d.wait_for(state="hidden")
        assert p.evaluate("window.__qualityReads") == r
        c.first.scroll_into_view_if_needed()
        p.screenshot(path=str(out / f"execucao-{w}.png"))
        c.first.press("Enter")
        m = p.locator(".bed-detail-dialog")
        m.wait_for()
        assert all(
            x in m.inner_text()
            for x in ["Disponível no Listo", "Início da limpeza", "Tempo até iniciar"]
        )
        p.screenshot(path=str(out / f"detalhe-{w}.png"))
        p.keyboard.press("Escape")
        m.wait_for(state="hidden")
        if w == 390:
            p.goto(url + "tv?state=empty")
            t.tap()
            d.wait_for()
            assert "Nenhuma conclusão" in d.inner_text()
            assert p.locator(".tv-kpi-value-change").last.inner_text() == "—"
            p.screenshot(path=str(out / "vazio.png"))
            d.locator("button").tap()
        p.goto(url + "diaria")
        p.locator("[data-bed-code]").first.wait_for()
        assert p.evaluate("document.documentElement.scrollWidth<=innerWidth")
        p.screenshot(path=str(out / f"diaria-{w}.png"))
        p.close()
    p = b.new_page(
        viewport=dict(width=1366, height=900), reduced_motion="no-preference"
    )
    p.goto(url + "tv")
    s = p.locator(".terminal-bed-cards .scrollbar-hidden")
    s.wait_for()
    p.wait_for_timeout(3400)
    assert s.evaluate("e=>e.scrollTop") > 0
    s.hover()
    p.mouse.wheel(0, 90)
    p.wait_for_timeout(280)
    a = s.evaluate("e=>e.scrollTop")
    p.wait_for_timeout(700)
    assert s.evaluate("e=>e.scrollTop") == a
    print("motion and pause OK")
