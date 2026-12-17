// E2E-Durchlauf gegen den Single-File-Build. `npm run e2e`, Screenshots mit SHOTS=<ordner>.
// ONLY=name1,name2 führt nur diese Checks aus.
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { mkdirSync, readFileSync } from "node:fs";

const URL_ = new URL("./dist/index.html", import.meta.url).href;
const SHOTS = process.env.SHOTS;
const ONLY = process.env.ONLY?.split(",");
if (SHOTS) mkdirSync(SHOTS, { recursive: true });

const browser = await chromium.launch();
let passed = 0, failed = 0;

async function check(name, fn, viewport = { width: 1280, height: 900 }) {
  if (ONLY && !ONLY.includes(name)) return;
  const ctx = await browser.newContext({ viewport });
  ctx.setDefaultTimeout(4000);
  const errors = [];
  ctx.on("page", (p) => {
    p.on("pageerror", (e) => errors.push(e.message));
    p.on("console", (m) => m.type() === "error" && !/fonts\.g|ERR_/.test(m.text()) && errors.push(m.text()));
  });
  try {
    const page = await ctx.newPage();
    await page.goto(URL_);
    await fn(page, ctx);
    assert.deepEqual(errors, [], "Fehler in der Konsole");
    passed++;
    console.log(`ok   ${name}`);
  } catch (e) {
    failed++;
    console.log(`FAIL ${name}: ${e.message.split("\n").slice(0, 4).join(" | ")}`);
  }
  await ctx.close();
}

const shot = async (page, name) => SHOTS && page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true });
const btn = (page, name) => page.getByRole("button", { name });
const body = (page) => page.locator("body").innerText();

async function start(page, { teams = 8, score = 301, names } = {}) {
  await page.getByText("Turnier starten").waitFor();
  for (let i = 8; i < teams; i++) await btn(page, "Ein Team mehr").click();
  for (let i = 8; i > teams; i--) await btn(page, "Ein Team weniger").click();
  if (names) for (let i = 0; i < teams; i++) await page.getByLabel(`Team ${i + 1} Name`).fill(names(i));
  await btn(page, String(score)).click();
  await btn(page, "Turnier starten").click();
}

const openMatches = (page) => page.locator("button:not([disabled])", { hasText: "Spielen" });

async function openNext(page, starter = 0) {
  await openMatches(page).first().click();
  await page.getByText("Wer beginnt?").waitFor();
  await page.locator("button").nth(2 + starter).click(); // [301][501][Team 1][Team 2]
}

async function throwDarts(page, ...darts) {
  for (const d of darts) await btn(page, d).first().click();
  await btn(page, /eintragen/).click();
}
const miss = async (page) => { await btn(page, "Rest Miss").click(); await btn(page, /eintragen/).click(); };
const ton80 = (page) => throwDarts(page, "Triple 20", "Triple 20", "Triple 20");
const finish121 = (page) => throwDarts(page, "Triple 20", "Single 11", "Bullseye");

// Spieler 1 (Anwurf in Leg 1) gewinnt Leg `leg` bei 301, Single und Double Out.
async function winLeg(page, leg) {
  if (leg % 2 === 0) await miss(page);
  await ton80(page);
  await miss(page);
  await finish121(page);
}
async function winMatch(page) {
  await openNext(page);
  for (let leg = 1; leg <= 3; leg++) {
    await winLeg(page, leg);
    if (await page.getByText(/gewinnt/).count()) break;
  }
  await page.getByRole("button", { name: "Zurück", exact: true }).click();
}
async function playAllOpen(page) {
  for (let i = 0; i < 40 && (await openMatches(page).count()); i++) await winMatch(page);
}

const rest = async (page) =>
  (await page.locator('[aria-label*=", Rest:"]').evaluateAll((els) => els.map((e) => Number(e.getAttribute("aria-label").split("Rest: ")[1]))));

// Index der grün umrandeten Spielerkarte
const activeCard = (page) =>
  page.evaluate(() => {
    const probe = document.body.appendChild(document.createElement("i"));
    probe.style.color = "var(--green)";
    const green = getComputedStyle(probe).color;
    probe.remove();
    return [...document.querySelectorAll('[aria-label*=", Rest:"]')].findIndex((e) => getComputedStyle(e).borderTopColor === green);
  });

const saved = (page) => page.evaluate(() => JSON.parse(localStorage.getItem("dart-turnier-v3")));
const tv = async (ctx) => {
  const p = await ctx.newPage();
  await p.setViewportSize({ width: 1920, height: 1080 });
  await p.goto(URL_ + "?tv=overview");
  return p;
};

// ── Turnierläufe ──
await check("8-teams-durchlauf", async (page) => {
  await shot(page, "01-setup");
  await start(page);
  await shot(page, "02-gruppen");
  await playAllOpen(page);
  await btn(page, "Weiter zur KO-Phase").click();
  await playAllOpen(page);
  assert.match(await body(page), /turniersieger/i);
  const gp = await saved(page);
  assert.ok(gp.bracket.rounds.every((r) => r.matches.every((m) => m.winner !== null)), "alle KO-Spiele entschieden");
  await shot(page, "04-bracket");
  await btn(page, "Statistiken").click();
  await shot(page, "07-stats");
});

await check("stats-mit-gruppenphase", async (page) => {
  await start(page, { names: (i) => `Mannschaft${i}` });
  await playAllOpen(page);
  await btn(page, "Weiter zur KO-Phase").click();
  await btn(page, "Statistiken").click();
  const text = await body(page);
  for (let i = 0; i < 8; i++) assert.ok(text.includes(`Mannschaft${i}`), `Mannschaft${i} fehlt in den Stats`);
});

await check("12-teams-durchlauf", async (page) => {
  await start(page, { teams: 12 });
  await playAllOpen(page);
  assert.match(await body(page), /turniersieger/i);
});

await check("3-teams-durchlauf", async (page) => {
  await start(page, { teams: 3 });
  await playAllOpen(page);
  assert.match(await body(page), /turniersieger/i);
});

await check("8-teams-ohne-platz-3", async (page) => {
  await page.getByText("Turnier starten").waitFor();
  await btn(page, "Spiel um Platz 3").click();
  await start(page);
  await playAllOpen(page);
  await btn(page, "Weiter zur KO-Phase").click();
  assert.ok(!(await saved(page)).bracket.rounds.some((r) => r.name === "Platz 3"));
});

await check("enter-auf-fokussiertem-button", async (page) => {
  await start(page);
  await openNext(page);
  await page.keyboard.press("Tab"); // Tastaturmodus
  await page.getByRole("button", { name: "Zurück", exact: true }).focus();
  await page.keyboard.press("Enter");
  await page.getByText("Weiter zur KO-Phase").or(page.getByText("Erst alle Gruppenspiele beenden")).waitFor({ timeout: 3000 });
});

await check("gruppen-leg-gesperrt-nach-ko-start", async (page) => {
  await start(page);
  await playAllOpen(page);
  await btn(page, "Weiter zur KO-Phase").click();
  await page.goBack(); // letztes Gruppenspiel aus der History
  for (let i = 0; i < 3 && !(await btn(page, /Leg zurück/).count()); i++) await page.goBack();
  assert.ok(await btn(page, /Leg zurück/).isDisabled(), "Leg zurück muss gesperrt sein");
});

await check("tv-folgt-reset", async (page, ctx) => {
  await start(page);
  const screen = await tv(ctx);
  await screen.getByText("Gruppenphase").waitFor();
  await btn(page, "Turnier zurücksetzen").click();
  await btn(page, "Zurücksetzen").last().click();
  await screen.getByText("Turnier starten").waitFor({ timeout: 3000 });
});

await check("enter-traegt-nach-mausklick-ein", async (page) => {
  await start(page);
  await openNext(page);
  await btn(page, "Triple 20").click();
  await page.keyboard.press("Enter");
  assert.deepEqual(await rest(page), [241, 301]);
});

const setDart = async (page, slot, multi, field) => {
  const dlg = page.getByRole("dialog");
  await dlg.getByRole("button", { name: new RegExp(`^Dart ${slot} `) }).click();
  await dlg.getByRole("button", { name: multi, exact: true }).click();
  await dlg.getByRole("button", { name: field, exact: true }).click();
};

await check("fruehere-aufnahme-korrigieren-mit-log", async (page) => {
  await start(page);
  await openNext(page);
  await ton80(page);       // P1 → 121
  await miss(page);        // P2
  await page.getByRole("tab", { name: "Verlauf" }).click();
  await btn(page, /Aufnahme korrigieren: T20 T20 T20/).click();
  await setDart(page, 3, "Single", "Feld 1"); // T20 T20 S1 = 121
  await page.getByRole("dialog").getByRole("button", { name: "Speichern" }).click();
  await page.getByRole("tab", { name: "Darts" }).click();
  assert.deepEqual(await rest(page), [180, 301]);
  await page.getByRole("tab", { name: "Verlauf" }).click();
  assert.match(await body(page), /Aufnahme 1: T20 T20 T20 → T20 T20 S1/);
  await page.reload();
  await openMatches(page).first().click();
  await page.getByRole("tab", { name: "Verlauf" }).click();
  assert.match(await body(page), /Aufnahme 1: T20 T20 T20 → T20 T20 S1/, "Log muss das Neuladen überleben");
}, { width: 390, height: 844 });

await check("felder-von-1-oben-links-spaltenweise", async (page) => {
  await start(page);
  await openNext(page);
  const box = (n) => page.getByRole("button", { name: `Single ${n}`, exact: true }).boundingBox();
  const [b1, b2, b10, b11, b20] = await Promise.all([1, 2, 10, 11, 20].map(box));
  assert.ok(b2.y > b1.y && Math.abs(b2.x - b1.x) < 2, "2 liegt unter 1");
  assert.ok(b10.y > b2.y && Math.abs(b10.x - b1.x) < 2, "10 ist unten in der linken Spalte");
  assert.ok(b11.x > b1.x && Math.abs(b11.y - b1.y) < 2, "11 steht oben in der rechten Spalte");
  assert.ok(b20.y > b11.y && b20.x > b1.x, "20 ist unten rechts");
}, { width: 390, height: 844 });

await check("geworfenen-dart-antippen-ersetzt-ihn", async (page) => {
  await start(page);
  await openNext(page);
  await btn(page, "Triple 20").click();
  await btn(page, "Triple 19").click();
  await btn(page, "Single 5").click();
  await btn(page, /Dart 2 .* ändern/).click();
  await page.getByRole("button", { name: "Single 1", exact: true }).click();
  assert.match(await body(page), /T20/);
  assert.match(await body(page), /S1/);
  assert.doesNotMatch(await body(page), /T19/);
  await btn(page, /eintragen/).click();
  assert.deepEqual(await rest(page), [301 - 60 - 1 - 5, 301]);
}, { width: 390, height: 844 });

await check("korrektur-mit-konflikt-wird-abgelehnt", async (page) => {
  await start(page);
  await openNext(page);
  await ton80(page); await miss(page); await finish121(page); // P1 gewinnt Leg 1
  await page.getByRole("tab", { name: "Verlauf" }).click();
  await btn(page, /Aufnahme korrigieren: T20 T20 T20/).last().click();
  await setDart(page, 3, "Single", "Feld 1");
  await page.getByRole("dialog").getByRole("button", { name: "Speichern" }).click();
  await page.getByRole("dialog").getByText(/spätere Würfe ungültig/).waitFor();
  assert.deepEqual((await saved(page)).groupPhase.order[0].game.legs, [1, 0]);
}, { width: 390, height: 844 });

await check("undo-aufnahme-steht-im-log", async (page) => {
  await start(page);
  await openNext(page);
  await ton80(page);
  await btn(page, "Letzte Aufnahme zurücknehmen").click();
  await page.getByRole("tab", { name: "Verlauf" }).click();
  assert.match(await body(page), /Aufnahme zurückgenommen/);
}, { width: 390, height: 844 });

// ── Scoring ──
await check("bust", async (page) => {
  await start(page);
  await openNext(page);
  await ton80(page); await miss(page);
  await ton80(page); // 121 - 180 → Bust
  assert.deepEqual(await rest(page), [121, 301]);
  assert.equal(await activeCard(page), 1);
}, { width: 390, height: 844 });

await check("undo-dart", async (page) => {
  await start(page);
  await openNext(page);
  await btn(page, "Triple 20").click();
  await btn(page, "Single 1").first().click();
  await btn(page, "Letzten Dart entfernen").click();
  await btn(page, "60 eintragen").click();
  assert.deepEqual(await rest(page), [241, 301]);
  await shot(page, "03-scoring");
}, { width: 390, height: 844 });

await check("undo-aufnahme", async (page) => {
  await start(page);
  await openNext(page);
  await ton80(page);
  await btn(page, "Letzte Aufnahme zurücknehmen").click();
  assert.deepEqual(await rest(page), [301, 301]);
  await btn(page, "180 eintragen").click();
  assert.deepEqual(await rest(page), [121, 301]);
});

await check("undo-leg", async (page) => {
  await start(page);
  await openNext(page);
  await winLeg(page, 1);
  await btn(page, "Letztes Leg zurücknehmen").click();
  assert.deepEqual((await saved(page)).groupPhase.group1[0].game.legs, [0, 0]);
});

await check("undo-nach-matchende-raeumt-finale", async (page) => {
  await start(page, { teams: 4 });
  await openNext(page);
  await winLeg(page, 1); await winLeg(page, 2);
  await btn(page, /Leg zurück/).click();
  const b = (await saved(page)).bracket;
  assert.equal(b.rounds[0].matches[0].winner, null);
  assert.equal(b.rounds[1].matches[0].t1, null);
});

await check("anwurf", async (page) => {
  await start(page);
  await openNext(page, 1);
  assert.equal(await activeCard(page), 1);
  await btn(page, "Anwurf ändern").click();
  await page.locator("button").nth(2).click();
  assert.equal(await activeCard(page), 0);
});

await check("301-501", async (page) => {
  await start(page);
  await openMatches(page).first().click();
  await btn(page, "501").click();
  await page.locator("button").nth(2).click();
  assert.deepEqual(await rest(page), [501, 501]);
});

await check("wer-ist-dran-nach-wiederoeffnen", async (page) => {
  await start(page);
  await openNext(page);
  await ton80(page);
  await page.reload();
  await openMatches(page).first().click();
  assert.deepEqual(await rest(page), [121, 301]);
  assert.equal(await activeCard(page), 1, "Spieler 2 muss markiert sein");
});

// ── TV ──
await check("tv-folgt-scorer", async (page, ctx) => {
  await start(page);
  const screen = await tv(ctx);
  await screen.getByText("Gruppenphase").waitFor();
  await shot(screen, "06-tv-uebersicht");
  await openNext(page);
  await ton80(page);
  await screen.getByLabel("Rest: 121").waitFor();
  await shot(screen, "05-tv-match");
});

await check("tv-vor-start", async (page, ctx) => {
  const screen = await tv(ctx);
  await screen.getByText("Turnier starten").waitFor();
  await start(page);
  await screen.getByText("Gruppenphase").waitFor();
});

await check("tv-kein-falscher-popup-hinweis", async (page, ctx) => {
  await start(page);
  const [popup] = await Promise.all([ctx.waitForEvent("page"), btn(page, "TV-Übersicht öffnen").click()]);
  await popup.getByText("Gruppenphase").waitFor();
  assert.doesNotMatch(await body(page), /blockiert/);
});

// ── Verwaltung ──
await check("sounds-speichern", async (page) => {
  await start(page, { teams: 4 });
  await btn(page, "Sounds konfigurieren").click();
  await page.locator("#snd-bust").fill("https://example.invalid/bust.mp3");
  await btn(page, "Speichern").click();
  await page.reload();
  await btn(page, "Sounds konfigurieren").click();
  assert.equal(await page.locator("#snd-bust").inputValue(), "https://example.invalid/bust.mp3");
});

await check("reset", async (page) => {
  await start(page);
  await btn(page, "Turnier zurücksetzen").click();
  await page.getByRole("button", { name: "Zurücksetzen", exact: true }).click();
  await page.getByText("Turnier starten").waitFor();
  await page.reload();
  await page.getByText("Turnier starten").waitFor();
});

await check("browser-zurueck-nach-reset", async (page) => {
  await start(page);
  await btn(page, "Turnier zurücksetzen").click();
  await page.getByRole("button", { name: "Zurücksetzen", exact: true }).click();
  await page.goBack();
  await page.waitForTimeout(200);
  await page.getByText("Turnier starten").waitFor();
});

await check("theme", async (page) => {
  await btn(page, "Zu Hellmodus wechseln").click();
  await page.reload();
  await btn(page, "Zu Dunkelmodus wechseln").waitFor();
});

await check("lange-namen", async (page) => {
  await start(page, { names: (i) => `Die unglaublich langen Pfeilewerfer ${i}` });
  const fits = () => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);
  assert.ok(await fits(), "Gruppenübersicht scrollt horizontal");
  await openNext(page);
  assert.ok(await fits(), "Scoring scrollt horizontal");
}, { width: 390, height: 844 });

await check("browser-zurueck-laesst-turnier-stehen", async (page) => {
  await start(page);
  await page.goBack();
  await page.waitForTimeout(200);
  assert.equal(await page.getByText("Turnier starten").count(), 0, "Setup würde das Turnier überschreiben");
});

await check("browser-zurueck-nach-ko-start", async (page) => {
  await start(page);
  await playAllOpen(page);
  await btn(page, "Weiter zur KO-Phase").click();
  await winMatch(page);
  await page.goBack(); await page.goBack(); await page.goBack(); await page.goBack();
  await page.waitForTimeout(200);
  assert.equal(await page.getByText("Weiter zur KO-Phase").count(), 0, "KO-Stand könnte überschrieben werden");
});

// ── Bekannte Fehler ──
await check("leg-dots-gruppe", async (page, ctx) => {
  await start(page);
  const screen = await tv(ctx);
  await openNext(page);
  await ton80(page);
  assert.equal(await page.getByTestId("leg-dot").count(), 4);
  await screen.getByLabel("Rest: 121").waitFor();
  assert.equal(await screen.getByTestId("leg-dot").count(), 4);
});

await check("leg-dots-finale", async (page, ctx) => {
  await start(page); // Best of 5 gibt es nur nach der Gruppenphase
  await playAllOpen(page);
  await btn(page, "Weiter zur KO-Phase").click();
  await winMatch(page); await winMatch(page); // beide Halbfinals
  const screen = await tv(ctx);
  await openNext(page); // erstes offenes Spiel = Finale
  await ton80(page);
  assert.equal(await page.getByTestId("leg-dot").count(), 6);
  await screen.getByLabel("Rest: 121").waitFor();
  assert.equal(await screen.getByTestId("leg-dot").count(), 6);
});

// Quelltext-Check: die Übersicht springt bei laufendem Spiel sofort ins Match, die Karte ist so nie sichtbar.
await check("keine-saetze", async () => {
  assert.doesNotMatch(readFileSync(new URL("../dart-turnier.jsx", import.meta.url), "utf8"), />Sätze /);
});

await check("regeln-gruppen", async (page, ctx) => {
  await start(page);
  const screen = await tv(ctx);
  await btn(screen, "Regeln anzeigen").click();
  const text = await screen.getByRole("dialog").innerText();
  assert.match(text, /Gruppenphase/);
  assert.match(text, /Halbfinale/);
  assert.doesNotMatch(text, /einmal verloren bedeutet raus/);
});

await check("hilfe", async (page) => {
  await start(page);
  await btn(page, "Hilfe anzeigen").click();
  const text = await page.getByRole("dialog").innerText();
  assert.match(text, /Wurf — /);
  assert.match(text, /Leg — /);
  assert.doesNotMatch(text, /↩L/);
});

// ── Optik ──
// Besucht alle Ansichten und ruft `look(seite, name)` auf.
async function tour(page, ctx, look) {
  await look(page, "setup");
  await start(page);
  await look(page, "gruppen");
  await btn(page, "Hilfe anzeigen").click(); await look(page, "hilfe"); await page.keyboard.press("Escape");
  await btn(page, "Turnier zurücksetzen").click(); await look(page, "reset"); await page.keyboard.press("Escape");
  const screen = await tv(ctx);
  await screen.getByText("Gruppenphase").waitFor();
  await look(screen, "tv-gruppen");
  await btn(screen, "Regeln anzeigen").click(); await look(screen, "regeln"); await screen.keyboard.press("Escape");
  await openMatches(page).first().click(); await look(page, "anwurf");
  await page.locator("button").nth(2).click();
  await ton80(page); await look(page, "scoring");
  await screen.getByLabel("Rest: 121").waitFor(); await look(screen, "tv-match");
  await page.getByRole("tab", { name: "Verlauf" }).click(); await look(page, "verlauf");
  await page.getByRole("tab", { name: "Darts" }).click();
  await miss(page); await finish121(page); await winLeg(page, 2);
  await look(page, "sieger");
  await screen.getByText(/gewinnt/).waitFor(); await look(screen, "tv-sieger");
  await page.getByRole("button", { name: "Zurück", exact: true }).click();
  await playAllOpen(page);
  await btn(page, "Weiter zur KO-Phase").click(); await look(page, "bracket");
  await btn(page, "Statistiken").click(); await look(page, "stats");
  await page.goBack();
  await btn(page, "Sounds konfigurieren").click(); await look(page, "sounds");
}

await check("kein-emoji", async (page, ctx) => {
  const bad = [];
  await tour(page, ctx, async (p, name) => {
    const m = (await body(p)).match(/[\p{Extended_Pictographic}↩↺▶✓✕←]/gu);
    if (m) bad.push(`${name}:${[...new Set(m)].join("")}`);
  });
  assert.deepEqual(bad, []);
});

await check("schrift-min", async (page, ctx) => {
  const bad = [];
  await tour(page, ctx, async (p, name) => {
    const small = await p.evaluate(() =>
      [...document.querySelectorAll("body *")].filter((e) =>
        e.checkVisibility() && [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) &&
        parseFloat(getComputedStyle(e).fontSize) < 11).map((e) => e.textContent.trim().slice(0, 12)));
    if (small.length) bad.push(`${name}:${small.length}x ${small[0]}`);
  });
  assert.deepEqual(bad, []);
});

await check("eintragen-sichtbar", async (page) => {
  await start(page);
  await openNext(page);
  // jeder Eingabe-Button muss ohne Scrollen sichtbar und nicht verdeckt sein
  const hidden = await page.evaluate(() =>
    [...document.querySelectorAll("#scoring-tabpanel button")].filter((b) => {
      const r = b.getBoundingClientRect();
      const hit = document.elementFromPoint(r.left + r.width / 2, r.bottom - 4);
      return r.bottom > innerHeight || !b.contains(hit);
    }).map((b) => b.textContent));
  assert.deepEqual(hidden, []);
}, { width: 390, height: 844 });

await check("tv-passt", async (page, ctx) => {
  const bad = [];
  const screen = await ctx.newPage();
  await screen.goto(URL_ + "?tv=overview");
  const fits = async (name) => {
    for (const size of [{ width: 1920, height: 1080 }, { width: 1280, height: 720 }]) {
      await screen.setViewportSize(size);
      await screen.waitForTimeout(500);
      const d = await screen.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.scrollHeight]);
      if (d[0] > size.width || d[1] > size.height) bad.push(`${name}@${size.width}: ${d.join("x")}`);
    }
  };
  await start(page, { names: (i) => `Die langen Pfeilewerfer ${i}` });
  await screen.getByText("Gruppenphase").waitFor();
  await fits("gruppen");
  await openNext(page);
  await ton80(page);
  await screen.getByLabel("Rest: 121").waitFor();
  await fits("match");
  await shot(screen, "05b-tv-match-720");
  await miss(page); await finish121(page); await winLeg(page, 2);
  await screen.getByText(/gewinnt/).waitFor();
  await fits("sieger");
  assert.match(await body(screen), /2 : 0/, "Sieger-Einblendung zeigt den Legstand");
  await shot(screen, "08-tv-sieger");
  await page.getByRole("button", { name: "Zurück", exact: true }).click();
  await playAllOpen(page);
  await btn(page, "Weiter zur KO-Phase").click();
  await screen.getByText("Halbfinale").first().waitFor({ timeout: 8000 });
  await fits("bracket");
  await shot(screen, "09-tv-bracket");
  assert.deepEqual(bad, []);
});

await check("leerer-platz-nicht-als-sieger", async (page, ctx) => {
  await start(page, { teams: 4 });
  const screen = await tv(ctx);
  await screen.getByText("Halbfinale").first().waitFor();
  for (const p of [page, screen]) {
    const green = await p.evaluate(() => {
      const probe = document.body.appendChild(document.createElement("i"));
      probe.style.color = "var(--green)";
      const g = getComputedStyle(probe).color;
      probe.remove();
      return [...document.querySelectorAll("span")].filter((e) => e.textContent === "—" && getComputedStyle(e).color === g).length;
    });
    assert.equal(green, 0);
  }
});

// ── Review-Funde ──
const fitsWidth = (p) => p.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);

await check("bracket-passt-mobil", async (page) => {
  await start(page, { teams: 4 });
  assert.ok(await fitsWidth(page), "Bracket scrollt horizontal");
}, { width: 390, height: 844 });

await check("halbfinale-gesperrt-nach-finalstart", async (page) => {
  await start(page, { teams: 4 });
  await playAllOpen(page);
  const before = (await saved(page)).bracket;
  await page.locator("button", { hasText: before.teams[before.rounds[0].matches[0].t1] }).first().click();
  const undo = btn(page, /Leg zurück/);
  assert.ok(await undo.isDisabled(), "Leg zurück muss gesperrt sein");
  assert.match(await body(page), /Gesperrt/);
});

await check("tv-12-teams-passt", async (page, ctx) => {
  await start(page, { teams: 12 });
  const screen = await tv(ctx);
  await screen.setViewportSize({ width: 1280, height: 720 });
  await screen.getByText("Achtelfinale").waitFor();
  const h = await screen.evaluate(() => document.documentElement.scrollHeight);
  assert.ok(h <= 720, `Höhe ${h}`);
});

await check("tv-sieger-nicht-verdeckt", async (page, ctx) => {
  await start(page, { teams: 4, names: (i) => `Pfeilewerfer ${i}` });
  await playAllOpen(page);
  const screen = await tv(ctx);
  await screen.setViewportSize({ width: 1280, height: 720 });
  const winner = screen.getByText(/ gewinnt$/);
  await winner.waitFor();
  const free = await winner.evaluate((e) => {
    const r = e.getBoundingClientRect();
    return e.contains(document.elementFromPoint(r.right - 4, r.top + r.height / 2));
  });
  assert.ok(free, "Buttons verdecken den Sieger");
});

await check("stats-gleiche-namen", async (page) => {
  await start(page, { teams: 4, names: () => "Zwilling" });
  await playAllOpen(page);
  await btn(page, "Statistiken").click();
  assert.equal((await body(page)).match(/^Zwilling$/gm).length, 5, "4 Teamkarten + Bestes Team");
});

await browser.close();
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
