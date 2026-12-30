const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const http = require("node:http");
const { webcrypto } = require("node:crypto");
const { chromium } = require("playwright");

const root = path.resolve(__dirname, "..");
const source = fs.readFileSync(path.join(root, "shared.js"), "utf8");
const scope = vm.createContext({ URL, TextEncoder, structuredClone, crypto: webcrypto, navigator, console: { warn() {} } });
vm.runInContext(source, scope);
const SFS = scope.SFS;

test("站点规则保留端口，识别默认端口与 IPv6", () => {
  const cases = [
    ["127.0.0.1:3350", "http://127.0.0.1:3350/", true],
    ["127.0.0.1:3350", "http://127.0.0.1:3351/", false],
    ["127.0.0.1:3350", "http://127.0.0.1/", false],
    ["127.0.0.1", "http://127.0.0.1:8080/", true],
    ["http://127.0.0.1:3350/path?q=1", "http://127.0.0.1:3350/", true],
    ["localhost:003350", "http://localhost:3350/", true],
    ["example.com:80", "http://example.com/", true],
    ["https://example.com:443/path", "https://example.com/", true],
    ["https://example.com:443", "http://example.com/", false],
    ["[::1]:3350", "http://[::1]:3350/", true],
    ["[::1]:3350", "http://[::1]:8080/", false],
    ["[0:0:0:0:0:0:0:1]:3350", "http://[::1]:3350/", true],
    ["[::1]", "http://[::1]:8080/", true],
    ["example.com", "https://sub.example.com/", true],
    ["*.example.com", "https://example.com/", true],
    ["example.com", "https://evil-example.com/", false],
    ["example.com", "https://example.com.evil.test/", false],
    ["www.example.com", "https://example.com/", false],
    ["www.example.com", "https://www.example.com/", true],
    ["example.com.", "https://example.com/", true],
    ["例子.测试", "https://xn--fsqu00a.xn--0zwm56d/", true]
  ];
  for (const [domain, url, force] of cases) {
    assert.equal(SFS.siteState([{ domain }], new URL(url)).force, force, domain + " => " + url);
  }
  for (const domain of ["", "example.com:99999", "example.com:abc", "http://u:p@example.com", "ftp://example.com", "::1", "bad host", ":80", "example.com:", "foo*.example.com", "**.example.com", "*", "https://foo*.example.com/path", "foo%2a.example.com", "%2a.example.com"]) {
    assert.equal(SFS.parseDomain(domain), null, domain);
  }
});

test("特殊地址按最近的有效来源匹配，保留来源端口及 blob 自身来源", () => {
  const cases = [
    ["https://own.example.com:8080/path", ["https://parent.example.com"], "https://own.example.com:8080/path"],
    ["about:blank", ["https://parent.example.com:8080/path", "https://top.example.com"], "https://parent.example.com:8080/path"],
    ["about:srcdoc", ["", "null", "https://parent.example.com:8080", "https://top.example.com"], "https://parent.example.com:8080/"],
    ["data:text/html,Text", ["https://parent.example.com:8080/path"], "https://parent.example.com:8080/path"],
    ["blob:https://creator.example.com:8080/id", ["https://parent.example.com"], "https://creator.example.com:8080"],
    ["blob:null/id", ["", "https://parent.example.com:8080"], "https://parent.example.com:8080/"],
    ["about:blank", ["", "null"], "about:blank"]
  ];
  for (const [address, sources, expected] of cases) assert.equal(SFS.sourceAddress(address, ...sources), expected, address);
});

test("更具体的站点规则优先，同等规则维持顺序", () => {
  const rules = [
    { domain: "example.com", action: "off" },
    { domain: "sub.example.com", font: "Arial", autoSpacing: "on" },
    { domain: "sub.example.com:3350", action: "off" }
  ];
  assert.equal(SFS.siteState(rules, "http://sub.example.com:3350").off, true);
  assert.equal(SFS.siteState(rules, "http://sub.example.com:8080").font, "Arial");
  assert.equal(SFS.siteState(rules, "http://example.com:8080").off, true);
  assert.equal(SFS.siteState([{ domain: "example.com", action: "off" }, { domain: "example.com" }], "https://example.com").off, true);
  assert.equal(SFS.ruleOverride(false), "");
  assert.equal(SFS.ruleOverride(true), "on");
  assert.equal(SFS.ruleOverride("off"), "off");
});

test("连字等级兼容旧开关，显式等级优先且站点继承不强制替换", () => {
  assert.equal(SFS.normalizeSettings({ standardLigatures: true }).ligatureLevel, "standard");
  assert.equal(SFS.normalizeSettings({ standardLigatures: false }).ligatureLevel, "native");
  assert.equal(SFS.normalizeSettings({ standardLigatures: true, ligatureLevel: "none" }).ligatureLevel, "none");
  assert.equal(SFS.normalizeSettings({ ligatureLevel: "extended" }).standardLigatures, true);
  assert.equal(SFS.siteLigatureLevel({ standardLigatures: "off" }), "native");
  assert.equal(SFS.siteLigatureLevel({ standardLigatures: "on" }), "standard");
  assert.equal(SFS.siteLigatureLevel({ standardLigatures: "on", ligatureLevel: "" }), "");
  const site = SFS.siteState([{ domain: "example.com", action: "inherit", autoSpacing: "on", ligatureLevel: "none" }], "https://example.com");
  assert.equal(site.force, false);
  assert.equal(site.off, false);
  assert.equal(site.overrides.autoSpacing, "on");
  assert.equal(site.overrides.ligatureLevel, "none");
});

test("默认值一致，损坏的存储项不会导致崩溃", () => {
  const settings = SFS.normalizeSettings({ enabled: "false", targets: [null, 12, "Arial"], siteRules: [null, "bad", { domain: "example.com" }], replacement: "" });
  assert.equal(settings.enabled, true);
  assert.equal(settings.targets.length, 1);
  assert.equal(settings.siteRules.length, 1);
  assert.ok(SFS.DEFAULTS.targets.includes("OpenAI Sans"));
  assert.ok(SFS.DEFAULTS.targets.includes("OpenAI Sans SC"));
  assert.equal(SFS.DEFAULT_CUSTOM_CSS.trim(), fs.readFileSync(path.join(root, "apple-ui-mix.css"), "utf8").replace(/\r\n/g, "\n").trim());
});

test("旧版 CSS 读取兼容，缺块与无效键不会静默拼接", () => {
  assert.equal(SFS.assembleCustomCSS({ customCSS: "" }), "");
  assert.equal(SFS.assembleCustomCSS({ "customCSS#1": "b", "customCSS#0": "a", "customCSS#junk": "wrong" }), "ab");
  assert.equal(SFS.assembleCustomCSS({ "customCSS#0": "a", "customCSS#2": "c" }), null);
  assert.equal(SFS.assembleCustomCSS({ "customCSS#0": 1, customCSS: "legacy" }), "legacy");
  assert.equal(SFS.assembleCustomCSS({ customCSSChunks: { id: "test", count: 2 }, "customCSS#test/0": "a" }), null);
});

test("CSS 按实际字节预算分块，空内容保留为空", () => {
  for (const css of ["", "a".repeat(9000), "中文".repeat(4000), "\u0001\\".repeat(6000), "𬎆".repeat(4000)]) {
    const { items, meta } = SFS.chunkCustomCSS(css, "unit");
    assert.equal(SFS.assembleCustomCSS({ ...items, customCSSChunks: meta }), css);
    for (const [key, value] of Object.entries(items)) {
      assert.ok(value.length <= 2500);
      assert.ok(Buffer.byteLength(key + JSON.stringify(value)) <= 7500);
    }
  }
});

test("CSS 发布一次切换引用，失败保留旧内容，清理失败不改变成功结果", async () => {
  let store = { "customCSS#0": "legacy", unrelated: 1 };
  const reads = [];
  const storage = {
    get: async () => structuredClone(store),
    set: async values => { Object.assign(store, values); reads.push(SFS.assembleCustomCSS(store)); },
    remove: async keys => { keys.forEach(key => delete store[key]); reads.push(SFS.assembleCustomCSS(store)); }
  };
  await SFS.writeSettings(storage, () => ({ enabled: false, customCSS: "new".repeat(3000) }));
  assert.ok(reads.every(css => css === "new".repeat(3000)));
  assert.equal(store.unrelated, 1);
  assert.equal(store["customCSS#0"], undefined);
  const before = JSON.stringify(store);
  storage.set = async () => { throw Error("quota"); };
  await assert.rejects(SFS.writeSettings(storage, () => ({ enabled: true, customCSS: "" })), /quota/);
  assert.equal(JSON.stringify(store), before);
  storage.set = async values => Object.assign(store, values);
  storage.remove = async () => { throw Error("cleanup"); };
  await SFS.writeSettings(storage, () => ({ customCSS: "" }));
  assert.equal(SFS.assembleCustomCSS(store), "");
});

test("本站 CSS 分块与引用一次发布，显式空内容不继承，失败与删除正确处理", async () => {
  let store = { customCSS: "global-old", "siteCSS#old/0": "site-old" };
  const reads = [];
  const storage = {
    get: async () => structuredClone(store),
    set: async values => { Object.assign(store, values); reads.push(SFS.normalizeSettings(store)); },
    remove: async keys => keys.forEach(key => delete store[key])
  };
  const css = "/*中文𬎆*/".repeat(1400);
  await SFS.writeSettings(storage, () => ({ siteRules: [
    { domain: "example.com", action: "inherit", customCSSMode: "site", customCSS: css },
    { domain: "empty.example.com", customCSSMode: "site", customCSS: "" },
    { domain: "global.example.com" }
  ], customCSS: "global-new" }));
  assert.equal(reads[0].siteRules[0].customCSS, css);
  assert.equal(SFS.normalizeSettings(store).siteRules[1].customCSS, "");
  assert.equal(SFS.siteState(SFS.normalizeSettings(store).siteRules, "https://empty.example.com").customCSS, "");
  assert.equal(SFS.siteState(SFS.normalizeSettings(store).siteRules, "https://global.example.com").customCSS, null);
  assert.ok(!("customCSS" in store.siteRules[0]));
  assert.ok(Buffer.byteLength(JSON.stringify(store.siteRules)) < 7500);
  for (const [key, value] of Object.entries(store).filter(([key]) => key.startsWith("siteCSS#"))) {
    assert.ok(value.length <= 2500);
    assert.ok(Buffer.byteLength(key + JSON.stringify(value)) <= 7500);
  }
  assert.equal(store["siteCSS#old/0"], undefined);
  const before = JSON.stringify(store);
  storage.set = async () => { throw Error("quota"); };
  await assert.rejects(SFS.writeSettings(storage, () => ({ siteRules: [], customCSS: "" })), /quota/);
  assert.equal(JSON.stringify(store), before);
  storage.set = async values => Object.assign(store, values);
  await SFS.writeSettings(storage, () => ({ siteRules: [], customCSS: "global-new" }));
  assert.equal(Object.keys(store).some(key => key.startsWith("siteCSS#")), false);
});

let browser, server, origin;
const fixtures = new Map();
before(async () => {
  server = http.createServer((request, response) => {
    const file = request.url.split("?")[0];
    if (fixtures.has(file)) {
      const fixture = fixtures.get(file);
      response.setHeader("Content-Type", "text/html; charset=utf-8");
      if (fixture.csp) response.setHeader("Content-Security-Policy", fixture.csp);
      response.end(typeof fixture === "string" ? fixture : fixture.html);
      return;
    }
    if (file === "/attribute-font.css") {
      response.setHeader("Content-Type", "text/css");
      response.end('#text{font-family:attr(data-font type(<custom-ident>),Arial)}');
      return;
    }
    if (file === "/slow.css") {
      response.setHeader("Content-Type", "text/css");
      setTimeout(() => response.end(".delayed{font-family:Arial}"), 150);
      return;
    }
    const allowed = ["options.html", "options.css", "options.js", "popup.html", "popup.css", "popup.js", "content.js", "shared.js", "kit/kit.css", "kit/kit.js", "icons/source.svg"];
    const name = file.slice(1);
    if (!allowed.includes(name)) { response.writeHead(404); response.end(); return; }
    response.setHeader("Content-Type", name.endsWith(".svg") ? "image/svg+xml" : name.endsWith(".css") ? "text/css" : name.endsWith(".html") ? "text/html; charset=utf-8" : "text/javascript");
    response.end(fs.readFileSync(path.join(root, name)));
  });
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  origin = "http://127.0.0.1:" + server.address().port;
  browser = await chromium.launch({ headless: true });
});
after(async () => {
  if (browser) await browser.close();
  if (server) await new Promise(resolve => server.close(resolve));
});

async function pageFor(html, stored = {}, options = false, language = "zh-CN", initHook = null) {
  const page = await browser.newPage();
  if (initHook) await page.addInitScript(initHook);
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.addInitScript(({ stored, language }) => {
    window.__store = stored;
    window.__writes = 0;
    window.__setDelay = 0;
    window.__failSet = false;
    const listeners = [];
    const storage = {
      get: async () => structuredClone(window.__store),
      set: async values => {
        window.__writes++;
        if (window.__setDelay) await new Promise(resolve => setTimeout(resolve, window.__setDelay));
        if (window.__failSet) throw Error("quota");
        const changes = {};
        for (const [key, value] of Object.entries(values)) {
          if (JSON.stringify(value) !== JSON.stringify(window.__store[key])) {
            changes[key] = { oldValue: window.__store[key], newValue: value };
          }
        }
        Object.assign(window.__store, values);
        if (Object.keys(changes).length) listeners.forEach(callback => callback(changes, "sync"));
      },
      remove: async keys => {
        const changes = {};
        for (const key of typeof keys === "string" ? [keys] : keys) {
          if (key in window.__store) {
            changes[key] = { oldValue: window.__store[key] };
            delete window.__store[key];
          }
        }
        if (Object.keys(changes).length) listeners.forEach(callback => callback(changes, "sync"));
      }
    };
    window.chrome = { runtime: { sendMessage: async () => null }, storage: { sync: storage, onChanged: { addListener: callback => listeners.push(callback) } }, i18n: { getUILanguage: () => language } };
    window.__change = values => storage.set(values);
  }, { stored, language });
  if (options) await page.goto(origin + "/options.html");
  else {
    const url = "/case-" + fixtures.size;
    fixtures.set(url, "<!doctype html><html><head></head><body>" + html + '<script src="/shared.js"></script><script src="/content.js"></script></body></html>');
    await page.goto(origin + url);
  }
  page.__errors = errors;
  return page;
}

async function family(page, id) {
  return page.locator("#" + id).evaluate(el => getComputedStyle(el).fontFamily);
}
async function selectChoice(page, control, value) {
  await control.click();
  await page.locator('.select-option[data-value="' + value + '"]').click();
}
async function marked(page, id, value = true) {
  await page.waitForFunction(({ id, value }) => document.getElementById(id).hasAttribute("data-sfs-replaced") === value, { id, value });
}
const base = { targets: ["Arial"], replacement: "serif", standardLigatures: true, autoSpacing: true };

test("端口规则在真实内容脚本中只命中指定端口", async () => {
  const port = new URL(origin).port;
  const page = await pageFor('<p id="text" style="font-family: CustomFont">Text</p>', { ...base, siteRules: [{ domain: "127.0.0.1:" + (Number(port) + 1) }] });
  await page.waitForFunction(() => document.documentElement.hasAttribute("data-sfs"));
  assert.equal(await page.locator("#text").getAttribute("data-sfs-replaced"), null);
  await page.evaluate(port => __change({ siteRules: [{ domain: "127.0.0.1:" + port }] }), port);
  await marked(page, "text");
  assert.equal(await family(page, "text"), "serif");
  assert.deepEqual(page.__errors, []);
  await page.close();
});

test("代码、图标和 SVG 保护不会被已替换祖先的继承样式破坏", async () => {
  const page = await pageFor('<div id="parent" style="font-family: Arial; font-variant-ligatures:none; text-autospace:no-autospace">Root <span id="child">Child</span><code id="code" style="font-family:inherit">Code</code><i id="icon" class="material-icons" style="font-family:inherit">home</i><svg><text id="svg">SVG</text></svg><span id="design" style="font-family: CustomFont">Design</span></div>', base);
  await marked(page, "parent");
  await marked(page, "child");
  for (const id of ["code", "icon", "svg", "design"]) {
    assert.equal(await page.locator("#" + id).getAttribute("data-sfs-replaced"), null, id);
    assert.notEqual(await family(page, id), "serif", id);
  }
  assert.equal(await page.locator("#code").evaluate(el => getComputedStyle(el).fontVariantLigatures), "none");
  assert.deepEqual(page.__errors, []);
  await page.close();
});

test("数学公式、Emoji、纯符号、乐谱、条形码与音标古文字在强制及普通模式下无条件保护", async () => {
  const html = `
    <div id="parent" style="font-family: Arial">
      正文
      <math><mrow><mi id="mathml-mi">x</mi><mo>+</mo><mn id="mathml-mn">2</mn></mrow></math>
      <span class="katex"><span class="katex-html"><span id="katex-x">x</span></span></span>
      <mjx-container><mjx-math><mjx-mi id="mjx-x">x</mjx-mi></mjx-math></mjx-container>
      <span class="MathJax"><span id="mjx2">y</span></span>
      <div class="MathJax_Display"><span id="mjx2-disp">y2</span></div>
      <div class="MJXc-display"><span id="mjxc-disp">y3</span></div>
      <span class="mjx-chtml"><span id="mjx-chtml-x">y4</span></span>
      <span id="cambria-math" style='font-family: "Cambria Math", serif'>a+b</span>
      <span id="generic-math" style="font-family: math">c+d</span>
      <span id="stix-math" style="font-family: STIXTwoMath-Regular">e+f</span>
      <span id="stix-mjx" style="font-family: STIXMathJax_Main">e2</span>
      <span id="lm-math" style='font-family: "Latin Modern Math"'>g+h</span>
      <span id="katex-font" style="font-family: KaTeX_Main">k</span>
      <span id="mjx-font" style="font-family: MJXZERO">m</span>
      <span id="emoji-generic" style="font-family: emoji">A</span>
      <span id="emoji-apple" style='font-family: "Apple Color Emoji"'>B</span>
      <span id="emoji-ps" style="font-family: NotoColorEmoji">B2</span>
      <span id="wingdings" style="font-family: Wingdings">C</span>
      <span id="opensymbol" style="font-family: OpenSymbol">C2</span>
      <span id="music" style="font-family: Bravura">D</span>
      <span id="barcode" style='font-family: "Libre Barcode 39"'>E</span>
      <span id="ipa" style='font-family: "Doulos SIL"'>F</span>
      <span id="ipa-compact" style='font-family: "Charis SIL Compact"'>F2</span>
      <span id="ancient" style='font-family: "Noto Sans Linear B"'>G</span>
      <span id="babel-ancient" style='font-family: "BabelStone Phags-pa"'>G2</span>
      <span id="shared-cm" style='font-family: "Shared Punctuation Font", "Cambria Math", serif'>x+1</span>
      <span id="cambria-text" style="font-family: Cambria, serif">Cambria Text</span>
      <span id="babel-han" style='font-family: "BabelStone Han"'>汉字</span>
      <span id="body-emoji-fallback" style='font-family: Arial, sans-serif, "Noto Color Emoji"'>Body</span>
      <span id="noto-sc" style='font-family: "Noto Sans SC"'>中文</span>
      <span id="dyn-katex">Dynamic</span>
    </div>
  `;
  const protectedIds = [
    "mathml-mi", "mathml-mn", "katex-x", "mjx-x", "mjx2", "mjx2-disp", "mjxc-disp", "mjx-chtml-x",
    "cambria-math", "generic-math", "stix-math", "stix-mjx", "lm-math", "katex-font", "mjx-font",
    "emoji-generic", "emoji-apple", "emoji-ps", "wingdings", "opensymbol", "music", "barcode",
    "ipa", "ipa-compact", "ancient", "babel-ancient", "shared-cm"
  ];
  const replacedIds = ["cambria-text", "babel-han", "body-emoji-fallback", "noto-sc", "dyn-katex"];
  const page = await pageFor(html, {
    ...base,
    protectCode: false,
    protectIcons: false,
    siteRules: [{ domain: "127.0.0.1", action: "force" }]
  }, false, "zh-CN", () => {
    document.fonts.add(new FontFace("Shared Punctuation Font", 'local("Arial")', { unicodeRange: "U+201C-201D" }));
  });
  for (const id of replacedIds) await marked(page, id);
  for (const id of protectedIds) {
    assert.equal(await page.locator("#" + id).getAttribute("data-sfs-replaced"), null, "强制模式下应保护 " + id);
    assert.notEqual(await family(page, id), "serif", "强制模式下原字体应保留 " + id);
  }
  // 动态切入公式容器类名时应立即撤销替换。
  await page.evaluate(() => { document.getElementById("dyn-katex").className = "katex"; });
  await page.waitForFunction(() => !document.getElementById("dyn-katex").hasAttribute("data-sfs-replaced"));

  // 普通模式下处于已替换祖先内部时仍保留各自原字体。
  await page.evaluate(() => __change({ siteRules: [] }));
  await marked(page, "parent");
  await marked(page, "body-emoji-fallback");
  for (const id of protectedIds) {
    assert.equal(await page.locator("#" + id).getAttribute("data-sfs-replaced"), null, "普通模式下应保护 " + id);
    assert.notEqual(await family(page, id), "serif", "普通模式下不应被祖先覆盖 " + id);
  }
  assert.deepEqual(page.__errors, []);
  await page.close();
});

test("代码编辑器、等宽字体与扩充图标库受对应开关控制", async () => {
  const html = `
    <div id="root">
      <tt id="tt-code">tt</tt>
      <xmp id="xmp-code">xmp</xmp>
      <listing id="listing-code">listing</listing>
      <div class="monaco-editor"><div id="monaco-line">const a = 1;</div></div>
      <div class="cm-editor"><div id="cm-line">let b = 2;</div></div>
      <div class="ace_editor"><div id="ace-line">var c = 3;</div></div>
      <div class="xterm"><span id="xterm-line">$ ls</span></div>
      <span id="mono-generic" style="font-family: monospace">mono</span>
      <span id="ui-mono" style="font-family: ui-monospace, SFMono-Regular">ui-mono</span>
      <span id="consolas" style="font-family: Consolas">consolas</span>
      <span id="courier-prime" style='font-family: "Courier Prime"'>cp</span>
      <span id="roboto-mono-ps" style="font-family: RobotoMono">rm</span>
      <span id="jetbrains" style='font-family: "JetBrains Mono"'>jb</span>
      <textarea id="bare-ta">plain</textarea>
      <span id="g-sym" class="google-symbols">search</span>
      <span id="m-sym" class="material-symbols-outlined">settings</span>
      <span id="iconfont" class="iconfont">a</span>
      <span id="anticon" class="anticon">b</span>
      <span id="codicon" class="codicon">c</span>
      <span id="fluent-font" style='font-family: "Segoe Fluent Icons"'>e</span>
      <span id="mdl2-font" style='font-family: "Segoe MDL2 Assets"'>e2</span>
      <span id="google-sym-font" style='font-family: "Google Symbols"'>home</span>
      <span id="normal-text" style="font-family: Georgia">Normal</span>
      <span id="body-fallback-text" style='font-family: Arial, "Segoe Fluent Icons", "Google Symbols", sans-serif'>Body</span>
      <span id="math-symbols-text" class="math-symbols" style="font-family: Arial">Symbols text</span>
    </div>
  `;
  const codeIds = ["tt-code", "xmp-code", "listing-code", "monaco-line", "cm-line", "ace-line", "xterm-line", "mono-generic", "ui-mono", "consolas", "courier-prime", "roboto-mono-ps", "jetbrains", "bare-ta"];
  const iconIds = ["g-sym", "m-sym", "iconfont", "anticon", "codicon", "fluent-font", "mdl2-font", "google-sym-font"];
  const page = await pageFor(html, {
    ...base,
    protectCode: true,
    protectIcons: true,
    siteRules: [{ domain: "127.0.0.1", action: "force" }]
  });
  for (const id of ["normal-text", "body-fallback-text", "math-symbols-text"]) await marked(page, id);
  for (const id of [...codeIds, ...iconIds]) {
    assert.equal(await page.locator("#" + id).getAttribute("data-sfs-replaced"), null, "开启保护时应跳过 " + id);
  }
  await page.evaluate(() => __change({ protectCode: false }));
  for (const id of codeIds) await marked(page, id);
  for (const id of iconIds) {
    assert.equal(await page.locator("#" + id).getAttribute("data-sfs-replaced"), null, "仅关闭代码保护时图标仍受保护 " + id);
  }
  await page.evaluate(() => __change({ protectIcons: false }));
  for (const id of iconIds) await marked(page, id);
  assert.deepEqual(page.__errors, []);
  await page.close();
});

test("各档连字保留其他 OpenType 特性，动态切换与旁观恢复网站样式", async () => {
  const page = await pageFor('<div id="text" style="font-family:Arial;font-variant-ligatures:no-contextual;font-feature-settings:&quot;tnum&quot; 1,&quot;zero&quot; 1,&quot;calt&quot; 0,&quot;rlig&quot; 1">fi fl ct st <code id="code">fi fl</code></div>', { ...base, ligatureLevel: "none" });
  await marked(page, "text");
  for (const [level, liga, dlig] of [["none", 0, 0], ["standard", 1, 0], ["extended", 1, 1]]) {
    await page.evaluate(level => __change({ ligatureLevel: level }), level);
    await page.waitForFunction(({ liga, dlig }) => {
      const css = getComputedStyle(document.getElementById("text"));
      const features = Object.fromEntries([...css.fontFeatureSettings.matchAll(/"(.{4})"(?:\s+(\d+))?/g)].map(match => [match[1], Number(match[2] ?? 1)]));
      return features.liga === liga && features.dlig === dlig;
    }, { liga, dlig });
    const css = await page.locator("#text").evaluate(el => ({ features: Object.fromEntries([...getComputedStyle(el).fontFeatureSettings.matchAll(/"(.{4})"(?:\s+(\d+))?/g)].map(match => [match[1], Number(match[2] ?? 1)])), variants: getComputedStyle(el).fontVariantLigatures }));
    for (const [feature, value] of Object.entries({ tnum: 1, zero: 1, calt: 0, rlig: 1, hlig: 0 })) assert.equal(css.features[feature], value, level + ": " + feature);
    assert.ok(css.variants === "none" || css.variants.includes("no-contextual"));
    assert.equal(await page.locator("#code").evaluate(el => getComputedStyle(el).fontFeatureSettings), '"calt" 0, "rlig", "tnum", "zero"');
  }
  await page.evaluate(() => __change({ ligatureLevel: "native" }));
  await page.waitForFunction(() => !document.getElementById("text").hasAttribute("data-sfs-ligatures"));
  assert.equal(await page.locator("#text").evaluate(el => getComputedStyle(el).fontFeatureSettings), '"calt" 0, "rlig", "tnum", "zero"');
  await page.evaluate(() => __change({ ligatureLevel: "extended", siteRules: [{ domain: "127.0.0.1", action: "off" }] }));
  await page.waitForFunction(() => !document.documentElement.hasAttribute("data-sfs"));
  assert.equal(await page.locator("[data-sfs-ligatures]").count(), 0);
  assert.equal(await family(page, "text"), "Arial");
  assert.deepEqual(page.__errors, []);
  await page.close();
});

test("站点沿用全局策略仅替换名单字体，各项覆盖仍生效", async () => {
  const page = await pageFor('<p id="text" style="font-family:Arial;text-autospace:no-autospace">中文text</p><p id="design" style="font-family:CustomFont">Design</p><code id="code" style="font-family:Arial">Code</code>', {
    ...base, autoSpacing: false, ligatureLevel: "standard",
    siteRules: [{ domain: "127.0.0.1", action: "inherit", autoSpacing: "on", ligatureLevel: "none", protectCode: "off", font: "monospace" }]
  });
  await marked(page, "text");
  await marked(page, "code");
  assert.equal(await family(page, "text"), "serif");
  assert.equal(await page.locator("#design").getAttribute("data-sfs-replaced"), null);
  assert.equal(await page.locator("#text").evaluate(el => getComputedStyle(el).getPropertyValue("text-autospace")), "normal");
  assert.ok((await page.locator("#text").evaluate(el => getComputedStyle(el).fontFeatureSettings)).includes('"liga" 0'));
  await page.evaluate(() => __change({ enabled: false }));
  await page.waitForFunction(() => !document.documentElement.hasAttribute("data-sfs"));
  assert.deepEqual(page.__errors, []);
  await page.close();
});

test("连字等级改变实际字形渲染，保持网站设置恢复原图", async t => {
  for (const [font, enabled] of [["Cambria", "standard"], ["Times New Roman", "extended"]]) {
    const page = await pageFor('<style>@font-face{font-family:LigatureTest;src:local("' + font + '")}#text{display:inline-block;font-size:72px;line-height:1.5;color:black;background:white}</style><span id="text" style="font-family:Arial;font-variant-ligatures:none">fi fl ffi ffl Th</span>', { targets: ["Arial"], replacement: "LigatureTest, serif", ligatureLevel: "none" });
    await marked(page, "text");
    const faces = await page.evaluate(async () => (await document.fonts.load('72px LigatureTest')).length);
    if (!faces) { await page.close(); t.skip("本机缺少连字渲染测试字体：" + font); return; }
    const original = await page.locator("#text").screenshot();
    await page.evaluate(level => __change({ ligatureLevel: level }), enabled);
    await page.waitForFunction(() => getComputedStyle(document.getElementById("text")).fontFeatureSettings.includes('"liga"'));
    const ligatures = await page.locator("#text").screenshot();
    assert.equal(original.equals(ligatures), false, font + " 应显示不同连字字形");
    await page.evaluate(() => __change({ ligatureLevel: "native" }));
    await page.waitForFunction(() => !document.getElementById("text").hasAttribute("data-sfs-ligatures"));
    assert.equal(original.equals(await page.locator("#text").screenshot()), true, font + " 应恢复网站原图");
    assert.deepEqual(page.__errors, []);
    await page.close();
  }
});

test("属性、文本、继承字体与新增样式变化会重新检查", async () => {
  const page = await pageFor('<style>.target{font-family:Arial}.design{font-family:CustomFont}</style><div id="parent" class="target">Parent<span id="child">Child</span></div><p id="dynamic" class="design">Old</p><p id="empty" class="target"></p>', base);
  await marked(page, "child");
  await page.evaluate(() => {
    document.getElementById("dynamic").className = "target";
    document.getElementById("empty").appendChild(document.createTextNode(""));
    document.getElementById("empty").firstChild.nodeValue = "New";
    const span = document.createElement("span"); span.id = "added"; span.textContent = "Added"; document.getElementById("parent").appendChild(span);
  });
  await marked(page, "dynamic");
  await marked(page, "empty");
  await marked(page, "added");
  await page.evaluate(() => { document.getElementById("parent").className = "design"; });
  await marked(page, "parent", false);
  await marked(page, "child", false);
  await page.evaluate(() => { const style = document.createElement("style"); style.textContent = ".design{font-family:Arial}"; document.body.appendChild(style); });
  await marked(page, "parent");
  await marked(page, "child");
  assert.deepEqual(page.__errors, []);
  await page.close();
});

test("大页面分片保持原字体判断，关闭后没有遗留标记或网站样式损失", async () => {
  const children = Array.from({ length: 4200 }, (_, i) => '<span id="n' + i + '">Text</span>').join("");
  const page = await pageFor('<div id="parent" style="font-family:Arial">Root' + children + "</div>", base);
  await marked(page, "n4199");
  assert.equal(await page.locator("[data-sfs-replaced]").count(), 4201);
  await page.evaluate(() => {
    document.documentElement.style.fontVariationSettings = '"wght" 500';
    __change({ siteRules: [{ domain: "127.0.0.1", action: "off" }] });
  });
  await page.waitForFunction(() => !document.documentElement.hasAttribute("data-sfs"));
  assert.equal(await page.locator("[data-sfs-replaced], [data-sfs-preserve]").count(), 0);
  assert.equal(await page.evaluate(() => document.documentElement.style.fontVariationSettings), '"wght" 500');
  assert.equal(await page.locator("#sfs-style, #sfs-custom-style").count(), 0);
  assert.deepEqual(page.__errors, []);
  await page.close();
});

test("空 CSS 恢复普通链，非空 CSS 只在检测命中后注入，禁用后清理", async () => {
  const page = await pageFor('<p id="text" style="font-family: CustomFont">Text</p>', { ...base, customCSSOn: true, customCSS: "" });
  await page.waitForFunction(() => document.documentElement.hasAttribute("data-sfs"));
  assert.equal(await page.locator("#sfs-custom-style").count(), 0);
  await page.evaluate(() => { document.getElementById("text").style.fontFamily = "Arial"; });
  await marked(page, "text");
  assert.equal(await family(page, "text"), "serif");
  await page.evaluate(() => __change({ customCSS: '[data-sfs-replaced="1"]{font-family: monospace !important}' }));
  await page.waitForFunction(() => !!document.getElementById("sfs-custom-style"));
  assert.equal(await family(page, "text"), "monospace");
  await page.evaluate(() => __change({ enabled: false }));
  await page.waitForFunction(() => !document.documentElement.hasAttribute("data-sfs"));
  assert.equal(await page.locator("#sfs-style, #sfs-custom-style").count(), 0);
  assert.deepEqual(page.__errors, []);
  await page.close();
});

test("异步加载字体与样式恢复保持自定义 CSS 及原有顺序", async () => {
  {
  const page = await pageFor('<p id="text" class="delayed">Text</p>', base);
  await page.waitForFunction(() => document.documentElement.hasAttribute("data-sfs"));
  await page.evaluate(() => {
    const link = document.createElement("link"); link.rel = "stylesheet"; link.href = "/slow.css"; document.head.appendChild(link);
  });
  await marked(page, "text");
  await page.close();
  }
  const customCSS = '#text{font-family:monospace!important;color:rgb(0,128,0)!important}';
  const page = await pageFor('<p id="text" style="font-family:Arial">Text</p>', { ...base, customCSSOn: true, customCSS });
  await page.waitForFunction(() => !!document.getElementById("sfs-custom-style"));
  for (const replaceHead of [false, true]) {
    await page.evaluate(replaceHead => {
      if (replaceHead) document.head.replaceWith(document.createElement("head"));
      else document.getElementById("sfs-custom-style").remove();
    }, replaceHead);
    await page.waitForFunction(() => document.getElementById("sfs-custom-style")?.textContent.includes("monospace"), null, { timeout: 1000 });
    assert.equal(await family(page, "text"), "monospace");
    assert.equal(await page.locator("#text").evaluate(el => getComputedStyle(el).color), "rgb(0, 128, 0)");
    assert.equal(await page.evaluate(() => !!(document.getElementById("sfs-style").compareDocumentPosition(document.getElementById("sfs-custom-style")) & Node.DOCUMENT_POSITION_FOLLOWING)), true);
  }
  await page.evaluate(() => {
    document.getElementById("text").remove();
    document.head.replaceWith(document.createElement("head"));
  });
  await page.waitForFunction(() => !!document.getElementById("sfs-custom-style"), null, { timeout: 1000 });
  await page.evaluate(() => __change({ enabled: false }));
  await page.waitForFunction(() => !document.documentElement.hasAttribute("data-sfs"));
  assert.equal(await page.locator("#sfs-style, #sfs-custom-style").count(), 0);
  assert.deepEqual(page.__errors, []);
  await page.close();
});

test("字体 attr() 依赖随已有属性变化更新，支持变量和后来加入的内联声明", async () => {
  const fixtures = [
    '<style>.target{font-family:attr(data-font type(<custom-ident>),Arial)}</style><p id="text" class="target" data-font="Arial">Text</p>',
    '<style>.target{--family:attr(data-font type(<custom-ident>),Arial);font-family:var(--family)}</style><p id="text" class="target" data-font="Arial">Text</p>',
    '<p id="text" data-font="Arial" style="font-family:Arial">Text</p>'
  ];
  for (const [index, fixture] of fixtures.entries()) {
    const page = await pageFor(fixture, base, false, "zh-CN", () => {
      window.__fontReads = 0;
      const original = window.getComputedStyle;
      window.getComputedStyle = (...args) => { window.__fontReads++; return original(...args); };
    });
    await marked(page, "text");
    if (index === 2) await page.evaluate(() => { document.getElementById("text").style.fontFamily = "attr(data-font type(<custom-ident>),Arial)"; });
    await page.waitForTimeout(100);
    await page.evaluate(() => {
      __fontReads = 0;
      document.getElementById("text").setAttribute("data-layout", "20");
    });
    await page.waitForTimeout(100);
    assert.equal(await page.evaluate(() => __fontReads), 0, "无关属性仍不采样字体");
    await page.evaluate(() => document.getElementById("text").setAttribute("data-font", "CustomFont"));
    await page.waitForFunction(() => !document.getElementById("text").hasAttribute("data-sfs-replaced"), null, { timeout: 1000 });
    assert.equal(await family(page, "text"), "CustomFont");
    await page.evaluate(() => document.getElementById("text").setAttribute("data-font", "Arial"));
    await marked(page, "text");
    assert.equal(await family(page, "text"), "serif");
    assert.deepEqual(page.__errors, []);
    await page.close();
  }
});

test("新增内联 attr() 字体不会复用仅在选择器中出现过的属性缓存", async () => {
  const page = await pageFor('<style>.unused[data-font]{font-family:Arial}</style><p id="text" style="font-family:Arial">Text</p>', base);
  await marked(page, "text");
  await page.evaluate(() => {
    for (const [id, family] of [["added-target", "Arial"], ["added-design", "CustomFont"]]) {
      const element = document.createElement("p");
      element.id = id;
      element.textContent = "Added";
      element.dataset.font = family;
      element.style.fontFamily = "attr(data-font type(<custom-ident>),Arial)";
      document.body.appendChild(element);
    }
  });
  await marked(page, "added-target");
  await page.waitForFunction(() => getComputedStyle(document.getElementById("added-design")).fontFamily === "CustomFont", null, { timeout: 1000 });
  assert.equal(await page.locator("#added-design").getAttribute("data-sfs-replaced"), null);
  assert.deepEqual(page.__errors, []);
  await page.close();
});

test("SVG 的 attr() 保留属性名大小写，保护快照随原字体更新", async () => {
  const page = await pageFor('<style>text{font-family:attr(data-Font type(<custom-ident>),Arial)}</style><div id="parent" style="font-family:Arial">Root<svg><text id="graphic"></text></svg></div>', base);
  await marked(page, "parent");
  await page.locator("#graphic").evaluate(el => { el.setAttribute("data-Font", "Arial"); el.textContent = "Graphic"; });
  await page.waitForFunction(() => document.getElementById("graphic").hasAttribute("data-sfs-preserve"));
  assert.equal(await family(page, "graphic"), "Arial");
  await page.locator("#graphic").evaluate(el => el.setAttribute("data-Font", "CustomFont"));
  await page.waitForFunction(() => getComputedStyle(document.getElementById("graphic")).fontFamily === "CustomFont", null, { timeout: 1000 });
  assert.equal(await page.locator("#graphic").getAttribute("data-sfs-replaced"), null);
  await page.locator("#graphic").evaluate(el => el.setAttribute("data-Font", "Arial"));
  await page.waitForFunction(() => getComputedStyle(document.getElementById("graphic")).fontFamily === "Arial");
  assert.deepEqual(page.__errors, []);
  await page.close();
});

test("网站同名字体未注册专用范围时，保持首选字体的名单判断", async () => {
  for (const registered of [false, true]) {
    const page = await pageFor('<p id="text" style="font-family:&quot;Shared Punctuation Font&quot;,Arial">Text</p>', base, false, "zh-CN", registered ? () => {
      document.fonts.add(new FontFace("Shared Punctuation Font", 'local("Arial")'));
    } : null);
    await page.waitForFunction(() => document.documentElement.hasAttribute("data-sfs"));
    await page.waitForTimeout(100);
    assert.equal(await page.locator("#text").getAttribute("data-sfs-replaced"), null);
    assert.match(await family(page, "text"), /^"Shared Punctuation Font", Arial$/);
    assert.deepEqual(page.__errors, []);
    await page.close();
  }
});

test("多个标点范围字体连续前置时按正文匹配，保留未注册及全字符后备字体", async () => {
  for (const secondary of ["restricted", "full", "missing"]) {
    const page = await pageFor('<p id="text" style="font-family:&quot;Shared Punctuation Font&quot;,&quot;Shared Punctuation Font 2&quot;,Arial">Text</p>', base, false, "zh-CN", () => {
      document.fonts.add(new FontFace("Shared Punctuation Font", 'local("Arial")', { unicodeRange: "U+201C-201D" }));
    });
    await page.waitForFunction(() => document.documentElement.hasAttribute("data-sfs"));
    await page.evaluate(secondary => {
      if (secondary !== "missing") {
        window.secondaryFace = new FontFace("Shared Punctuation Font 2", 'local("Courier New")', secondary === "restricted" ? { unicodeRange: "U+201C-201D" } : {});
        document.fonts.add(secondaryFace);
      }
      window.dispatchEvent(new CustomEvent("shared-punctuation-font/v1/config", { detail: JSON.stringify({ enabled: true, font: "Arial, Courier New", groups: ["quotes"] }) }));
    }, secondary);
    if (secondary === "restricted") await marked(page, "text");
    else {
      await page.waitForTimeout(100);
      assert.equal(await page.locator("#text").getAttribute("data-sfs-replaced"), null);
    }
    if (secondary === "full") {
      await page.evaluate(() => {
        document.fonts.delete(secondaryFace);
        document.fonts.add(new FontFace("Shared Punctuation Font 2", 'local("Courier New")', { unicodeRange: "U+201C-201D" }));
        window.dispatchEvent(new CustomEvent("shared-punctuation-font/v1/config", { detail: JSON.stringify({ enabled: true, font: "Arial, Courier New", groups: ["quotes"] }) }));
      });
      await marked(page, "text");
    }
    assert.deepEqual(page.__errors, []);
    await page.close();
  }
});

test("本站 CSS 替换全局内容，分块更新、空内容与关闭覆盖均正确应用", async () => {
  const globalCSS = "#text{color:rgb(255,0,0)!important}";
  const rule = { domain: "127.0.0.1", action: "inherit", customCSSMode: "site", customCSSOn: "on", customCSS: "#text{color:rgb(0,0,255)!important}" };
  const page = await pageFor('<p id="text" style="font-family:Arial">Text</p>', { ...base, customCSSOn: true, customCSS: globalCSS, siteRules: [rule] });
  await page.waitForFunction(() => getComputedStyle(document.getElementById("text")).color === "rgb(0, 0, 255)");
  assert.ok(!(await page.locator("#sfs-custom-style").textContent()).includes("255,0,0"));
  await page.evaluate(({ rule, globalCSS }) => SFS.writeSettings(chrome.storage.sync, () => ({ siteRules: [{ ...rule, customCSS: "#text{color:rgb(0,128,0)!important}" }], customCSS: globalCSS })), { rule, globalCSS });
  await page.waitForFunction(() => getComputedStyle(document.getElementById("text")).color === "rgb(0, 128, 0)");
  await page.evaluate(() => __change({ [SFS.SITE_CC_PREFIX + __store.siteRules[0].customCSSChunks.id + "/0"]: "#text{color:rgb(128,0,128)!important}" }));
  await page.waitForFunction(() => getComputedStyle(document.getElementById("text")).color === "rgb(128, 0, 128)");
  await page.evaluate(rule => __change({ siteRules: [{ ...rule, customCSSMode: "global" }] }), rule);
  await page.waitForFunction(() => getComputedStyle(document.getElementById("text")).color === "rgb(255, 0, 0)");
  await page.evaluate(rule => __change({ siteRules: [{ ...rule, customCSS: "" }] }), rule);
  await page.waitForFunction(() => !document.getElementById("sfs-custom-style"));
  assert.equal(await family(page, "text"), "serif");
  await page.evaluate(rule => __change({ siteRules: [{ ...rule, action: "off" }] }), rule);
  await page.waitForFunction(() => !document.documentElement.hasAttribute("data-sfs"));
  assert.equal(await page.locator("#sfs-custom-style").count(), 0);
  assert.equal(await family(page, "text"), "Arial");
  assert.deepEqual(page.__errors, []);
  await page.close();
  const other = await pageFor('<p id="text" style="font-family:Arial">Text</p>', { ...base, customCSSOn: true, customCSS: globalCSS, siteRules: [{ ...rule, domain: "example.com" }] });
  await other.waitForFunction(() => getComputedStyle(document.getElementById("text")).color === "rgb(255, 0, 0)");
  await other.close();
});

test("内容脚本只读取旧 CSS，不在多个网页中触发迁移写入", async () => {
  const page = await pageFor('<p style="font-family:Arial">Text</p>', { ...base, customCSS: "legacy" });
  await page.waitForFunction(() => document.documentElement.hasAttribute("data-sfs"));
  assert.equal(await page.evaluate(() => __writes), 0);
  assert.equal(await page.evaluate(() => __store.customCSS), "legacy");
  await page.close();
});

test("设置页统一默认名单、保存空 CSS、失败保留旧内容", async () => {
  const page = await pageFor("", {}, true);
  await page.waitForFunction(() => !document.getElementById("save").disabled);
  assert.ok((await page.locator("#targets").inputValue()).includes("OpenAI Sans"));
  await page.locator("#customCSS").fill("");
  await page.locator("#save").click();
  await page.waitForFunction(() => !!__store.customCSSChunks && !document.getElementById("save").disabled);
  assert.equal(await page.evaluate(() => SFS.assembleCustomCSS(__store)), "");
  await page.evaluate(() => { __failSet = true; });
  await page.locator("#customCSS").fill("changed");
  await page.locator("#save").click();
  await page.waitForFunction(() => !document.getElementById("save").disabled && document.getElementById("status").classList.contains("error"));
  assert.equal(await page.evaluate(() => SFS.assembleCustomCSS(__store)), "");
  assert.equal(await page.locator("#customCSS").inputValue(), "changed");
  assert.deepEqual(page.__errors, []);
  await page.close();
});

test("批量站点规则加载保持配置，编辑和保存复用字段且避免逐条查询整份列表", async () => {
  const siteRules = Array.from({ length: 240 }, (_, i) => ({ domain: "site" + i + ".example.com", action: "inherit", font: i % 2 ? "serif" : "" }));
  const options = await pageFor("", { replacement: "serif", siteRules }, true, "zh-CN", () => {
    window.__rowQueries = 0;
    const query = Element.prototype.querySelectorAll;
    Element.prototype.querySelectorAll = function (selector) {
      if (this.id === "siteRules" && selector === ".site-rule-row") __rowQueries++;
      return query.call(this, selector);
    };
  });
  await options.waitForFunction(() => !document.getElementById("save").disabled);
  assert.equal(await options.locator(".site-rule-row").count(), 240);
  assert.ok(await options.evaluate(() => __rowQueries) < 10, "批量加载应避免随条目数增长的整份列表查询");
  await options.locator(".rule-domain").first().fill("changed.example.com");
  await options.locator(".rule-secondary summary").last().click();
  await options.locator(".rule-font").last().fill("monospace");
  await options.locator("#save").click();
  await options.waitForFunction(() => document.getElementById("status").classList.contains("success"));
  const saved = await options.evaluate(() => SFS.normalizeSettings(__store).siteRules);
  assert.equal(saved.length, 240);
  assert.equal(saved[0].domain, "changed.example.com");
  assert.equal(saved[239].font, "monospace");
  assert.equal(saved[17].domain, "site17.example.com");
  await options.close();
});

test("屏外站点规则可聚焦和操作菜单，CSS 子界面返回后保持滚动位置", async () => {
  const siteRules = Array.from({ length: 120 }, (_, i) => ({ domain: "site" + i + ".example.com", action: "inherit" }));
  const page = await pageFor("", { siteRules }, true);
  await page.waitForFunction(() => !document.getElementById("save").disabled);
  const row = page.locator(".site-rule-row").last();
  await row.locator(".rule-domain").focus();
  await row.locator(".rule-domain").fill("last.example.com");
  const action = row.locator(".rule-action");
  await action.click();
  await action.press("ArrowDown");
  await action.press("Enter");
  assert.equal(await action.evaluate(el => el.value), "force");
  assert.ok(await page.evaluate(() => scrollY) > 5000, "应实际操作此前位于屏外的最后一条规则");
  await row.locator(".rule-edit-css").click();
  const before = await page.evaluate(() => rulesScrollPosition);
  await page.locator("#useSiteCSS").click();
  await page.locator("#siteCSSContent").fill("body { color: red; }");
  await page.locator("#backToRules").click();
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  const after = await page.evaluate(() => scrollY);
  assert.ok(Math.abs(after - before) < 30, "滚动位置：" + before + " → " + after);
  assert.equal(await row.locator(".rule-domain").inputValue(), "last.example.com");
  await row.locator(".rule-edit-css").click();
  assert.equal(await page.locator("#siteCSSContent").inputValue(), "body { color: red; }");
  await page.close();
});

test("设置页阻止重复保存，保存期间的新编辑继续标记未保存", async () => {
  const page = await pageFor("", {}, true);
  await page.waitForFunction(() => !document.getElementById("save").disabled);
  await page.evaluate(() => { __setDelay = 200; });
  await page.locator("#replacement").fill("serif");
  await page.locator("#save").click();
  await page.locator("#replacement").fill("monospace");
  await page.keyboard.press("Control+s");
  await page.waitForFunction(() => !document.getElementById("save").disabled);
  assert.equal(await page.evaluate(() => __store.replacement), "serif");
  assert.equal(await page.evaluate(() => __writes), 1);
  assert.ok((await page.locator("#unsavedHint").getAttribute("class")).includes("visible"));
  assert.deepEqual(page.__errors, []);
  await page.close();
});

test("规则格式验证和双语设置页", async () => {
  for (const language of ["zh-CN", "en"]) {
    const page = await pageFor("", {}, true, language);
    await page.waitForFunction(() => !document.getElementById("save").disabled);
    await page.locator("#addSiteRule").click();
    await page.locator(".rule-domain").fill("localhost:bad");
    await page.locator("#save").click();
    assert.equal(await page.evaluate(() => __writes), 0);
    assert.ok((await page.locator("#status").getAttribute("class")).includes("error"));
    await page.locator(".rule-domain").fill("[::1]:3350");
    await page.locator("#save").click();
    await page.waitForFunction(() => !document.getElementById("save").disabled && !!__store.siteRules);
    assert.equal(await page.evaluate(() => __store.siteRules[0].domain), "[::1]:3350");
    assert.equal(await page.evaluate(() => document.documentElement.lang), language);
    assert.equal(await page.locator('[data-preset="mixed"]').innerText(), language === "en" ? "Mixed" : "综合");
    assert.deepEqual(page.__errors, []);
    await page.close();
  }
});

test("站点条目三个主设置常驻，继承提示更新，旁观保留配置", async () => {
  const page = await pageFor("", { siteRules: [{ domain: "example.com", action: "inherit", autoSpacing: "on", ligatureLevel: "extended" }] }, true);
  await page.waitForFunction(() => !document.getElementById("save").disabled);
  assert.equal(await page.locator(".site-rule-primary .rule-override").count(), 3);
  assert.equal(await page.locator(".rule-secondary").evaluate(el => el.open), false);
  assert.equal(await page.locator("button button").count(), 0);
  await selectChoice(page, page.locator("#ligatureLevel"), "none");
  await page.locator('[data-key="ligatureLevel"]').click();
  assert.ok((await page.locator('.select-option[data-value=""]').textContent()).includes("关闭可选连字"));
  await page.keyboard.press("Escape");
  await selectChoice(page, page.locator(".rule-action"), "off");
  assert.equal(await page.locator('.rule-override[data-key="autoSpacing"]').isEnabled(), false);
  assert.equal(await page.locator(".site-rule-row .rule-state-note").isVisible(), true);
  await selectChoice(page, page.locator(".rule-action"), "inherit");
  assert.equal(await page.locator('.rule-override[data-key="autoSpacing"]').evaluate(el => el.value), "on");
  assert.equal(await page.locator('.rule-override[data-key="ligatureLevel"]').evaluate(el => el.value), "extended");
  await page.locator("#save").click();
  await page.waitForFunction(() => !document.getElementById("save").disabled && document.getElementById("status").classList.contains("success"));
  assert.equal(await page.locator("#unsavedHint").isVisible(), false);
  assert.equal(await page.evaluate(() => __store.siteRules[0].action), "inherit");
  assert.equal(await page.evaluate(() => __store.ligatureLevel), "none");
  assert.deepEqual(page.__errors, []);
  await page.close();
});

test("自绘下拉框支持键盘选择和取消，窄屏浮层保持在视口内", async () => {
  const page = await pageFor("", { siteRules: [{ domain: "example.com", action: "inherit" }] }, true);
  await page.waitForFunction(() => !document.getElementById("save").disabled);
  assert.equal(await page.locator("select").count(), 0);
  await page.locator("#ligatureLevel").press("ArrowDown");
  assert.equal(await page.locator("#ligatureLevel").getAttribute("aria-expanded"), "true");
  await page.locator("#ligatureLevel").press("End");
  await page.locator("#ligatureLevel").press("Enter");
  assert.equal(await page.locator("#ligatureLevel").evaluate(el => el.value), "extended");
  await page.locator("#ligatureLevel").press("ArrowUp");
  await page.locator("#ligatureLevel").press("Home");
  await page.locator("#ligatureLevel").press("Escape");
  assert.equal(await page.locator("#ligatureLevel").evaluate(el => el.value), "extended");
  assert.equal(await page.locator("#ligatureLevel").evaluate(el => document.activeElement === el), true);
  for (const width of [360, 480, 720, 1024]) {
    await page.setViewportSize({ width, height: 900 });
    await page.locator('[data-key="ligatureLevel"]').click();
    assert.ok(await page.locator("#sfs-select-menu").evaluate(el => {
      const rect = el.getBoundingClientRect();
      return rect.left >= 0 && rect.right <= innerWidth && rect.top >= 0 && rect.bottom <= innerHeight;
    }));
    await page.keyboard.press("Escape");
  }
  await page.locator(".rule-action").click();
  await page.locator(".rule-domain").click();
  assert.equal(await page.locator("#sfs-select-menu").isVisible(), false);
  assert.deepEqual(page.__errors, []);
  await page.close();
});

test("本站 CSS 子界面保留草稿，保存大段 CSS，删除撤销与失败不丢失内容", async () => {
  const page = await pageFor("", { customCSS: "/* global */", siteRules: [{ domain: "example.com", action: "inherit", customCSSOn: "on" }] }, true);
  await page.waitForFunction(() => !document.getElementById("save").disabled);
  await page.locator(".rule-edit-css").click();
  assert.equal(await page.locator("#siteCSSView").isVisible(), true);
  assert.equal(await page.locator("#settingsView").isVisible(), false);
  assert.equal(await page.locator("#siteCSSContent").inputValue(), "/* global */");
  assert.equal(await page.locator("#siteCSSContent").evaluate(el => el.readOnly), true);
  assert.equal(await page.locator("#unsavedHint").isVisible(), false);
  await page.locator("#copyGlobalCSS").click();
  assert.equal(await page.locator("#siteCSSContent").inputValue(), "/* global */");
  const css = "/*本站 CSS 中文*/".repeat(900);
  await page.locator("#siteCSSContent").fill(css);
  await page.locator("#useGlobalCSS").click();
  await page.locator("#useSiteCSS").click();
  assert.equal(await page.locator("#siteCSSContent").inputValue(), css);
  await page.locator("#save").click();
  await page.waitForFunction(() => !document.getElementById("save").disabled && document.getElementById("status").classList.contains("success"));
  assert.equal(await page.locator("#unsavedHint").isVisible(), false);
  assert.equal(await page.evaluate(() => "customCSS" in __store.siteRules[0]), false);
  assert.equal(await page.evaluate(() => SFS.normalizeSettings(__store).siteRules[0].customCSS), css);
  await page.locator("#backToRules").click();
  await page.locator(".rule-delete").click();
  await page.locator("#undoSiteRule").click();
  await page.locator(".rule-edit-css").click();
  assert.equal(await page.locator("#siteCSSContent").inputValue(), css);
  await page.evaluate(() => { __failSet = true; });
  await page.locator("#siteCSSContent").fill("/* changed */");
  await page.locator("#save").click();
  await page.waitForFunction(() => !document.getElementById("save").disabled && document.getElementById("status").classList.contains("error"));
  assert.equal(await page.evaluate(() => SFS.normalizeSettings(__store).siteRules[0].customCSS), css);
  assert.equal(await page.locator("#siteCSSContent").inputValue(), "/* changed */");
  assert.deepEqual(page.__errors, []);
  await page.close();
});

test("本站 CSS 草稿缺少域名时，保存会返回并定位规则错误", async () => {
  const page = await pageFor("", {}, true);
  await page.waitForFunction(() => !document.getElementById("save").disabled);
  await page.locator("#addSiteRule").click();
  assert.equal(await page.locator(".rule-domain").getAttribute("placeholder"), "example.com");
  await page.locator(".rule-edit-css").click();
  await page.locator("#useSiteCSS").click();
  await page.locator("#siteCSSContent").fill("body{color:red}");
  await page.locator("#save").click();
  assert.equal(await page.evaluate(() => __writes), 0);
  assert.equal(await page.locator("#settingsView").isVisible(), true);
  assert.equal(await page.locator(".domain-error").isVisible(), true);
  assert.equal(await page.locator(".rule-domain").evaluate(el => document.activeElement === el), true);
  await page.close();
});

test("删除撤销恢复原位置和完整设置，展开和恢复原值不计为修改", async () => {
  const rules = [{ domain: "first.example", action: "force", font: "serif", protectCode: "off", ligatureLevel: "extended" }, { domain: "second.example", action: "off" }];
  const page = await pageFor("", { siteRules: rules }, true);
  await page.waitForFunction(() => !document.getElementById("save").disabled);
  assert.equal(await page.locator("#unsavedHint").isVisible(), false);
  await page.locator(".rule-secondary summary").first().click();
  assert.equal(await page.locator("#unsavedHint").isVisible(), false);
  await selectChoice(page, page.locator(".rule-action").first(), "inherit");
  assert.equal(await page.locator("#unsavedHint").isVisible(), true);
  await selectChoice(page, page.locator(".rule-action").first(), "force");
  assert.equal(await page.locator("#unsavedHint").isVisible(), false);
  await page.locator(".rule-delete").first().click();
  assert.equal(await page.locator(".site-rule-row").count(), 1);
  assert.equal(await page.locator(".rule-domain").evaluate(el => document.activeElement === el), true);
  await page.locator("#undoSiteRule").click();
  assert.equal(await page.locator(".rule-domain").first().inputValue(), "first.example");
  assert.equal(await page.locator(".rule-font").first().inputValue(), "serif");
  assert.equal(await page.locator('[data-key="protectCode"]').first().evaluate(el => el.value), "off");
  assert.equal(await page.locator('[data-key="ligatureLevel"]').first().evaluate(el => el.value), "extended");
  assert.equal(await page.locator(".rule-secondary").first().evaluate(el => el.open), true);
  assert.equal(await page.locator("#unsavedHint").isVisible(), false);
  assert.deepEqual(page.__errors, []);
  await page.close();
});

test("无域名草稿不能静默丢弃，字体错误显示在对应字段", async () => {
  const page = await pageFor("", {}, true);
  await page.waitForFunction(() => !document.getElementById("save").disabled);
  await page.locator("#addSiteRule").click();
  assert.equal(await page.locator(".rule-domain").evaluate(el => document.activeElement === el), true);
  await selectChoice(page, page.locator('[data-key="autoSpacing"]'), "on");
  await page.locator("#save").click();
  assert.equal(await page.evaluate(() => __writes), 0);
  assert.equal(await page.locator(".domain-error").isVisible(), true);
  assert.equal(await page.locator(".rule-domain").getAttribute("aria-invalid"), "true");
  await page.locator(".rule-domain").fill("example.com");
  assert.equal(await page.locator(".domain-error").isVisible(), false);
  await page.locator(".rule-secondary summary").click();
  await page.locator(".rule-font").fill("serif;");
  await page.locator("#save").click();
  assert.equal(await page.locator(".font-error").isVisible(), true);
  assert.equal(await page.evaluate(() => __writes), 0);
  await page.locator(".rule-font").fill("serif");
  await page.locator("#save").click();
  await page.waitForFunction(() => !document.getElementById("save").disabled && document.getElementById("status").classList.contains("success"));
  assert.equal(await page.locator("#unsavedHint").isVisible(), false);
  assert.deepEqual(page.__errors, []);
  await page.close();
});

test("未完成扫描时禁用与恢复默认失败都保留正确状态", async () => {
  const html = Array.from({ length: 12000 }, (_, i) => '<span id="n' + i + '" style="font-family:Arial">Text</span>').join("");
  const page = await pageFor(html, base);
  await page.evaluate(() => __change({ enabled: false }));
  await page.waitForFunction(() => !document.documentElement.hasAttribute("data-sfs"));
  // 等待旧分片回调有机会执行，验证它们不能再次写入标记。
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  assert.equal(await page.locator("[data-sfs-replaced]").count(), 0);
  assert.deepEqual(page.__errors, []);
  await page.close();
  const options = await pageFor("", { ...base, customCSS: "legacy" }, true);
  await options.waitForFunction(() => !document.getElementById("reset").disabled);
  await options.evaluate(() => { __failSet = true; });
  await options.locator("#reset").click();
  await options.waitForFunction(() => !document.getElementById("reset").disabled && document.getElementById("status").classList.contains("error"));
  assert.equal(await options.evaluate(() => __store.customCSS), "legacy");
  assert.equal(await options.locator("#customCSS").inputValue(), "legacy");
  assert.deepEqual(options.__errors, []);
  await options.close();
});

test("中文与英文设置页在常用窄屏宽度下不发生水平溢出", async () => {
  for (const language of ["zh-CN", "en"]) {
  const page = await pageFor("", { siteRules: [{ domain: "example.com", action: "force", protectCode: "off", ligatureLevel: "extended" }, { domain: "native.example.com", action: "off" }] }, true, language);
  await page.waitForFunction(() => !document.getElementById("save").disabled);
  for (const width of [360, 480, 720, 1024]) {
    await page.setViewportSize({ width, height: 900 });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "width=" + width);
    assert.ok(await page.locator(".site-rule-row").evaluateAll(rows => rows.every(row => {
      const bounds = row.getBoundingClientRect();
      return [...row.querySelectorAll("input, .sfs-select, .rule-delete")].filter(el => el.getBoundingClientRect().width).every(el => {
        const rect = el.getBoundingClientRect();
        return rect.left >= bounds.left && rect.right <= bounds.right;
      });
    })), language + " fields width=" + width);
    assert.equal(await page.locator(".rule-delete svg").first().evaluate(el => el.getBoundingClientRect().width), 16);
  }
  await page.locator(".rule-edit-css").first().click();
  for (const width of [360, 480, 720, 1024]) {
    await page.setViewportSize({ width, height: 900 });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), language + " CSS editor width=" + width);
    assert.ok(await page.locator("#siteCSSView").evaluate(view => {
      const bounds = view.getBoundingClientRect();
      return [...view.querySelectorAll("button, textarea")].every(el => {
        const rect = el.getBoundingClientRect();
        return rect.left >= bounds.left && rect.right <= bounds.right;
      });
    }), language + " CSS editor controls width=" + width);
  }
  await page.close();
  }
});

const punctuationRoot = process.env.SFS_PUNCTUATION_EXTENSION_ROOT || path.join(path.dirname(root), "中西文字体替换浏览器扩展");
const spacingRoot = process.env.SFS_SPACING_EXTENSION_ROOT || path.join(path.dirname(root), "自动中西文间距浏览器扩展");

test("真实 MV3 的跨域转义 import 保留导入字体判断及动态变化", async () => {
  let reads = 0;
  const remote = http.createServer((request, response) => {
    response.setHeader("Content-Type", "text/css");
    if (request.url === "/parent.css") {
      reads++;
      response.end('@\\69mport "./imported.css";');
    } else response.end('.target{font-family:Arial}.design{font-family:CustomFont}');
  });
  await new Promise(resolve => remote.listen(0, "127.0.0.1", resolve));
  let context;
  try {
    context = await chromium.launchPersistentContext("", { headless: true, executablePath: chromium.executablePath(),
      args: ["--disable-extensions-except=" + root, "--load-extension=" + root] });
    const worker = context.serviceWorkers()[0] || await context.waitForEvent("serviceworker");
    await worker.evaluate(() => chrome.storage.sync.set({ targets: ["Arial"], replacement: "serif", customCSSOn: false }));
    fixtures.set("/escaped-import", '<!doctype html><html><head><link rel="stylesheet" href="http://127.0.0.1:' + remote.address().port + '/parent.css"></head><body><p id="text" class="target">Text</p><p id="design" class="design">Design</p></body></html>');
    const page = await context.newPage();
    await page.goto(origin + "/escaped-import");
    await marked(page, "text");
    await page.waitForFunction(() => document.getElementById("design").hasAttribute("data-sfs-preserve") === false);
    await page.waitForTimeout(250);
    assert.ok(reads >= 2, "已完成后台跨域读取");
    assert.equal(await page.locator("#design").getAttribute("data-sfs-replaced"), null);
    assert.equal(await family(page, "design"), "CustomFont");
    await page.locator("#text").evaluate(el => el.className = "design");
    await page.waitForFunction(() => !document.getElementById("text").hasAttribute("data-sfs-replaced"), null, { timeout: 1000 });
    assert.equal(await family(page, "text"), "CustomFont");
    await page.locator("#text").evaluate(el => el.className = "target");
    await marked(page, "text");
  } finally {
    await context?.close();
    await new Promise(resolve => remote.close(resolve));
  }
});

test("真实 MV3 的跨域 CSS 按 charset 声明及页面编码读取中文字体变量", async () => {
  let reads = 0;
  const bytes = Buffer.concat([Buffer.from('@charset "gbk";:root{--'), Buffer.from("d7d6cce5", "hex"),
    Buffer.from(':Arial}.target{font-family:var(--'), Buffer.from("d7d6cce5", "hex"), Buffer.from(')}')]);
  const remote = http.createServer((request, response) => {
    if (request.url === "/legacy") {
      response.setHeader("Content-Type", "text/html; charset=gbk");
      response.end('<!doctype html><link rel="stylesheet" href="http://localhost:' + remote.address().port + '/bare.css"><p id="text" class="target">Text</p>');
    } else {
      reads++;
      response.setHeader("Content-Type", "text/css");
      response.end(request.url === "/bare.css" ? bytes.subarray(Buffer.byteLength('@charset "gbk";')) : bytes);
    }
  });
  await new Promise(resolve => remote.listen(0, "127.0.0.1", resolve));
  let context;
  try {
    context = await chromium.launchPersistentContext("", { headless: true, executablePath: chromium.executablePath(),
      args: ["--disable-extensions-except=" + root, "--load-extension=" + root] });
    const worker = context.serviceWorkers()[0] || await context.waitForEvent("serviceworker");
    await worker.evaluate(() => chrome.storage.sync.set({ targets: ["Arial"], replacement: "serif", customCSSOn: false }));
    fixtures.set("/charset-variable", '<!doctype html><html><head><link rel="stylesheet" href="http://127.0.0.1:' + remote.address().port + '/font.css"></head><body><p id="text" class="target">Text</p></body></html>');
    const page = await context.newPage();
    await page.goto(origin + "/charset-variable");
    await marked(page, "text");
    await page.waitForTimeout(250);
    assert.ok(reads >= 2, "已完成后台跨域读取");
    await page.evaluate(() => document.documentElement.style.setProperty("--字体", "CustomFont"));
    await page.waitForFunction(() => !document.getElementById("text").hasAttribute("data-sfs-replaced"), null, { timeout: 1500 });
    assert.equal(await family(page, "text"), "CustomFont");
    await page.evaluate(() => document.documentElement.style.setProperty("--字体", "Arial"));
    await marked(page, "text");
    await page.goto("http://127.0.0.1:" + remote.address().port + "/legacy");
    assert.equal(await page.evaluate(() => document.characterSet), "GBK");
    await marked(page, "text");
    await page.waitForTimeout(250);
    assert.ok(reads >= 4, "页面编码场景已完成后台跨域读取");
    await page.evaluate(() => document.documentElement.style.setProperty("--字体", "CustomFont"));
    await page.waitForFunction(() => !document.getElementById("text").hasAttribute("data-sfs-replaced"), null, { timeout: 1500 });
    assert.equal(await family(page, "text"), "CustomFont");
    await page.evaluate(() => document.documentElement.style.setProperty("--字体", "Arial"));
    await marked(page, "text");
  } finally {
    await context?.close();
    await new Promise(resolve => remote.close(resolve));
  }
});

test("真实 MV3 的特殊子框架继承父站与显式端口规则，跨站框架按自身地址匹配", async () => {
  const context = await chromium.launchPersistentContext("", { headless: true, executablePath: chromium.executablePath(),
    args: ["--disable-extensions-except=" + root, "--load-extension=" + root] });
  try {
    const worker = context.serviceWorkers()[0] || await context.waitForEvent("serviceworker");
    const port = new URL(origin).port;
    await worker.evaluate(port => chrome.storage.sync.set({ enabled: true, targets: ["Arial"], replacement: "serif", customCSSOn: false,
      siteRules: [{ domain: "127.0.0.1:" + port, action: "force" }, { domain: "localhost:" + port, action: "off" }] }), port);
    fixtures.set("/special-frames", '<!doctype html><p id="parent" style="font-family:CustomFont">Parent</p>');
    fixtures.set("/ordinary-frame", '<!doctype html><p id="text" style="font-family:Arial">Ordinary</p>');
    const page = await context.newPage();
    await page.goto(origin + "/special-frames");
    await marked(page, "parent");
    await page.evaluate(async url => {
      const html = '<!doctype html><p id="text" style="font-family:CustomFont">Special</p>';
      for (const type of ["srcdoc", "blank", "blob", "data", "ordinary"]) {
        const frame = document.createElement("iframe");
        frame.name = type;
        if (type === "srcdoc") frame.srcdoc = html;
        else if (type === "blob") frame.src = URL.createObjectURL(new Blob([html], { type: "text/html" }));
        else if (type === "data") frame.src = "data:text/html," + encodeURIComponent(html);
        else if (type === "ordinary") frame.src = url;
        const loaded = new Promise(resolve => frame.onload = resolve);
        document.body.appendChild(frame);
        if (type === "blank") {
          frame.contentDocument.open(); frame.contentDocument.write(html); frame.contentDocument.close();
        }
        await loaded;
      }
    }, origin.replace("127.0.0.1", "localhost") + "/ordinary-frame");
    const frames = page.frames().filter(frame => frame !== page.mainFrame());
    assert.equal(frames.length, 5);
    for (const frame of frames.filter(frame => frame.name() !== "ordinary")) {
      await frame.waitForFunction(() => document.getElementById("text")?.hasAttribute("data-sfs-replaced"), null, { timeout: 1500 });
      assert.equal(await frame.locator("#text").evaluate(el => getComputedStyle(el).fontFamily), "serif", frame.name());
    }
    const ordinary = frames.find(frame => frame.name() === "ordinary");
    assert.equal(await ordinary.locator("#text").getAttribute("data-sfs-replaced"), null);
    assert.equal(await ordinary.locator("#text").evaluate(el => getComputedStyle(el).fontFamily), "Arial");
    await ordinary.evaluate(async () => {
      const frame = document.createElement("iframe");
      frame.name = "nested-srcdoc";
      frame.referrerPolicy = "no-referrer";
      frame.srcdoc = '<!doctype html><p id="text" style="font-family:CustomFont">Nested</p>';
      const loaded = new Promise(resolve => frame.onload = resolve);
      document.body.appendChild(frame);
      await loaded;
    });
    const nested = page.frames().find(frame => frame.name() === "nested-srcdoc");
    assert.ok(nested);
    await nested.waitForFunction(() => !document.documentElement.hasAttribute("data-sfs"));
    assert.equal(await nested.locator("#text").evaluate(el => getComputedStyle(el).fontFamily), "CustomFont");
    assert.equal(await nested.evaluate(() => document.referrer), "");
    await worker.evaluate(port => chrome.storage.sync.set({ siteRules: [{ domain: "127.0.0.1:" + port, action: "off" }] }), port);
    for (const frame of frames.filter(frame => frame.name() !== "ordinary")) {
      await frame.waitForFunction(() => !document.documentElement.hasAttribute("data-sfs"));
      assert.equal(await frame.locator("#text").evaluate(el => getComputedStyle(el).fontFamily), "CustomFont");
    }
    await ordinary.waitForFunction(() => document.getElementById("text").hasAttribute("data-sfs-replaced"));
    assert.equal(await ordinary.locator("#text").evaluate(el => getComputedStyle(el).fontFamily), "serif");
    await nested.waitForFunction(() => document.documentElement.hasAttribute("data-sfs"));
    assert.equal(await nested.locator("#text").getAttribute("data-sfs-replaced"), null);
    await worker.evaluate(port => chrome.storage.sync.set({ siteRules: [{ domain: "127.0.0.1:" + (Number(port) + 1), action: "force" }] }), port);
    for (const frame of frames.filter(frame => frame.name() !== "ordinary")) {
      await frame.waitForFunction(() => document.documentElement.hasAttribute("data-sfs"));
      assert.equal(await frame.locator("#text").getAttribute("data-sfs-replaced"), null, frame.name());
    }
  } finally { await context.close(); }
});

test("三个扩展真实 MV3 联合加载，分别关闭及恢复保持字体和间距", {
  skip: !fs.existsSync(path.join(punctuationRoot, "main-runtime.js")) || !fs.existsSync(path.join(spacingRoot, "manifest.json"))
}, async () => {
  const extensions = [root, punctuationRoot, spacingRoot].join(",");
  const context = await chromium.launchPersistentContext("", {
    headless: true,
    executablePath: chromium.executablePath(),
    args: ["--disable-extensions-except=" + extensions, "--load-extension=" + extensions]
  });
  try {
    const workerFor = async id => context.serviceWorkers().find(worker => new URL(worker.url()).host === id)
      || await context.waitForEvent("serviceworker", { predicate: worker => new URL(worker.url()).host === id });
    const mainWorker = await workerFor("doefliheofmpeflkdhphilngfnkjbnad");
    const punctuationWorker = await workerFor("bgihfdaiapfhjcpkaajdcplkkhfhmodg");
    const spacingWorker = await workerFor("dlndlmhceeebhebhcdmdnceagejkkejb");
    await spacingWorker.evaluate(() => chrome.storage.local.set({ settings: { enabled: true, siteRules: [] } }));
    await mainWorker.evaluate(() => chrome.storage.sync.set({ enabled: true, replacement: '"Times New Roman"', targets: ["Arial"], protectCode: true, protectIcons: true, ligatureLevel: "native", customCSSOn: false, autoSpacing: false, siteRules: [] }));
    await punctuationWorker.evaluate(() => chrome.storage.local.set({ settings: { enabled: true, font: "Courier New", groups: ["quotes", "ellipsis"], cjkMode: "off", siteRules: [] } }));
    fixtures.set("/joint-fonts", '<!doctype html><html><head><style>body{font:24px Arial,sans-serif;text-autospace:no-autospace}#text{font-family:Arial,sans-serif}#plain{font-family:Arial}#design{font-family:CustomFont}#code{font-family:Arial,sans-serif}</style></head><body><p id="text">AB“…”中文English2026</p><p id="plain">Plain“…”</p><p id="design">Design</p><code id="code">Code“…”</code></body></html>');
    const page = await context.newPage();
    await page.goto(origin + "/joint-fonts");
    const hasPunctuation = () => [...document.fonts].some(face => face.family.includes("Shared Punctuation Font"));
    await page.waitForFunction(hasPunctuation);
    await marked(page, "text");
    await page.waitForFunction(() => getComputedStyle(document.getElementById("text")).fontFamily === '"Times New Roman"');
    await page.waitForFunction(() => getComputedStyle(document.getElementById("plain")).fontFamily === '"Times New Roman"');
    assert.equal(await page.locator("#design").getAttribute("data-sfs-replaced"), null);
    assert.equal(await page.locator("#code").getAttribute("data-sfs-replaced"), null);
    assert.equal(await family(page, "code"), '"Shared Punctuation Font", Arial, sans-serif');

    const cdp = await context.newCDPSession(page);
    await cdp.send("DOM.enable");
    await cdp.send("CSS.enable");
    await page.evaluate(() => document.fonts.ready);
    const { root: documentRoot } = await cdp.send("DOM.getDocument");
    const { nodeId } = await cdp.send("DOM.querySelector", { nodeId: documentRoot.nodeId, selector: "#text" });
    const { fonts } = await cdp.send("CSS.getPlatformFontsForNode", { nodeId });
    assert.ok(fonts.some(font => font.familyName === "Times New Roman" && font.glyphCount > 0));
    assert.equal(fonts.some(font => font.familyName === "Courier New"), false);
    const { nodeId: codeId } = await cdp.send("DOM.querySelector", { nodeId: documentRoot.nodeId, selector: "#code" });
    const { fonts: codeFonts } = await cdp.send("CSS.getPlatformFontsForNode", { nodeId: codeId });
    assert.ok(codeFonts.some(font => font.familyName === "Arial" && font.glyphCount > 0));
    assert.ok(codeFonts.some(font => font.familyName === "Courier New" && font.glyphCount > 0));
    await cdp.detach();
    await page.waitForFunction(() => getComputedStyle(document.getElementById("text")).textAutospace === "normal");
    await spacingWorker.evaluate(() => chrome.storage.local.set({ settings: { enabled: false, siteRules: [] } }));
    await page.waitForFunction(() => getComputedStyle(document.getElementById("text")).textAutospace === "no-autospace");
    assert.equal(await family(page, "text"), '"Times New Roman"');
    await spacingWorker.evaluate(() => chrome.storage.local.set({ settings: { enabled: true, siteRules: [] } }));
    await page.waitForFunction(() => getComputedStyle(document.getElementById("text")).textAutospace === "normal");

    await punctuationWorker.evaluate(async () => {
      const { settings } = await chrome.storage.local.get("settings");
      await chrome.storage.local.set({ settings: { ...settings, font: [...Array.from({ length: 32 }, (_, i) => "Missing Font " + i), "Courier New"].join(",") } });
    });
    await page.waitForFunction(() => getComputedStyle(document.getElementById("code")).fontFamily.includes('"Shared Punctuation Font 33"'));
    assert.equal(await family(page, "text"), '"Times New Roman"');
    assert.equal(await page.locator("#text").getAttribute("data-sfs-replaced"), "1");
    assert.equal(await family(page, "code"), Array.from({ length: 33 }, (_, i) => '"Shared Punctuation Font' + (i ? ' ' + (i + 1) : '') + '"').join(", ") + ', Arial, sans-serif');
    await punctuationWorker.evaluate(async () => {
      const { settings } = await chrome.storage.local.get("settings");
      await chrome.storage.local.set({ settings: { ...settings, font: "Courier New" } });
    });
    await page.waitForFunction(() => getComputedStyle(document.getElementById("code")).fontFamily === '"Shared Punctuation Font", Arial, sans-serif');
    assert.equal(await family(page, "text"), '"Times New Roman"');

    await mainWorker.evaluate(() => chrome.storage.sync.set({ enabled: false }));
    await page.waitForFunction(() => !document.documentElement.hasAttribute("data-sfs"));
    assert.equal(await family(page, "text"), '"Shared Punctuation Font", Arial, sans-serif');
    assert.equal(await family(page, "plain"), '"Shared Punctuation Font", Arial');
    assert.equal(await page.evaluate(hasPunctuation), true);
    await mainWorker.evaluate(() => chrome.storage.sync.set({ enabled: true }));
    await marked(page, "text");
    await page.waitForFunction(() => getComputedStyle(document.getElementById("text")).fontFamily.includes("Times New Roman"));

    const setPunctuation = enabled => punctuationWorker.evaluate(async enabled => {
      const { settings } = await chrome.storage.local.get("settings");
      await chrome.storage.local.set({ settings: { ...settings, enabled } });
    }, enabled);
    await setPunctuation(false);
    await page.waitForFunction(() => ![...document.fonts].some(face => face.family.includes("Shared Punctuation Font")));
    await page.waitForFunction(() => getComputedStyle(document.getElementById("text")).fontFamily === '"Times New Roman"');
    assert.equal(await page.locator("#text").getAttribute("data-sfs-replaced"), "1");
    await page.waitForFunction(() => getComputedStyle(document.getElementById("code")).fontFamily === "Arial, sans-serif");
    await setPunctuation(true);
    await page.waitForFunction(hasPunctuation);
    await page.waitForFunction(() => getComputedStyle(document.getElementById("code")).fontFamily === '"Shared Punctuation Font", Arial, sans-serif');
    assert.equal(await family(page, "text"), '"Times New Roman"');
    assert.equal(await page.locator("#text").getAttribute("data-sfs-replaced"), "1");
    await setPunctuation(false);
    await mainWorker.evaluate(() => chrome.storage.sync.set({ enabled: false }));
    await page.waitForFunction(() => !document.documentElement.hasAttribute("data-sfs"));
    await page.waitForFunction(() => getComputedStyle(document.getElementById("text")).fontFamily === "Arial, sans-serif");
    assert.equal(await page.locator("#design").getAttribute("data-sfs-replaced"), null);
  } finally {
    await context.close();
  }
});

test("交错读取设置时只应用最后一次结果", async () => {
  const page = await pageFor('<p id="text" style="font-family:Arial">Text</p>', base);
  await marked(page, "text");
  await page.evaluate(async () => {
    let calls = 0;
    let done;
    const slow = new Promise(resolve => { done = resolve; });
    chrome.storage.sync.get = async () => {
      const snapshot = structuredClone(__store);
      if (calls++ === 0) {
        await new Promise(resolve => setTimeout(resolve, 150));
        done();
      }
      return snapshot;
    };
    await __change({ enabled: false });
    await __change({ enabled: true });
    await slow;
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  });
  assert.equal(await page.locator("#text").getAttribute("data-sfs-replaced"), "1");
  assert.deepEqual(page.__errors, []);
  await page.close();
});

// 真实存储、弹窗与交互复用同一扩展会话。
test("真实 MV3 存储、弹窗及状态联动", async t => {
  const id = "doefliheofmpeflkdhphilngfnkjbnad";
  let context, settings, stateServer, stateOrigin;
  stateServer = http.createServer((req, res) => {
    res.setHeader("content-type", "text/html; charset=utf-8");
    res.end('<style>#t{font-family:Arial}#t:focus,#t:hover,#c:checked + #t{font-family:Georgia}</style><input id=c type=checkbox><p id=t tabindex=0>ABC中文</p>');
  });
  await new Promise(resolve => stateServer.listen(0, "127.0.0.1", resolve));
  stateOrigin = "http://127.0.0.1:" + stateServer.address().port;
  context = await chromium.launchPersistentContext("", { headless: true, executablePath: chromium.executablePath(),
    args: ["--disable-extensions-except=" + root, "--load-extension=" + root] });
  context.setDefaultTimeout(5000);
  settings = await context.newPage();
  await settings.goto("chrome-extension://" + id + "/options.html");
  await settings.waitForFunction(() => !document.getElementById("save").disabled);
  t.afterEach(async () => {
    for (const page of context.pages()) if (page !== settings) await page.close();
  });
  try {
await t.test("真实 MV3 加载、隔离内容脚本与同步存储联动", async () => {
  await settings.evaluate(() => chrome.storage.sync.clear());
  const worker = context.serviceWorkers()[0] || await context.waitForEvent("serviceworker");
  const id = new URL(worker.url()).host;
  assert.equal(id, "doefliheofmpeflkdhphilngfnkjbnad");
  const manifest = JSON.parse(fs.readFileSync(path.join(root, "manifest.json"), "utf8"));
  assert.equal(await worker.evaluate(() => chrome.runtime.getManifest().version), manifest.version);
  const port = new URL(origin).port;
  await worker.evaluate(({ port, base }) => chrome.storage.sync.set({
    ...base, siteRules: [{ domain: "127.0.0.1:" + port }]
  }), { port, base });
  fixtures.set("/real-case", '<!doctype html><html><head></head><body><p id="text" style="font-family:CustomFont">Text</p></body></html>');
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.goto(origin + "/real-case");
  await marked(page, "text");
  assert.equal(await family(page, "text"), "serif");
  await worker.evaluate(port => chrome.storage.sync.set({ siteRules: [{ domain: "127.0.0.1:" + (Number(port) + 1) }] }), port);
  await marked(page, "text", false);
  assert.equal(await family(page, "text"), "CustomFont");
  const options = await context.newPage();
  await options.goto("chrome-extension://" + id + "/options.html");
  await options.waitForFunction(() => !document.getElementById("save").disabled);
  await options.locator("#customCSS").fill("\u0001\\".repeat(6000));
  await options.locator("#save").click();
  await options.waitForFunction(() => !document.getElementById("save").disabled && document.getElementById("status").textContent);
  assert.ok((await options.locator("#status").getAttribute("class")).includes("success"));
  assert.equal(await options.evaluate(async () => SFS.assembleCustomCSS(await chrome.storage.sync.get(null))), "\u0001\\".repeat(6000));
  assert.deepEqual(errors, []);
});

await t.test("真实 MV3 在严格 CSP 中跟踪字体属性并恢复被页面移除的自定义 CSS", async () => {
  await settings.evaluate(() => chrome.storage.sync.clear());
  const worker = context.serviceWorkers()[0] || await context.waitForEvent("serviceworker");
  await worker.evaluate(base => chrome.storage.sync.set(base), base);
  fixtures.set("/strict-attributes", {
    csp: "default-src 'self'; script-src 'self'; style-src 'self'",
    html: '<!doctype html><html><head><link rel="stylesheet" href="/attribute-font.css"></head><body><p id="text" data-font="Arial">Text</p></body></html>'
  });
  const page = await context.newPage();
  await page.goto(origin + "/strict-attributes");
  await marked(page, "text");
  assert.equal(await family(page, "text"), "serif");
  await page.locator("#text").evaluate(el => el.setAttribute("data-font", "CustomFont"));
  await marked(page, "text", false);
  assert.equal(await family(page, "text"), "CustomFont");
  await page.locator("#text").evaluate(el => el.setAttribute("data-font", "Arial"));
  await marked(page, "text");
  const customCSS = '#text{font-family:monospace!important}';
  await worker.evaluate(customCSS => chrome.storage.sync.set({ customCSSOn: true, customCSS }), customCSS);
  await page.waitForFunction(() => !!document.getElementById("sfs-custom-style"));
  await page.evaluate(() => {
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = "/attribute-font.css";
    const head = document.createElement("head");
    head.appendChild(link);
    document.head.replaceWith(head);
  });
  await page.waitForFunction(() => document.getElementById("sfs-custom-style")?.textContent.includes("monospace"));
  assert.equal(await family(page, "text"), "monospace");
  await worker.evaluate(() => chrome.storage.sync.set({ enabled: false }));
  await page.waitForFunction(() => !document.documentElement.hasAttribute("data-sfs"));
  assert.equal(await family(page, "text"), "Arial");
});

await t.test("真实 MV3 在 document.open 重写页面后继续替换、保护及跟踪输入方向", async () => {
  await settings.evaluate(() => chrome.storage.sync.clear());
  const worker = context.serviceWorkers()[0] || await context.waitForEvent("serviceworker");
  await worker.evaluate(() => chrome.storage.sync.set({ enabled: true, targets: ["Arial"], replacement: "serif", customCSSOn: false, ligatureLevel: "native" }));
  fixtures.set("/rewritten-document", '<!doctype html><p id="text" style="font-family:Arial">Before</p>');
  const page = await context.newPage();
  await page.goto(origin + "/rewritten-document");
  await marked(page, "text");
  await page.evaluate(() => {
    document.open();
    document.write('<!doctype html><style>.target{font-family:Arial}.design{font-family:CustomFont}textarea:dir(ltr){font-family:Arial}textarea:dir(rtl){font-family:CustomFont}</style><p id="text" class="target">After</p><code id="code" class="target">Code</code><textarea id="edit" dir="auto">abc</textarea>');
    document.close();
  });
  await page.waitForFunction(() => document.getElementById("text")?.hasAttribute("data-sfs-replaced"), null, { timeout: 1500 });
  assert.equal(await family(page, "text"), "serif");
  assert.equal(await page.locator("#code").getAttribute("data-sfs-replaced"), null);
  assert.equal(await family(page, "code"), "Arial");
  await marked(page, "edit");
  await page.locator("#edit").evaluate(el => { el.value = "مرحبا"; el.dispatchEvent(new InputEvent("input", { bubbles: true })); });
  await page.waitForFunction(() => !document.getElementById("edit").hasAttribute("data-sfs-replaced"), null, { timeout: 1500 });
  assert.equal(await family(page, "edit"), "CustomFont");
  await page.locator("#edit").evaluate(el => { el.value = "abc"; el.dispatchEvent(new InputEvent("input", { bubbles: true })); });
  await marked(page, "edit");
  await worker.evaluate(() => chrome.storage.sync.set({ enabled: false }));
  await page.waitForFunction(() => !document.documentElement.hasAttribute("data-sfs"));
  assert.equal(await family(page, "text"), "Arial");
  await page.evaluate(() => {
    const html = document.createElement("html");
    html.innerHTML = '<head></head><body><p id="text" style="font-family:Arial">Replaced root</p></body>';
    document.documentElement.replaceWith(html);
  });
  await page.waitForTimeout(100);
  assert.equal(await page.locator("#sfs-style, #sfs-custom-style, [data-sfs-replaced]").count(), 0);
  await worker.evaluate(() => chrome.storage.sync.set({ enabled: true }));
  await marked(page, "text");
  assert.equal(await family(page, "text"), "serif");
});

await t.test("真实同步存储复用大段 CSS，网站规则分块往返，弹窗仅更新全局字段", async () => {
  const result = await settings.evaluate(async () => {
    await chrome.storage.sync.clear();
    const css = "/*" + "x".repeat(56000) + "*/";
    const rules = Array.from({ length: 50 }, (_, i) => ({ domain: "site" + i + ".example.com", action: "inherit" }));
    rules[0].customCSSMode = "site"; rules[0].customCSS = "body{color:red}";
    await SFS.writeSettings(chrome.storage.sync, () => ({ enabled: true, siteRules: rules, customCSS: css }));
    const first = await chrome.storage.sync.get(null);
    await SFS.writeSettings(chrome.storage.sync, () => ({ enabled: false, siteRules: rules, customCSS: css }));
    const second = await chrome.storage.sync.get(null);
    return { first: first.customCSSChunks, second: second.customCSSChunks, ruleChunks: second.siteRulesChunks,
      rules: SFS.normalizeSettings(second).siteRules, bytes: await chrome.storage.sync.getBytesInUse(null) };
  });
  assert.deepEqual(result.first, result.second);
  assert.ok(result.ruleChunks.count > 1);
  assert.equal(result.rules.length, 50);
  assert.equal(result.rules[0].customCSS, "body{color:red}");
  await settings.evaluate(async () => {
    await chrome.storage.sync.clear();
    const original = "/* 原内容 */body{color:black}";
    await SFS.writeSettings(chrome.storage.sync, () => ({ enabled: true, customCSS: original }));
    const baseline = SFS.normalizeSettings(await chrome.storage.sync.get(null));
    await Promise.all([
      SFS.writeSettings(chrome.storage.sync, () => ({ customCSS: "body{color:red}" })),
      SFS.writeSettings(chrome.storage.sync, latest => SFS.mergeDraft(baseline, { ...baseline, enabled: false }, latest))
    ]);
    const stored = await chrome.storage.sync.get(null);
    if (SFS.assembleCustomCSS(stored) !== "body{color:red}" || stored.enabled !== false) throw new Error("并发保存覆盖了独立修改");
    await SFS.writeSettings(chrome.storage.sync, () => ({ enabled: false, siteRules: baseline.siteRules, customCSS: "/*" + "x".repeat(56000) + "*/" }));
  });
  const beforePopup = await settings.evaluate(() => chrome.storage.sync.get("customCSSChunks"));
  const popup = await context.newPage();
  await popup.goto("chrome-extension://" + id + "/popup.html");
  await popup.waitForFunction(() => document.getElementById("global-state").textContent !== "读取中");
  await popup.locator("#enabled").check();
  await popup.waitForFunction(() => document.getElementById("status").textContent === "已保存");
  const stored = await settings.evaluate(() => chrome.storage.sync.get(null));
  assert.equal(stored.enabled, true);
  assert.deepEqual(stored.customCSSChunks, beforePopup.customCSSChunks);
  await popup.close();
  await settings.evaluate(async () => {
    await SFS.writeSettings(chrome.storage.sync, () => ({ siteRules: [], customCSS: "" }));
    const stored = await chrome.storage.sync.get(null);
    if (Object.keys(stored).some(key => key.startsWith(SFS.RULE_PREFIX) || key.startsWith(SFS.SITE_CC_PREFIX))) throw new Error("旧分块未释放");
  });
});

await t.test("设置页合并其他窗口的开关及网站规则，默认端口弹窗编辑原规则", async () => {
  await settings.evaluate(() => chrome.storage.sync.set({ enabled: true, siteRules: [{ domain: "example.com:443", action: "off" }] }));
  await settings.reload();
  await settings.waitForFunction(() => !document.getElementById("save").disabled);
  await settings.locator("#replacement").fill("Georgia");
  await settings.evaluate(() => chrome.storage.sync.set({ enabled: false, siteRules: [
    { domain: "example.com:443", action: "off" }, { domain: "new.example.com", action: "inherit" }
  ] }));
  await settings.locator("#save").click();
  await settings.waitForFunction(() => !document.getElementById("save").disabled && document.getElementById("status").classList.contains("success"));
  assert.equal(await settings.evaluate(async () => (await chrome.storage.sync.get("enabled")).enabled), false);
  assert.equal(await settings.locator(".site-rule-row").count(), 2);
  const popup = await context.newPage();
  await popup.addInitScript(() => { chrome.tabs.query = async () => [{ url: "https://example.com/" }]; });
  await popup.goto("chrome-extension://" + id + "/popup.html");
  await popup.waitForFunction(() => document.getElementById("host").textContent === "example.com");
  await popup.locator('input[name="site-mode"][value="force"]').click();
  await popup.waitForFunction(() => document.getElementById("status").textContent === "已保存");
  const rules = await settings.evaluate(async () => SFS.normalizeSettings(await chrome.storage.sync.get(null)).siteRules);
  assert.equal(rules.length, 2); assert.equal(rules[0].action, "force");
  // 设置页持有旧快照时，让弹窗同时修改全局开关，两个入口必须共同排队。
  await settings.locator("#replacement").fill("Courier New");
  await settings.evaluate(() => {
    const get = chrome.storage.sync.get.bind(chrome.storage.sync);
    chrome.storage.sync.get = async (...args) => {
      const snapshot = await get(...args);
      chrome.storage.sync.get = get;
      await new Promise(resolve => { window.releaseRead = resolve; });
      return snapshot;
    };
  });
  await settings.locator("#save").click();
  await settings.waitForFunction(() => !!window.releaseRead);
  await popup.locator("#enabled").check();
  await settings.evaluate(() => releaseRead());
  await settings.waitForFunction(() => !document.getElementById("save").disabled);
  await popup.waitForFunction(() => !document.getElementById("enabled").disabled);
  const concurrent = await settings.evaluate(() => chrome.storage.sync.get(["enabled", "replacement"]));
  assert.equal(concurrent.enabled, true); assert.equal(concurrent.replacement, "Courier New");
  await popup.close();
});

await t.test("纯 CSS 聚焦、悬停及勾选切换重新判断字体，退出状态恢复替换", async () => {
  await settings.evaluate(async () => {
    await chrome.storage.sync.clear();
    await chrome.storage.sync.set({ enabled: true, replacement: "Courier New", targets: ["Arial"], customCSSOn: false });
  });
  const page = await context.newPage(); await page.goto(stateOrigin);
  const marked = value => page.waitForFunction(value => (document.getElementById("t").getAttribute("data-sfs-replaced") === "1") === value, value);
  await marked(true);
  await page.locator("#t").focus(); await marked(false);
  assert.equal(await page.locator("#t").evaluate(node => getComputedStyle(node).fontFamily), "Georgia");
  await page.locator("#t").evaluate(node => node.blur()); await marked(true);
  await page.locator("#t").hover(); await marked(false);
  await page.mouse.move(0, 0); await marked(true);
  await page.locator("#c").check(); await marked(false);
  await page.locator("#c").uncheck(); await marked(true);
  await page.close();
});

  } finally { await context?.close(); if (stateServer) await new Promise(resolve => stateServer.close(resolve)); }
});
