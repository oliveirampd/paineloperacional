"""Run with tests/visual/paused-quality/server.mjs. Only synthetic data."""

import os
from pathlib import Path
from playwright.sync_api import expect, sync_playwright

base = "http://127.0.0.1:8082/quality/tv"
out = Path(os.getenv("SCREENSHOTS", "/tmp/completions"))
out.mkdir(exist_ok=True, parents=True)

with sync_playwright() as pw:
    browser = pw.chromium.launch(
        executable_path=os.getenv("QH_CHROMIUM", "/usr/bin/chromium")
    )
    # Device timezone differs from Brasilia on purpose.
    page = browser.new_page(has_touch=True, timezone_id="UTC", reduced_motion="reduce")
    page.set_default_timeout(20000)
    page.clock.install()
    page.goto(base + "?state=cross-shift")
    button = page.get_by_role("button", name="Finalizados · 12", exact=True)
    button.wait_for()
    dialog = page.get_by_role("dialog", name="Finalizados recentes")
    for theme in ["claro", "escuro"]:
        if theme == "escuro":
            page.locator(".panel-theme-toggle").tap()
        for w in (320, 360, 375, 390, 430, 768, 1024, 1366, 1920):
            page.set_viewport_size(
                {"width": w, "height": 768 if w == 1366 else 1080 if w == 1920 else 844}
            )
            reads = page.evaluate("window.__qualityReads")
            if w < 1024:
                button.tap()
            else:
                button.press("Enter")
            dialog.wait_for()
            assert "Hoje · Manhã e tarde" in dialog.inner_text()
            times = dialog.locator("time")
            assert times.count() == 12
            stamps = times.evaluate_all("els=>els.map(e=>Date.parse(e.dateTime))")
            assert stamps == sorted(stamps, reverse=True)
            assert times.all_text_contents()[-3:] == [
                "05/11, 11:45",
                "05/11, 09:45",
                "05/11, 06:45",
            ]
            assert dialog.get_by_text("Box 69", exact=True).count() == 1
            assert dialog.get_by_text("Leito 1114", exact=True).count() == 2
            assert dialog.evaluate(
                "e=>e.scrollWidth<=e.clientWidth && document.documentElement.scrollWidth<=innerWidth"
            )
            if w in (320, 390, 1366):
                page.screenshot(path=out / f"{theme}-{w}.png")
            times.last.scroll_into_view_if_needed()
            expect(
                dialog.get_by_role("button", name="Fechar finalizados")
            ).to_be_in_viewport()
            page.keyboard.press("Escape")
            dialog.wait_for(state="hidden")
            assert button.evaluate("e=>document.activeElement===e")
            assert page.evaluate("window.__qualityReads") == reads
            print(theme, w, "ok")
    for start, end, before, after in [
        ("2026-11-05T13:39:59-03:00", "2026-11-05T13:40:00-03:00", 3, 3),
        ("2026-11-05T23:59:59-03:00", "2026-11-06T00:00:00-03:00", 13, 0),
    ]:
        # Start each boundary independently. Jumping hours in one frame would
        # expire the panel's 15-second availability confirmation.
        page.goto(base + "?state=cross-shift&start=" + start)
        page.get_by_role("button", name=f"Finalizados · {before}", exact=True).click()
        expect(dialog.locator("time")).to_have_count(before)
        page.evaluate("iso=>window.setFixtureTime(Date.parse(iso))", end)
        for _ in range(3):
            page.clock.fast_forward(5000)
        expect(dialog).to_be_visible()
        expect(dialog.locator("time")).to_have_count(after)
        expect(page.locator('[aria-haspopup="dialog"]')).to_have_text(
            f"Finalizados · {after}"
        )
    print("shift and midnight ok")
    page.goto(base + "?state=empty")
    page.get_by_role("button", name="Finalizados · 0", exact=True).tap()
    dialog.get_by_text(
        "Nenhuma higiene finalizada hoje nos turnos da manhã e da tarde."
    ).wait_for()
    dialog.get_by_role("button", name="Fechar finalizados").tap()
    dialog.wait_for(state="hidden")
    print("empty ok")
    browser.close()
