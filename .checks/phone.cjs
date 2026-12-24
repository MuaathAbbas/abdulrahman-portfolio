// Strict phone check of the site: node .checks/phone.cjs   (needs playwright; axe-core or AXE=path/to/axe.min.js; OUT=folder for the pictures)
// It serves the site with a stand-in for the platform's public API and tries twelve screens, large text, the menu, the form and a slow line.
// Hidden folders are left out when the site is uploaded, so this never reaches a visitor.
const { chromium } = require("playwright"), http = require("http"), fs = require("fs"), path = require("path");
const ROOT = path.join(__dirname, ".."), OUT = process.env.OUT || fs.mkdtempSync(path.join(require("os").tmpdir(), "site-check-"));
const types = { ".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "text/javascript", ".svg": "image/svg+xml", ".jpg": "image/jpeg", ".png": "image/png", ".woff2": "font/woff2", ".webp": "image/webp" };
let mode = "full", got = [];
const card = { slug: "office", name: "x", whatsApp: "967700000000", profile: { contactPhone: "0700 000 000", governorate: "YE-AD", city: "المدينة", address: "شارع الاختبار", hours: "السبت إلى الخميس، ٨ صباحاً إلى ٤ عصراً" }, place: { nameAr: "المدينة", governorateNameAr: "المحافظة" }, theme: { announcement: { title: "اليوم العالمي للمحاسبة", body: "كل عام وأنتم بخير" } } };
const server = http.createServer((q, r) => {
  const url = new URL(q.url, "http://x"), json = (s, b) => { r.writeHead(s, { "Content-Type": "application/json" }); r.end(b === undefined ? "" : JSON.stringify(b)); };
  if (url.pathname.startsWith("/api/")) {
    if (mode === "none") return json(404);
    if (url.pathname === "/api/v1/site") return json(200, { storeSlug: "office" });
    if (url.pathname === "/api/v1/s/office") return json(200, mode === "bare" ? { slug: "office", name: "x" } : card);
    let body = ""; q.on("data", (d) => body += d); q.on("end", () => { got.push({ key: q.headers["idempotency-key"], body: JSON.parse(body) });
      if (mode === "busy") return json(429); if (mode === "bad") return json(400, "EN: The phone is not right. AR: رقم الجوال غير صحيح."); json(200, { reference: "A1B2C3" }); });
    return;
  }
  const file = path.join(ROOT, decodeURIComponent(url.pathname === "/" ? "/index.html" : url.pathname));
  if (!fs.existsSync(file)) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { "Content-Type": types[path.extname(file)] || "text/plain" }); fs.createReadStream(file).pipe(r);
});
const set = (next) => { mode = next; };

const axe = fs.readFileSync(process.env.AXE || require.resolve("axe-core/axe.min.js"), "utf8");
let bad = 0; const check = (ok, name, more = "") => { if (!ok) bad++; console.log(ok ? "PASS" : "FAIL", name, ok ? "" : more); };
const URL0 = "http://127.0.0.1:4555/";
const measure = () => {
  const seen = (e) => { const b = e.getBoundingClientRect(), s = getComputedStyle(e); return b.width > 1 && b.height > 1 && s.visibility !== "hidden" && !e.closest(".trap,.skip"); };
  const problems = [];
  const wide = document.documentElement.scrollWidth - innerWidth; if (wide > 0) problems.push(`sideways ${wide}`);
  for (const e of document.querySelectorAll("a,button,summary,input:not([type=radio]),textarea,.choices label")) if (seen(e)) { const b = e.getBoundingClientRect(); if (b.height < 44 || b.width < 44) problems.push(`small ${e.tagName} ${e.textContent.trim().slice(0, 20)} ${b.width | 0}x${b.height | 0}`); }
  for (const e of document.querySelectorAll("input:not([type=radio]),textarea")) if (seen(e) && parseFloat(getComputedStyle(e).fontSize) < 16) problems.push("input zoom " + e.id);
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (walk.nextNode()) { const p = walk.currentNode.parentElement; if (!walk.currentNode.nodeValue.trim() || !seen(p) || p.closest("script,style,noscript")) continue;
    if (parseFloat(getComputedStyle(p).fontSize) < 14) problems.push(`tiny text ${walk.currentNode.nodeValue.trim().slice(0, 20)}`);
    const r = document.createRange(); r.selectNodeContents(walk.currentNode); for (const b of r.getClientRects()) if (b.width > 1 && (b.left < -0.5 || b.right > innerWidth + 0.5)) problems.push(`cut text ${walk.currentNode.nodeValue.trim().slice(0, 20)}`); }
  return [...new Set(problems)];
};
(async () => {
  await new Promise((ok) => server.listen(4555, ok));
  const browser = await chromium.launch();
  const open = async (w, h, more = {}) => { const page = await (await browser.newContext({ locale: "ar", viewport: { width: w, height: h }, isMobile: w < 1000, hasTouch: w < 1000, reducedMotion: "reduce", ...more })).newPage(); page.errors = []; page.on("pageerror", (e) => page.errors.push(e.message)); return page; };
  const go = async (page) => { await page.goto(URL0); await page.waitForLoadState("networkidle"); };

  await Promise.all([[320, 568], [344, 882], [360, 640], [375, 667], [390, 844], [412, 915], [430, 932], [600, 960], [844, 390], [768, 1024], [1024, 768], [1440, 900]].map(async ([w, h]) => {
    const page = await open(w, h); await go(page);
    await page.evaluate(() => document.querySelectorAll("details").forEach((d) => { d.open = true; }));
    const p = await page.evaluate(measure); check(!p.length && !page.errors.length, `${w}x${h}: nothing sideways, small, tiny or cut`, [...p, ...page.errors].join(" | "));
    if (w < 960) { await page.locator("#menuButton").click(); const m = await page.evaluate(measure); check(!m.length, `${w}x${h}: menu`, m.join(" | ")); }
    await page.context().close();
  }));

  { // text twice as large, as people with weak sight set it
    const page = await open(360, 740); const cdp = await page.context().newCDPSession(page); await cdp.send("Page.setFontSizes", { fontSizes: { standard: 32 } }); await go(page); check(await page.evaluate(() => getComputedStyle(document.documentElement).fontSize) === "32px", "the larger text is on"); await page.evaluate(() => document.querySelectorAll("details").forEach((d) => { d.open = true; }));
    const p = (await page.evaluate(measure)); check(!p.length, "360: text at 200%", p.join(" | ")); await page.screenshot({ path: `${OUT}/zoom.png` }); await page.context().close();
  }
  { // accessibility rules, with the menu closed, then open, then a refused form
    const page = await open(390, 844); await go(page); await page.evaluate(axe);
    await page.evaluate(() => document.querySelectorAll("details").forEach((d) => { d.open = true; }));
    const run = async (name) => { const r = await page.evaluate(() => axe.run(document, { resultTypes: ["violations"] })); check(!r.violations.length, `axe: ${name}`, r.violations.map((v) => `${v.id}: ${v.nodes.slice(0, 3).map((n) => n.target).join(", ")} ${v.nodes[0].any[0]?.message ?? ""}`).join(" | ")); };
    await run("page"); await page.locator("#menuButton").click(); await run("menu"); 
    check(await page.evaluate(() => document.activeElement.closest("dialog") !== null), "menu takes the focus");
    await page.evaluate(() => scrollTo(0, 500)); await page.screenshot({ path: `${OUT}/menu.png` });
    await page.keyboard.press("Escape"); check(await page.evaluate(() => !document.querySelector("dialog").open && document.activeElement.id === "menuButton"), "Escape closes it and the focus returns");
    for (const id of ["about", "services", "why", "values", "contact"]) { await page.locator("#menuButton").click(); await page.locator(`#menu a[href="#${id}"]`).click(); await page.waitForTimeout(150);
      const top = await page.evaluate((id) => document.querySelector(`#${id} h2`).getBoundingClientRect().top - document.querySelector(".top").getBoundingClientRect().bottom, id); check(top >= 0 && top < 400, `menu leads to ${id}, its title clear of the header`, String(top)); }
    await page.locator("#send").click(); check(await page.evaluate(() => document.activeElement.id === "name"), "an empty form leads to the first missing field"); await run("a refused form"); await page.screenshot({ path: `${OUT}/errors.png` }); await page.context().close();
  }
  { // the bar under the thumb
    const page = await open(390, 844); await go(page); const away = () => page.locator("#bar").evaluate((b) => b.classList.contains("away"));
    check(await away(), "bar waits while the first button is in view"); await page.evaluate(() => document.getElementById("services").scrollIntoView()); await page.waitForTimeout(200); check(!(await away()), "bar shows after it");
    await page.screenshot({ path: `${OUT}/services.png` });
    await page.locator("details summary").nth(1).tap(); await page.locator('[data-service="المراجعة والتدقيق"]').tap(); await page.waitForTimeout(200);
    check(await page.locator('input[value="المراجعة والتدقيق"]').isChecked(), "asking about a service chooses it in the form"); await page.locator("#name").scrollIntoViewIfNeeded(); await page.waitForTimeout(200); check(await away(), "bar leaves the form alone");
    const hrefs = await page.locator("#bar a").evaluateAll((a) => a.map((x) => x.getAttribute("href"))); check(hrefs.join() === "tel:0700000000,https://wa.me/967700000000,#contact", "bar calls and chats with the panel's numbers", hrefs.join());
    check((await page.locator('[data-text="place"]').innerText()) === "شارع الاختبار، المدينة، المحافظة", "the address is in words, with no code");
    check((await page.locator("#today").innerText()).includes("اليوم العالمي للمحاسبة"), "the day's greeting shows");
    await page.locator("#name").fill("سالم"); await page.locator("#phone").fill("٠٧٠٠١١١٢٢٢"); await page.locator("#message").fill("أحتاج مراجعة سنوية"); await page.screenshot({ path: `${OUT}/form.png` });
    await page.reload(); check(await page.locator("#message").inputValue() === "أحتاج مراجعة سنوية" && await page.locator('input[value="المراجعة والتدقيق"]').isChecked(), "what was typed survives a reload");
    set("busy"); await page.locator("#send").click(); await page.locator("#failed").waitFor(); check((await page.locator("#failedText").innerText()).includes("رسائل كثيرة"), "too many: said in words"); check(decodeURIComponent(await page.locator("#failed [data-with-message]").getAttribute("href")).includes("أحتاج مراجعة سنوية"), "and offers WhatsApp with the text"); await page.screenshot({ path: `${OUT}/failed.png` });
    set("full"); await page.locator("#send").dblclick(); await page.locator("#sent").waitFor(); check(got.length === 2 && got[0].key === got[1].key && got[0].key.length >= 32, "a second try, tapped twice, is the same request", JSON.stringify(got));
    check(got[1].body.name === "سالم" && got[1].body.subject === "المراجعة والتدقيق" && got[1].body.leaveEmpty === "", "the fields arrive", JSON.stringify(got[1])); check((await page.locator("#sent").innerText()).includes("#A1B2C3"), "the number is shown"); await page.waitForTimeout(200); await page.screenshot({ path: `${OUT}/sent.png` });
    await page.locator("#another").click(); set("bad"); await page.locator("#name").fill("سالم"); await page.locator("#phone").fill("0700111222"); await page.locator("#message").fill("طلب ثانٍ"); await page.locator("#send").click(); await page.locator("#failed").waitFor();
    check((await page.locator("#failedText").innerText()).startsWith("رقم الجوال غير صحيح."), "a refusal is shown in Arabic only", await page.locator("#failedText").innerText()); check(got[2].key !== got[1].key, "a new request has a new key");
    await page.context().setOffline(true); await page.locator("#send").click(); await page.waitForTimeout(400); check((await page.locator("#failedText").innerText()).includes("لا يوجد اتصال"), "offline is said", await page.locator("#failedText").innerText()); await page.context().setOffline(false); set("full"); await page.context().close();
  }
  for (const m of ["bare", "none"]) { set(m); const page = await open(390, 844); await go(page); await page.evaluate(() => document.getElementById("contact").scrollIntoView()); const p = await page.evaluate(measure);
    check(!p.length && !(await page.locator("#ways").isVisible()) && (await page.locator("#bar a:visible, #bar.away").count()) > 0 && !(await page.locator("body").innerText()).includes("أضف"), `${m}: no empty contact line`, p.join());
    if (m === "none") { await page.locator("#name").fill("سالم"); await page.locator("#phone").fill("0700111222"); await page.locator("#message").fill("طلب"); await page.locator("#send").click(); await page.locator("#failed").waitFor(); check(!(await page.locator("#sent").isVisible()), "nothing says sent when it was not"); } await page.context().close(); }
  set("full");
  { const page = await open(390, 844, { javaScriptEnabled: false }); await page.goto(URL0); const text = await page.locator("main").innerText(); check(text.includes("خدمات الشركات والمنشآت") && text.includes("تحسين مستمر") , "whole without scripts"); await page.context().close(); }
  { // a slow phone line: 400 kbit/s, 400 ms
    const page = await open(390, 844); const cdp = await page.context().newCDPSession(page); await cdp.send("Network.enable"); let bytes = 0; cdp.on("Network.loadingFinished", (e) => { bytes += e.encodedDataLength; });
    await cdp.send("Network.emulateNetworkConditions", { offline: false, latency: 400, downloadThroughput: 50000, uploadThroughput: 50000 }); await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
    const begun = Date.now(); await page.goto(URL0, { waitUntil: "load" }); const load = Date.now() - begun; const paint = await page.evaluate(() => new Promise((ok) => new PerformanceObserver((l) => ok({ lcp: Math.round(l.getEntries().at(-1).startTime), fcp: Math.round(performance.getEntriesByName("first-contentful-paint")[0].startTime) })).observe({ type: "largest-contentful-paint", buffered: true })));
    const shift = await page.evaluate(() => new Promise((ok) => { let s = 0; new PerformanceObserver((l) => l.getEntries().forEach((e) => { s += e.value; })).observe({ type: "layout-shift", buffered: true }); setTimeout(() => ok(s), 500); }));
    console.log("slow line:", JSON.stringify({ kb: Math.round(bytes / 1024), load, ...paint, shift: +shift.toFixed(3) })); check(paint.fcp < 3000 && shift < 0.1, "slow line: words within 3 s, page steady"); await page.context().close(); }
  await browser.close(); server.close(); console.log(bad ? `${bad} FAILED` : "ALL PASS", OUT); process.exit(bad ? 1 : 0);
})().catch((e) => { console.log("CRASH", e.message); process.exit(1); });
