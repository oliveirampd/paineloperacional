"""Replay only synthetic cycles through the local Vite quality harness."""

import os
from pathlib import Path
from playwright.sync_api import expect, sync_playwright

out = Path(os.getenv("SCREENSHOTS", "/tmp/janelas"))
out.mkdir(parents=True, exist_ok=True)
base = "http://127.0.0.1:8082/quality/tv?state="
with sync_playwright() as pw:
    b = pw.chromium.launch(
        executable_path=os.getenv("QH_CHROMIUM", "/usr/bin/chromium")
    )
    p = b.new_page(
        has_touch=True, reduced_motion="reduce", timezone_id="UTC", locale="pt-BR"
    )
    p.set_default_timeout(6500)
    errors = []
    p.on("pageerror", lambda e: errors.append(str(e)))
    p.clock.install()
    p.goto(base + "cross-shift")
    trigger = p.locator('[aria-haspopup="dialog"]')
    dialog = p.locator(".op-window")
    card = p.locator(".tv-terminal-bed-card").filter(has_text="Leito 1858")

    def replay(changes, remove=None):
        reads = p.evaluate("window.__qualityReads")
        p.evaluate("args=>window.replay(...args)", [changes, remove or []])
        p.wait_for_function("n=>window.__qualityReads>=n+2", arg=reads)
        p.wait_for_timeout(130)

    def capture(name):
        dialog.wait_for()
        p.wait_for_timeout(120)
        assert dialog.evaluate(
            "e=>[e,...e.querySelectorAll('div,button,li,span:not(.sr-only),strong')].every(n=>!n.clientWidth||n.scrollWidth<=n.clientWidth+1)"
        )
        dialog.screenshot(path=out / (name + ".png"))

    for theme in ["claro", "escuro"]:
        if theme == "escuro":
            p.locator(".panel-theme-toggle").tap()
        for width in [390, 1366]:
            p.set_viewport_size(
                {"width": width, "height": 844 if width == 390 else 768}
            )
            trigger.tap()
            expect(dialog.locator(".op-totals strong").first).to_have_text("11")
            expect(dialog.locator("time")).to_have_count(12)
            dialog.get_by_role("button", name="Manhã · 3").tap()
            expect(dialog.locator("time")).to_have_count(3)
            dialog.get_by_role("searchbox").fill("1114")
            expect(dialog.locator("time")).to_have_count(2)
            dialog.locator(".op-filter").tap()
            dialog.get_by_role("combobox", name="Bloco", exact=True).select_option("D")
            dialog.get_by_role("combobox", name="Ordenar por").select_option(
                "execution"
            )
            dialog.get_by_role(
                "combobox", name="Colaborador", exact=True
            ).select_option(index=1)
            capture(f"filtros-{theme}-{width}")
            dialog.get_by_role("button", name="Limpar filtros").tap()
            dialog.locator(".op-filter").tap()
            expect(dialog.locator("time")).to_have_count(12)
            dialog.get_by_role("searchbox").fill("1114")
            item = dialog.locator(".op-record").last
            expect(item.locator("time")).to_have_text("06:45")
            if width < 640:
                item.tap()
                expect(item.locator(".op-hours")).to_be_visible()
                history_count = p.evaluate("window.__historyReads || 0")
                replay({})
                expect(item.locator(".op-hours")).to_be_visible()
                expect(dialog.get_by_role("searchbox")).to_have_value("1114")
                dialog.locator(".op-more").tap()
                assert p.evaluate("window.__historyReads || 0") == history_count
            else:
                item.press("Enter")
            expect(dialog.locator(".op-stage")).to_contain_text("06:45")
            expect(dialog.locator(".op-previous")).to_have_count(0)
            capture(f"conclusao-{theme}-{width}")
            dialog.locator(".op-back").tap()
            expect(item).to_be_focused()
            if width < 640:
                item.tap()
                expect(item.locator(".op-hours")).not_to_be_visible()
            p.keyboard.press("Escape")
            expect(trigger).to_be_focused()
            print(
                "filters, same bed distinct completion, focus", theme, width, flush=True
            )
        p.set_viewport_size({"width": 390, "height": 844})
        for label, stage in [
            ("1858", "waiting_cleaning"),
            ("1853", "en_route"),
            ("1747", "dismantle"),
            ("1843", "in_progress"),
            ("1848", "in_progress"),
        ]:
            target = p.locator(".tv-terminal-bed-card").filter(
                has_text="Leito " + label
            )
            target.tap()
            expect(dialog.locator(".op-stage")).to_have_attribute("data-stage", stage)
            expect(dialog.locator(".op-previous")).to_contain_text(
                "Colaborador exemplo"
            )
            if label == "1848":
                expect(dialog.locator(".op-late")).to_be_visible()
            if label == "1853":
                expect(dialog.locator(".op-stage strong")).to_have_text("—")
            capture(f"leito-{label}-{theme}")
            p.keyboard.press("Escape")
            expect(target).to_be_focused()
        print("active states and keyboard", theme, flush=True)

    p.locator(".panel-theme-toggle").tap()
    p.set_viewport_size({"width": 1366, "height": 900})
    card.press("Enter")
    expect(dialog.locator(".op-previous")).to_contain_text("Finalizada")
    calls = p.evaluate("window.__historyReads")
    release = "2026-11-05T17:05:00Z"
    start = "2026-11-05T17:15:00Z"
    end = "2026-11-05T18:40:00Z"
    replay(
        {
            "d6": {
                "unit": "BLOCO D 18 ANDAR",
                "bed_number": "Leito 1858",
                "cleaning_started_at": "2026-11-05T18:19:00Z",
            }
        }
    )
    expect(dialog.locator(".op-stage")).to_contain_text("Em desmontagem")
    expect(dialog.locator(".op-person")).to_contain_text(
        "Colaborador de teste com nome composto muito extenso 6"
    )
    capture("desmontagem-associada")
    replay(
        {
            "d0": {
                "status": "in_progress",
                "cleaning_started_at": start,
                "status_updated_at": start,
                "source_available_at": release,
            }
        }
    )
    expect(dialog.locator(".op-stage")).to_contain_text("Em higienização")
    expect(dialog.locator(".op-late")).to_contain_text("+15m")
    capture("atraso")
    replay({"d0": {"status": "paused", "pause_reason": "Pausa de teste"}})
    expect(dialog.locator(".op-stage")).to_contain_text("Pausado")
    expect(dialog.get_by_text("Pausa de teste", exact=True)).to_have_count(1)
    capture("pausa")
    replay({"d0": {"status": "in_progress", "pause_reason": None}})
    replay({"d0": {"last_answer_id": "different", "status": "waiting_cleaning"}})
    expect(dialog).to_contain_text("Estado não atualizado")
    expect(dialog.locator(".op-stage")).to_contain_text("Em higienização")
    capture("sem-confirmacao")
    replay(
        {
            "d5snapshot": {
                "last_answer_id": "1",
                "bed_number": "Leito 1858",
                "unit": "BLOCO D 18 ANDAR",
                "cleaning_started_at": None,
                "source_available_at": None,
                "status_updated_at": start,
                "completed_at": end,
            }
        }
    )
    expect(dialog.locator(".op-stage")).to_contain_text("Finalizado")
    expect(dialog.locator(".op-stage strong")).to_have_text("1h 25m")
    expect(dialog.locator(".op-stats strong").last).to_have_text("1h 35m")
    capture("confirmado")
    replay({}, ["d5snapshot"])
    for _ in range(13):
        p.evaluate("window.setFixtureTime(Date.now()+5000)")
        p.clock.fast_forward(5000)
    expect(dialog.locator(".op-stage strong")).to_have_text("1h 25m")
    expect(dialog.locator(".op-stats strong").last).to_have_text("1h 35m")
    assert p.evaluate("window.__historyReads") == calls
    print(
        "dismantling, overrun, pause, stale, replacement, snapshot, freeze and read count ok",
        flush=True,
    )
    p.keyboard.press("Escape")
    for name, message in [
        ("empty", "Nenhuma alta anterior"),
        ("loading", "Carregando histórico"),
        ("error", "indisponível"),
    ]:
        p.goto(base + "history-" + name)
        card.tap()
        expect(dialog.locator(".op-previous")).to_contain_text(message)
        capture("historico-" + name)
        p.mouse.click(20, 20)
        expect(dialog).to_have_count(0)
    assert not errors, errors
    print("loading, empty, error and outside click ok", flush=True)
