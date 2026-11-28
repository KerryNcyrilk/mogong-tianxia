import json
import os
from playwright.sync_api import sync_playwright

URL = os.environ.get("CAL_URL", "http://localhost:4173/?dev=1")
def run(w,h,shot=None):
    with sync_playwright() as p:
        b=p.chromium.launch(executable_path="/usr/local/bin/chromium",args=["--no-sandbox","--enable-unsafe-swiftshader"])
        ctx=b.new_context(viewport={"width":w,"height":h})
        pg=ctx.new_page(); errs=[]
        pg.on("console", lambda m: errs.append(m.text) if m.type=="error" else None)
        pg.goto(URL, wait_until="networkidle"); pg.wait_for_timeout(1200)
        pg.get_by_role("button", name="校準").first.click(); pg.wait_for_timeout(600)
        pg.get_by_role("button", name="開手繪模式").first.click(); pg.wait_for_timeout(400)
        tb=pg.locator("[data-ui-id=dev_v2b_draw_toolbar]").first
        print(w,h,"toolbar",tb.count())
        cnt=lambda s: pg.evaluate("(sel)=>{const e=document.querySelector(sel);return e&&e.textContent.trim()}", s)
        rect=pg.locator("[data-ui-id=dev_v2b_art_rect]").first.bounding_box()
        print(" rect",rect,"consoleW",pg.evaluate("()=>document.querySelector('[data-ui-id=dev_console]').getBoundingClientRect().width"))
        if not rect: print("NO RECT"); b.close(); return
        pts=[(.55,.35),(.75,.45),(.7,.7),(.45,.8)]
        for fx,fy in pts: pg.mouse.click(rect['x']+rect['width']*fx, rect['y']+rect['height']*fy); pg.wait_for_timeout(150)
        print(" after4",cnt("[data-ui-id=dev_v2b_toolbar_count]"))
        if shot: pg.screenshot(path=f"{shot}/1-four-points.png")
        pg.get_by_role("button", name="重繪").first.click(); pg.wait_for_timeout(300)
        print(" afterClear",cnt("[data-ui-id=dev_v2b_toolbar_count]"))
        for fx,fy in pts: pg.mouse.click(rect['x']+rect['width']*fx, rect['y']+rect['height']*fy); pg.wait_for_timeout(150)
        print(" afterClear+4",cnt("[data-ui-id=dev_v2b_toolbar_count]"))
        if shot: pg.screenshot(path=f"{shot}/2-redraw-four-points.png")
        pg.get_by_role("button", name="完成寫入").first.click(); pg.wait_for_timeout(400)
        print(" note",cnt("[data-ui-id=dev_v2b_toolbar_note]"))
        print(" line",cnt("[data-ui-id=dev_v2b_toolbar_count]"))
        st=pg.evaluate("()=>localStorage.getItem('mogong.calibrator.v1')")
        sel=pg.evaluate("()=>document.querySelector('[data-ui-id=dev_v2b_draw_toolbar] select').value")
        d=json.loads(st) if st else {}
        pt=[len(z['polygon']) for z in d.get('zones',[]) if z['id']==sel]
        print(" stored points",pt)
        if shot: pg.screenshot(path=f"{shot}/3-write.png")
        pg.reload(wait_until="networkidle"); pg.wait_for_timeout(1500)
        pg.get_by_role("button", name="校準").first.click(); pg.wait_for_timeout(700)
        print(" reload written",cnt("[data-ui-id=dev_v2b_draft_count]"))
        st2=json.loads(pg.evaluate("()=>localStorage.getItem('mogong.calibrator.v1')"))
        print(" reload stored points",[len(z['polygon']) for z in st2['zones'] if z['id']==sel],"errs",errs[:3])
        if shot: pg.screenshot(path=f"{shot}/4-reload.png")
        b.close()
os.makedirs("/tmp/tx11/docs/evidence/FIX-CALIBRATOR-E2E",exist_ok=True)
run(1512,982,shot="/tmp/tx11/docs/evidence/FIX-CALIBRATOR-E2E")
for w,h in [(1280,800),(1024,768),(1366,768)]:
    try: run(w,h)
    except Exception as e: print(w,h,"FAIL",repr(e)[:150])
