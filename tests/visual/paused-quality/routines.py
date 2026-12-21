"""Run against the synthetic paused-quality server. No production calls."""

import os
from playwright.sync_api import sync_playwright, expect

with sync_playwright() as pw:
    browser = pw.chromium.launch(
        executable_path=os.getenv("QH_CHROMIUM", "/usr/bin/chromium")
    )
    page = browser.new_page(
        viewport={"width": 390, "height": 844},
        has_touch=True,
        reduced_motion="no-preference",
    )
    page.set_default_timeout(15000)
    page.clock.install()
    page.goto("http://127.0.0.1:8082/quality/diaria?state=routines")

    def bed(code):
        return page.locator(f'[data-bed-code="{code}"] .qh-daily-bed')

    bed(1853).wait_for()
    states = ["empty", "in_progress", "completed"]
    for theme in ["claro", "escuro"]:
        if theme == "escuro":
            page.locator(".panel-theme-toggle").tap()
        for i in range(9):
            tile = bed(1857 - i)
            slots = tile.locator(".daily-slot")
            assert slots.count() == 2
            for side, kind in enumerate(["concorrente", "camareira"]):
                state = states[i % 3 if side else i // 3]
                slot = slots.nth(side)
                assert slot.get_attribute("data-state") == state
                assert slot.get_attribute("data-routine") == kind
                if state == "in_progress":
                    icon = slot.locator(".animate-linen" if side else ".animate-sweep")
                    assert (
                        icon.evaluate("e=>getComputedStyle(e).animationIterationCount")
                        == "infinite"
                    )
                    assert icon.evaluate("e=>getComputedStyle(e).animationName") == (
                        "qh-linen-working" if side else "qh-concurrent-working"
                    )
                else:
                    assert (
                        slot.locator(
                            "svg" if state == "completed" else ".daily-empty-mark"
                        ).count()
                        == 1
                    )
                    assert (
                        slot.evaluate("e=>e.getAnimations({subtree:true}).length") == 0
                    )
                assert tile.evaluate(
                    "e=>e.scrollHeight<=e.clientHeight && e.scrollWidth<=e.clientWidth"
                )
        for code, label in [(1858, "Alta parada"), (1848, "Alta em higiene")]:
            tile = bed(code)
            expect(tile.locator(".daily-alta-label")).to_have_text(label)
            assert tile.locator(".daily-slot").count() == 0
            tile.tap()
            dialog = page.get_by_role("dialog")
            expect(dialog).to_contain_text("Limpeza concorrente")
            expect(dialog).to_contain_text("Rotina camareira")
            page.keyboard.press("Escape")
            dialog.wait_for(state="hidden")
        print(theme, "9 states and both discharges ok")

    active = bed(1853).locator(".qh-daily-work-icon")
    assert active.count() == 2
    active.evaluate_all("els=>window.work=els.map(e=>e.getAnimations()[0])")
    page.get_by_role("button", name="Concorrente", exact=True).tap()
    expect(active.first).to_be_visible()
    expect(active.last).to_be_hidden()
    page.get_by_role("button", name="Todas rotinas", exact=True).tap()
    expect(active.last).to_be_visible()
    page.clock.fast_forward(30000)
    page.wait_for_timeout(500)
    assert active.evaluate_all(
        "els=>els.every((e,i)=>e.getAnimations()[0]===work[i] && work[i].currentTime>1000)"
    )
    page.evaluate("window.finishRoutine()")
    page.clock.fast_forward(30000)
    expect(active).to_have_count(1)
    assert active.evaluate("e=>e.getAnimations()[0]===work[1]")
    expect(bed(1853).locator('[data-state="completed"]')).to_have_count(1)
    page.emulate_media(reduced_motion="reduce")
    assert active.evaluate("e=>getComputedStyle(e).animationName") == "none"
    assert active.is_visible()
    print("animation continuity, transition and reduced motion ok")
    browser.close()
