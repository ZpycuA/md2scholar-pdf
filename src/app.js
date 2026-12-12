/* =========================================================================
   md2scholar · 应用逻辑
   单文件浏览器端学术排版工具
   ========================================================================= */
(function () {
'use strict';

/* =========================================================================
   常量
   ========================================================================= */
const Z_ITEM_TYPES = {
  zDefinition: '定义',
  zTheorem:    '定理',
  zCorollary:  '推论',
  zLemma:      '引理',
  zExample:    '例',
  zTip:        '点拨'
};

const Z_META_TAGS = {
  zTitle:  'title',
  zAuthor: 'author',
  zNote:   'note',
  zHeader: 'header',
  zFooter: 'footer'
};

const ALL_Z_TAGS = Object.keys(Z_META_TAGS).concat(Object.keys(Z_ITEM_TYPES));
const Z_TAG_BY_LOWER = new Map(ALL_Z_TAGS.map(t => [t.toLowerCase(), t]));

const SERIF = '"Latin Modern Roman","Times New Roman","Songti SC","SimSun","STSong",serif';
const SANS  = '"Helvetica Neue",Helvetica,"PingFang SC","Microsoft YaHei",Arial,sans-serif';

const STORE_KEY = 'md2scholar.v2';
const LEGACY_STORE_KEY = 'academic-md-tool.v1';
const DB_NAME = 'md2scholar-files';
const DB_STORE = 'kv';

const Z_MARK_OPEN  = '\uE000';
const Z_MARK_CLOSE = '\uE001';
const Z_MARK_RE = new RegExp(Z_MARK_OPEN + '(\\d+)' + Z_MARK_CLOSE, 'g');

const PROTECT_OPEN  = '\uE100';
const PROTECT_CLOSE = '\uE101';
const PROTECT_RE = new RegExp(PROTECT_OPEN + '(\\d+)' + PROTECT_CLOSE, 'g');

const PAGE = { w: 210, h: 297, margin: 20, contentW: 170, contentH: 257 };
const MAX_ZOOM = 2;
const MIN_ZOOM = 0.35;

const DENSITY = {
  loose:   { scale: 1.06, lh: 1.95 },
  normal:  { scale: 1.00, lh: 1.80 },
  compact: { scale: 0.92, lh: 1.66 },
  tight:   { scale: 0.84, lh: 1.52 }
};

const GREEK = {
  'α':'alpha','β':'beta','γ':'gamma','δ':'delta','ε':'epsilon','ζ':'zeta',
  'η':'eta','θ':'theta','ι':'iota','κ':'kappa','λ':'lambda','μ':'mu',
  'ν':'nu','ξ':'xi','ο':'omicron','π':'pi','ρ':'rho','σ':'sigma','τ':'tau',
  'υ':'upsilon','φ':'phi','χ':'chi','ψ':'psi','ω':'omega',
  'Α':'alpha','Β':'beta','Γ':'gamma','Δ':'delta','Ε':'epsilon','Ζ':'zeta',
  'Η':'eta','Θ':'theta','Ι':'iota','Κ':'kappa','Λ':'lambda','Μ':'mu',
  'Ν':'nu','Ξ':'xi','Ο':'omicron','Π':'pi','Ρ':'rho','Σ':'sigma','Τ':'tau',
  'Υ':'upsilon','Φ':'phi','Χ':'chi','Ψ':'psi','Ω':'omega'
};

const HTML_BLOCK_TAGS = new Set([
  'div','section','article','aside','details','summary','figure','figcaption',
  'header','footer','main','nav','span','p','table','thead','tbody','tfoot','tr','td','th',
  'ul','ol','li','blockquote','dl','dt','dd','fieldset','form','label'
]);
const INLINE_HTML_CONTAINERS = new Set(['span','p','label']);
const VOID_TAGS = new Set(['area','base','br','col','embed','hr','img','input','link','meta','param','source','track','wbr']);

const MD_SIGNS = /(\*\*|__|~~|`|\$|\[[^\]]*\]\(|^\s*#{1,6}\s|^\s*[-*+]\s|^\s*\d+\.\s|^\s*>)/m;

/* =========================================================================
   小工具
   ========================================================================= */
const $ = id => document.getElementById(id);
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

const escapeHtml = s => String(s == null ? '' : s)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;')
  .replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const escapeAttr = escapeHtml;

const collator = (() => {
  try { return new Intl.Collator('zh-Hans-CN', { sensitivity: 'base', numeric: true }); }
  catch (e) { return null; }
})();

/* 1mm = 多少 CSS px（实测） */
const MM = (() => {
  const d = document.createElement('div');
  d.style.cssText = 'width:100mm;height:0;position:absolute;left:-99999px;top:0;visibility:hidden';
  document.body.appendChild(d);
  const px = d.getBoundingClientRect().width / 100;
  d.remove();
  return px || 3.7795;
})();

const CONTENT_W_PX = PAGE.contentW * MM;
const CONTENT_H_PX = PAGE.contentH * MM;

/* 罗马数字 */
const ROMAN = [[1000,'m'],[900,'cm'],[500,'d'],[400,'cd'],[100,'c'],[90,'xc'],
               [50,'l'],[40,'xl'],[10,'x'],[9,'ix'],[5,'v'],[4,'iv'],[1,'i']];
function romanize(n) {
  let s = '';
  for (const [v, sym] of ROMAN) { while (n >= v) { s += sym; n -= v; } }
  return s || 'i';
}

function normalizeSpace(s) { return String(s || '').replace(/\s+/g, ' ').trim(); }

function plainText(el) {
  if (!el) return '';
  const c = el.cloneNode(true);
  c.querySelectorAll('.katex-mathml, script, style').forEach(n => n.remove());
  return normalizeSpace(c.textContent || '');
}

function applyDocMetrics(el) {
  if (!el) return;
  el.style.fontFamily = 'var(--doc-font)';
  el.style.fontSize = settings.size + 'px';
  el.style.lineHeight = String(settings.lh);
}

function trimTermPunct(s) {
  return String(s || '')
    .replace(/^[\s，。、；：,.;:!?！？"'“”‘’（）()\[\]【】《》〈〉—–\-]+/g, '')
    .replace(/[\s，。、；：,.;:!?！？"'“”‘’（）()\[\]【】《》〈〉—–\-]+$/g, '')
    .trim();
}

function makeText(s) { return document.createTextNode(s); }

function directChild(el, selector) {
  if (!el) return null;
  for (const child of el.children || []) {
    try { if (child.matches && child.matches(selector)) return child; }
    catch (e) { /* 忽略 */ }
  }
  return null;
}

/* =========================================================================
   DOM
   ========================================================================= */
const editor      = $('editor');
const pagesEl     = $('pages');
const previewPane = document.querySelector('.preview-pane');
const previewScroll = $('previewScroll');
const statEl      = $('editorStats');
const cursorEl    = $('cursorPos');
const pageCountEl = $('pageCount');
const saveDot     = $('saveDot');
const saveText    = $('saveText');
const renderTimeEl = $('renderTime');
const diagText    = $('diagText');
const btnDiag     = $('btnDiag');
const settingsPanel = $('settingsPanel');
const drawerBackdrop = $('drawerBackdrop');
const modalBackdrop = $('modalBackdrop');
const modalTitle = $('modalTitle');
const modalSub = $('modalSub');
const modalBody = $('modalBody');
const modalFoot = $('modalFoot');
const toastsEl = $('toasts');
const appEl = $('app');

/* =========================================================================
   设置与状态
   ========================================================================= */
const DEFAULT_SETTINGS = {
  size: 15,
  lh: 1.55,
  font: 'serif',
  itemLayout: 'runin',
  cover: true,
  toc: true,
  tocItems: false,
  hf: true,
  pageNum: true,
  numbering: 'shared',
  refStyle: 'full',
  index: true,
  indexSort: 'pinyin',
  indexGroups: true,
  indexCols: 2,
  indexDensity: 'normal',
  theme: 'light',
  mode: 'split',
  editorWidth: 42,
  previewZoom: 'fit'
};

const settings = Object.assign({}, DEFAULT_SETTINGS);

let indexExcluded = new Set();
let lastIndexEntries = [];
let lastIndexSignature = '';
let lastAnchorSignature = '';

let zNodes = [];
let zNodeSeq = 0;
let protectTokens = [];
let currentAnchors = new Map();
let diagnostics = [];
let mathErrors = [];
let renderPending = false;
let renderTimer = null;
let autosaveTimer = null;
let currentScale = 1;
let currentPageCount = 0;

let docName = '未命名.md';
let fileDirty = false;
let fileHandle = null;
let hasFileSystem = typeof window.showSaveFilePicker === 'function';
let hasOpenFileSystem = typeof window.showOpenFilePicker === 'function';

const mathCache = new Map();
const zBodyCache = new Map();
const MAX_MATH_CACHE = 5000;
const MAX_Z_CACHE = 700;

const ZOOM_SUPPORTED = (() => {
  const d = document.createElement('div');
  d.style.zoom = '0.5';
  return d.style.zoom === '0.5';
})();

/* =========================================================================
   诊断
   ========================================================================= */
function resetDiagnostics() {
  diagnostics = [];
  mathErrors = [];
}

function addDiag(kind, message, level) {
  const msg = String(message || '').trim();
  if (!msg) return;
  if (diagnostics.some(d => d.kind === kind && d.message === msg)) return;
  diagnostics.push({ kind, message: msg, level: level || (kind === 'ref' || kind === 'anchor' ? 'warn' : 'error') });
}

function updateDiagUI() {
  if (!btnDiag) return;
  const n = diagnostics.length;
  btnDiag.classList.toggle('has-issues', n > 0);
  const use = btnDiag.querySelector('use');
  if (use) use.setAttribute('href', n > 0 ? '#i-alert' : '#i-check');
  diagText.textContent = n ? n + ' 个问题' : '无问题';
  btnDiag.title = n ? '发现 ' + n + ' 个问题，点击查看' : '文档检查通过';
}

/* =========================================================================
   通知
   ========================================================================= */
function toast(message, kind, ms) {
  if (!toastsEl) return;
  const el = document.createElement('div');
  el.className = 'toast' + (kind ? ' ' + kind : '');
  el.textContent = message;
  toastsEl.appendChild(el);
  const ttl = ms || (kind === 'error' ? 5200 : 3200);
  setTimeout(() => {
    el.classList.add('leaving');
    setTimeout(() => el.remove(), 240);
  }, ttl);
}

/* =========================================================================
   存储：自动保存 / 恢复
   ========================================================================= */
function snapshot() {
  return {
    v: 2,
    text: editor.value,
    settings: Object.assign({}, settings),
    indexExcluded: Array.from(indexExcluded),
    docName,
    fileDirty,
    cursor: { start: editor.selectionStart, end: editor.selectionEnd },
    savedAt: Date.now()
  };
}

function setSaveState(kind, text) {
  if (!saveDot || !saveText) return;
  saveDot.className = 'dot' + (kind === 'saving' ? ' saving' : kind === 'error' ? ' error' : '');
  saveText.textContent = text;
  const drawerState = $('drawerSaveState');
  if (drawerState) drawerState.textContent = text;
}

function timeString(ts) {
  try {
    return new Date(ts).toLocaleTimeString('zh-CN', { hour12: false });
  } catch (e) { return ''; }
}

function saveCache() {
  try {
    const data = snapshot();
    localStorage.setItem(STORE_KEY, JSON.stringify(data));
    setSaveState('ok', '已自动保存 · ' + timeString(data.savedAt));
    return true;
  } catch (e) {
    console.warn('自动保存失败', e);
    setSaveState('error', '自动保存失败（缓存已满或被禁用）');
    return false;
  }
}

function scheduleAutosave() {
  setSaveState('saving', '正在保存…');
  clearTimeout(autosaveTimer);
  autosaveTimer = setTimeout(saveCache, 850);
}

function loadCache() {
  try {
    let raw = localStorage.getItem(STORE_KEY);
    if (!raw) raw = localStorage.getItem(LEGACY_STORE_KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch (e) {
    return null;
  }
}

function mergeSettings(data) {
  if (!data || typeof data !== 'object') return;
  const s = data.settings && typeof data.settings === 'object' ? data.settings : data;
  const pick = (key, ok, fallback) => {
    if (s[key] === undefined || s[key] === null) return fallback;
    return ok(s[key]) ? s[key] : fallback;
  };
  settings.size = clamp(parseFloat(pick('size', v => !isNaN(+v), settings.size)) || 15, 12, 18);
  settings.lh = clamp(parseFloat(pick('lh', v => !isNaN(+v), settings.lh)) || 1.55, 1.2, 2);
  settings.font = pick('font', v => v === 'serif' || v === 'sans', settings.font);
  settings.itemLayout = pick('itemLayout', v => ['runin','hang','align'].includes(v), settings.itemLayout);
  settings.cover = !!pick('cover', () => true, settings.cover);
  settings.toc = !!pick('toc', () => true, settings.toc);
  settings.tocItems = !!pick('tocItems', () => true, settings.tocItems);
  settings.hf = !!pick('hf', () => true, settings.hf);
  settings.pageNum = !!pick('pageNum', () => true, settings.pageNum);
  settings.numbering = pick('numbering', v => v === 'shared' || v === 'perType', settings.numbering);
  settings.refStyle = pick('refStyle', v => v === 'full' || v === 'num', settings.refStyle);
  settings.index = !!pick('index', () => true, settings.index);
  settings.indexSort = pick('indexSort', v => ['pinyin','initial','unicode','source'].includes(v), settings.indexSort);
  settings.indexGroups = !!pick('indexGroups', () => true, settings.indexGroups);
  settings.indexCols = clamp(parseInt(pick('indexCols', v => !isNaN(+v), settings.indexCols), 10) || 2, 1, 3);
  settings.indexDensity = pick('indexDensity', v => !!DENSITY[v], settings.indexDensity);
  settings.theme = pick('theme', v => v === 'light' || v === 'dark', settings.theme);
  settings.mode = pick('mode', v => ['editor','split','preview'].includes(v), settings.mode);
  settings.editorWidth = clamp(parseFloat(pick('editorWidth', v => !isNaN(+v), settings.editorWidth)) || 42, 24, 72);
  if (s.previewZoom === 'fit') settings.previewZoom = 'fit';
  else if (s.previewZoom !== undefined) {
    const z = parseFloat(s.previewZoom);
    settings.previewZoom = isNaN(z) ? 'fit' : clamp(z, MIN_ZOOM, MAX_ZOOM);
  }
}

function restore() {
  const data = loadCache();
  if (!data) return false;
  if (typeof data.text === 'string') editor.value = data.text;
  mergeSettings(data);
  if (Array.isArray(data.indexExcluded)) {
    indexExcluded = new Set(data.indexExcluded.filter(t => typeof t === 'string'));
  }
  if (typeof data.docName === 'string' && data.docName.trim()) docName = data.docName;
  if (typeof data.fileDirty === 'boolean') fileDirty = data.fileDirty;
  if (data.cursor && typeof data.cursor.start === 'number') {
    const start = clamp(data.cursor.start, 0, editor.value.length);
    const end = clamp(typeof data.cursor.end === 'number' ? data.cursor.end : start, start, editor.value.length);
    try { editor.selectionStart = start; editor.selectionEnd = end; } catch (e) { /* 忽略 */ }
  }
  return true;
}

/* ---------- IndexedDB：记住上次文件句柄 ---------- */
function openDB() {
  return new Promise((resolve, reject) => {
    if (!window.indexedDB) { reject(new Error('no indexedDB')); return; }
    let req;
    try { req = indexedDB.open(DB_NAME, 1); } catch (e) { reject(e); return; }
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(DB_STORE)) db.createObjectStore(DB_STORE);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function idbSet(key, value) {
  try {
    const db = await openDB();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(DB_STORE, 'readwrite');
      tx.objectStore(DB_STORE).put(value, key);
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch (e) { /* 忽略 */ }
}

async function idbGet(key) {
  try {
    const db = await openDB();
    const value = await new Promise((resolve, reject) => {
      const tx = db.transaction(DB_STORE, 'readonly');
      const req = tx.objectStore(DB_STORE).get(key);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return value;
  } catch (e) { return null; }
}

async function rememberFileHandle(handle) {
  if (!handle) return;
  await idbSet('lastFile', { handle, name: handle.name, at: Date.now() });
}

async function tryRestoreFileHandle() {
  if (!hasFileSystem && !hasOpenFileSystem) return;
  const rec = await idbGet('lastFile');
  if (!rec || !rec.handle) return;
  try {
    const perm = await rec.handle.queryPermission({ mode: 'readwrite' });
    if (perm === 'granted') {
      fileHandle = rec.handle;
      if (rec.handle.name) {
        docName = rec.handle.name;
        updateDocName();
      }
    }
  } catch (e) { /* 忽略 */ }
}

/* =========================================================================
   Markdown / KaTeX
   ========================================================================= */
const KATEX_MACROS = {
  '\\RR': '\\mathbb{R}', '\\NN': '\\mathbb{N}', '\\ZZ': '\\mathbb{Z}',
  '\\QQ': '\\mathbb{Q}', '\\CC': '\\mathbb{C}', '\\FF': '\\mathbb{F}',
  '\\dd': '\\mathrm{d}', '\\ee': '\\mathrm{e}'
};

function cachedMath(tex, display) {
  const key = (display ? 'D:' : 'I:') + tex;
  const hit = mathCache.get(key);
  if (hit) {
    if (hit.error) mathErrors.push(hit.error);
    return hit.html;
  }
  let html, error = null;
  if (!window.katex || typeof katex.renderToString !== 'function') {
    html = '<span class="math-error" title="KaTeX 未加载">' + escapeHtml(tex) + '</span>';
    error = { tex, message: 'KaTeX 未加载' };
    mathErrors.push(error);
  } else {
    try {
      html = katex.renderToString(tex, {
        displayMode: !!display,
        throwOnError: true,
        strict: 'ignore',
        trust: false,
        macros: KATEX_MACROS
      });
    } catch (e) {
      const msg = e && e.message ? e.message : String(e);
      html = '<span class="math-error" title="' + escapeAttr(msg) + '">' + escapeHtml(tex) + '</span>';
      error = { tex, message: msg };
      mathErrors.push(error);
    }
  }
  if (mathCache.size > MAX_MATH_CACHE) {
    const first = mathCache.keys().next().value;
    mathCache.delete(first);
  }
  mathCache.set(key, { html, error });
  return html;
}

function setupMarked() {
  if (!window.marked) return;

  const mathBlock = {
    name: 'mathBlock', level: 'block',
    start(src) { const i = src.indexOf('$$'); return i < 0 ? undefined : i; },
    tokenizer(src) {
      const m = /^\$\$([\s\S]+?)\$\$/.exec(src);
      if (m) return { type: 'mathBlock', raw: m[0], text: m[1] };
    },
    renderer(tok) { return '<div class="math-display">' + cachedMath(tok.text, true) + '</div>'; }
  };

  const mathBracket = {
    name: 'mathBracket', level: 'inline',
    start(src) { const i = src.indexOf('\\['); return i < 0 ? undefined : i; },
    tokenizer(src) {
      const m = /^\\\[([\s\S]+?)\\\]/.exec(src);
      if (m) return { type: 'mathBracket', raw: m[0], text: m[1] };
    },
    renderer(tok) { return cachedMath(tok.text, true); }
  };

  const mathInline = {
    name: 'mathInline', level: 'inline',
    start(src) { const i = src.indexOf('$'); return i < 0 ? undefined : i; },
    tokenizer(src) {
      const m = /^\$([^\$\n]+?)\$/.exec(src);
      if (m && m[1].trim()) return { type: 'mathInline', raw: m[0], text: m[1] };
    },
    renderer(tok) { return cachedMath(tok.text, false); }
  };

  const mathParen = {
    name: 'mathParen', level: 'inline',
    start(src) { const i = src.indexOf('\\('); return i < 0 ? undefined : i; },
    tokenizer(src) {
      const m = /^\\\(([\s\S]+?)\\\)/.exec(src);
      if (m && m[1].trim()) return { type: 'mathParen', raw: m[0], text: m[1] };
    },
    renderer(tok) { return cachedMath(tok.text, false); }
  };

  marked.use({
    gfm: true,
    breaks: false,
    pedantic: false,
    extensions: [mathBlock, mathBracket, mathInline, mathParen]
  });
}

/* ---------- Markdown 行内 / 块解析 ---------- */
function mdInline(s) {
  if (!s) return '';
  let src = restoreAllTokens(String(s));
  try {
    return window.marked ? marked.parseInline(src) : escapeHtml(src);
  } catch (e) {
    addDiag('render', '行内 Markdown 解析失败：' + (e.message || e));
    return escapeHtml(src);
  }
}

function parseMarkdown(md) {
  if (!window.marked) return '<p>' + escapeHtml(md) + '</p>';
  let src = expandHtmlBlocks(md);
  src = materializeMdTokens(src);
  let html;
  try {
    html = marked.parse(src);
  } catch (e) {
    addDiag('render', 'Markdown 解析失败：' + (e.message || e));
    html = '<pre>' + escapeHtml(src) + '</pre>';
  }
  return restoreHtmlTokens(html);
}

/* =========================================================================
   代码保护：避免把代码里的 z 标签 / HTML / 公式当成正文结构
   ========================================================================= */
function resetProtection() { protectTokens = []; }

function addProtectToken(raw, kind) {
  const i = protectTokens.length;
  protectTokens.push({ raw, kind });
  return PROTECT_OPEN + i + PROTECT_CLOSE;
}

function materializeMdTokens(src) {
  return String(src).replace(PROTECT_RE, (whole, i) => {
    const t = protectTokens[+i];
    return t && t.kind === 'md' ? t.raw : whole;
  });
}

function restoreHtmlTokens(src) {
  return String(src).replace(PROTECT_RE, (whole, i) => {
    const t = protectTokens[+i];
    return t && t.kind === 'html' ? t.raw : whole;
  });
}

function restoreAllTokens(src) {
  return String(src).replace(PROTECT_RE, (whole, i) => {
    const t = protectTokens[+i];
    return t ? t.raw : whole;
  });
}

function tokenPlainText(src) {
  return String(src).replace(PROTECT_RE, (whole, i) => {
    const t = protectTokens[+i];
    if (!t) return '';
    if (t.kind === 'html') return t.raw.replace(/<[^>]*>/g, '');
    return t.raw.replace(/^(`{1,3}|~{1,3})/, '').replace(/(`{1,3}|~{1,3})$/, '');
  });
}

function findTagEnd(s, i) {
  let quote = null;
  for (let p = i + 1; p < s.length; p++) {
    const ch = s[p];
    if (quote) {
      if (ch === quote) quote = null;
    } else if (ch === '"' || ch === "'") {
      quote = ch;
    } else if (ch === '>') {
      return p + 1;
    }
  }
  return -1;
}

function maskCodeForZ(src) {
  const out = [];
  let i = 0;
  const len = src.length;

  while (i < len) {
    /* 围栏代码块 */
    if ((i === 0 || src[i - 1] === '\n')) {
      let p = i, spaces = 0;
      while (spaces < 3 && src[p] === ' ') { p++; spaces++; }
      const fenceCh = src[p];
      if (fenceCh === '`' || fenceCh === '~') {
        let q = p;
        while (src[q] === fenceCh) q++;
        const fenceLen = q - p;
        if (fenceLen >= 3) {
          let lineEnd = src.indexOf('\n', q);
          if (lineEnd < 0) lineEnd = len;
          let pos = lineEnd + 1;
          let foundEnd = -1;
          while (pos <= len) {
            let r = pos, sp2 = 0;
            while (sp2 < 3 && src[r] === ' ') { r++; sp2++; }
            if (src[r] === fenceCh) {
              let s2 = r;
              while (src[s2] === fenceCh) s2++;
              if (s2 - r >= fenceLen) {
                let le2 = src.indexOf('\n', s2);
                if (le2 < 0) le2 = len;
                if (!src.slice(s2, le2).trim()) {
                  foundEnd = le2 < len ? le2 + 1 : le2;
                  break;
                }
              }
            }
            const nl = src.indexOf('\n', pos);
            if (nl < 0) break;
            pos = nl + 1;
          }
          const end = foundEnd >= 0 ? foundEnd : len;
          out.push(addProtectToken(src.slice(i, end), 'md'));
          i = end;
          continue;
        }
      }
    }

    const ch = src[i];

    /* 行内代码 */
    if (ch === '`') {
      let q = i;
      while (src[q] === '`') q++;
      const runLen = q - i;
      let pos = q;
      let found = -1;
      while (pos < len) {
        pos = src.indexOf('`', pos);
        if (pos < 0) break;
        let r = pos;
        while (src[r] === '`') r++;
        if (r - pos === runLen) { found = r; break; }
        pos = r;
      }
      if (found > 0) {
        out.push(addProtectToken(src.slice(i, found), 'md'));
        i = found;
        continue;
      }
    }

    /* HTML 注释：不要让注释里的 z 标签被解析 */
    if (ch === '<' && src.startsWith('<!--', i)) {
      const end = src.indexOf('-->', i + 4);
      if (end >= 0) {
        out.push(addProtectToken(src.slice(i, end + 3), 'md'));
        i = end + 3;
        continue;
      }
    }

    /* 原生 HTML 代码块 */
    if (ch === '<') {
      const m = /^<(pre|code|script|style|textarea)\b/i.exec(src.slice(i, i + 14));
      if (m) {
        const tag = m[1].toLowerCase();
        const openEnd = findTagEnd(src, i);
        if (openEnd > 0) {
          const re = new RegExp('</' + tag + '\\s*>', 'ig');
          re.lastIndex = openEnd;
          const close = re.exec(src);
          if (close) {
            const end = close.index + close[0].length;
            /* <code> 是行内元素，需要在数学扩展之后再还原，避免 $...$ 被渲染；
               <pre>/<script>/<style>/<textarea> 是块级原始 HTML，交给 marked 处理。 */
            out.push(addProtectToken(src.slice(i, end), tag === 'code' ? 'html' : 'md'));
            i = end;
            continue;
          }
        }
      }
    }

    out.push(ch);
    i++;
  }

  return out.join('');
}

/* =========================================================================
   原生 HTML 块内嵌 Markdown
   ========================================================================= */
function expandHtmlBlocks(md) {
  if (!window.marked) return md;
  try { return processHtmlSegment(String(md), 0); }
  catch (e) { return md; }
}

function findMatchingClose(s, tag, from) {
  const lower = tag.toLowerCase();
  let depth = 0;
  let i = from;
  while (i < s.length) {
    const lt = s.indexOf('<', i);
    if (lt < 0) return null;
    if (s.startsWith('<!--', lt)) {
      const end = s.indexOf('-->', lt + 4);
      if (end < 0) return null;
      i = end + 3;
      continue;
    }
    const m = /^<\s*(\/?)\s*([A-Za-z][\w-]*)/.exec(s.slice(lt, lt + 72));
    if (!m) { i = lt + 1; continue; }
    const closing = !!m[1];
    const name = m[2].toLowerCase();
    if (name === lower) {
      if (closing) {
        const end = s.indexOf('>', lt);
        if (depth === 0) return { start: lt, end: end < 0 ? s.length : end + 1 };
        depth--;
        i = end < 0 ? s.length : end + 1;
        continue;
      }
      const oe = findTagEnd(s, lt);
      if (oe < 0) return null;
      if (s[oe - 2] !== '/' && !VOID_TAGS.has(name)) depth++;
      i = oe;
      continue;
    }
    i = lt + 1;
  }
  return null;
}

function processHtmlSegment(segment, depth) {
  if (depth > 10) return segment;
  let out = '';
  let i = 0;
  while (i < segment.length) {
    const lt = segment.indexOf('<', i);
    if (lt < 0) { out += segment.slice(i); break; }
    out += segment.slice(i, lt);

    if (segment.startsWith('<!--', lt)) {
      const end = segment.indexOf('-->', lt + 4);
      if (end >= 0) {
        out += segment.slice(lt, end + 3);
        i = end + 3;
        continue;
      }
    }

    const m = /^<([A-Za-z][\w-]*)\b/.exec(segment.slice(lt, lt + 72));
    if (!m) { out += '<'; i = lt + 1; continue; }
    const tag = m[1];
    const lower = tag.toLowerCase();
    if (!HTML_BLOCK_TAGS.has(lower)) { out += '<'; i = lt + 1; continue; }

    const openEnd = findTagEnd(segment, lt);
    if (openEnd < 0) { out += segment.slice(lt); break; }

    if (segment[openEnd - 2] === '/' || VOID_TAGS.has(lower)) {
      out += segment.slice(lt, openEnd);
      i = openEnd;
      continue;
    }

    const close = findMatchingClose(segment, tag, openEnd);
    if (!close) { out += segment.slice(lt); break; }

    let inner = segment.slice(openEnd, close.start);
    inner = processHtmlSegment(inner, depth + 1);

    if (inner.trim() && MD_SIGNS.test(inner) && !/class\s*=\s*["'][^"']*(?:katex|zblock|z-item)/i.test(inner)) {
      try {
        const prepared = materializeMdTokens(inner);
        inner = INLINE_HTML_CONTAINERS.has(lower)
          ? marked.parseInline(prepared)
          : marked.parse(prepared);
      } catch (e) {
        /* 保持原样 */
      }
    }

    out += '<' + tag + segment.slice(lt + 1 + tag.length, openEnd) + inner + '</' + tag + '>';
    i = close.end;
  }
  return out;
}

/* =========================================================================
   z 标签解析
   ========================================================================= */
function parseAttrs(attrs) {
  const out = Object.create(null);
  if (!attrs) return out;
  const re = /([A-Za-z_][\w:.-]*)\s*(?:=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
  let m;
  while ((m = re.exec(attrs)) !== null) {
    const key = m[1].toLowerCase();
    if (out[key] !== undefined) continue;
    out[key] = m[2] !== undefined ? m[2] : m[3] !== undefined ? m[3] : m[4] !== undefined ? m[4] : '';
  }
  return out;
}

function scanZTag(src, lt) {
  let p = lt + 1;
  let closing = false;
  if (src[p] === '/') { closing = true; p++; }
  const nameStart = p;
  while (p < src.length && /[A-Za-z0-9_]/.test(src[p])) p++;
  if (p === nameStart) return null;
  const rawName = src.slice(nameStart, p);
  const canonical = Z_TAG_BY_LOWER.get(rawName.toLowerCase());
  if (!canonical) return null;
  if (p < src.length && !/[\s/>]/.test(src[p])) return null;
  let q = p;
  let quote = null;
  let end = -1;
  for (; q < src.length; q++) {
    const ch = src[q];
    if (quote) {
      if (ch === quote) quote = null;
    } else if (ch === '"' || ch === "'") {
      quote = ch;
    } else if (ch === '>') {
      end = q;
      break;
    }
  }
  if (end < 0) return null;
  return {
    tag: canonical,
    closing,
    attrs: src.slice(p, end),
    end: end + 1
  };
}

function parseZ(src) {
  const root = { type: 'root', children: [] };
  const stack = [root];
  const warnings = [];
  let i = 0;

  const pushText = value => {
    if (!value) return;
    const top = stack[stack.length - 1];
    top.children.push({ type: 'text', value });
  };

  while (i < src.length) {
    const lt = src.indexOf('<', i);
    if (lt < 0) { pushText(src.slice(i)); break; }
    if (lt > i) pushText(src.slice(i, lt));
    const tag = scanZTag(src, lt);
    if (!tag) { pushText('<'); i = lt + 1; continue; }
    if (!tag.closing) {
      const node = { type: 'z', tag: tag.tag, attrs: parseAttrs(tag.attrs), children: [] };
      stack[stack.length - 1].children.push(node);
      stack.push(node);
    } else {
      let idx = -1;
      for (let k = stack.length - 1; k > 0; k--) {
        if (stack[k].tag === tag.tag) { idx = k; break; }
      }
      if (idx > 0) {
        for (let k = stack.length - 1; k > idx; k--) {
          warnings.push('<' + stack[k].tag + '> 未正确闭合，已在 </' + tag.tag + '> 处自动闭合');
        }
        stack.length = idx;
      }
      /* 多余的闭合标签直接忽略 */
    }
    i = tag.end;
  }

  for (let k = stack.length - 1; k > 0; k--) {
    warnings.push('<' + stack[k].tag + '> 在文末仍未闭合，已自动闭合');
  }
  warnings.slice(0, 6).forEach(w => addDiag('parse', w));

  return root;
}

function nodeText(node) {
  let s = '';
  for (const c of node.children || []) {
    if (c.type === 'text') s += c.value;
    else s += nodeText(c);
  }
  return tokenPlainText(s);
}

function extractMeta(root) {
  const meta = { title: '', author: '', note: '', header: '', footer: '' };
  const seen = Object.create(null);

  function walk(node) {
    if (!node.children) return;
    node.children = node.children.filter(c => {
      if (c.type === 'z' && Z_META_TAGS[c.tag]) {
        const key = Z_META_TAGS[c.tag];
        if (!seen[key]) {
          seen[key] = true;
          meta[key] = nodeText(c).trim();
        }
        return false;
      }
      walk(c);
      return true;
    });
  }
  walk(root);
  return meta;
}

/* =========================================================================
   z 树 → Markdown → DOM
   ========================================================================= */
function serializeChildren(node) {
  let out = '';
  for (const c of node.children || []) {
    if (c.type === 'text') {
      out += c.value;
    } else {
      const id = zNodeSeq++;
      zNodes[id] = c;
      out += Z_MARK_OPEN + id + Z_MARK_CLOSE;
    }
  }
  return out;
}

function getZBodyHtml(node, innerMd) {
  /* 含嵌套条目或受保护代码 token 时不做缓存，避免 id / token 失效 */
  if (innerMd.indexOf(Z_MARK_OPEN) >= 0 || innerMd.indexOf(PROTECT_OPEN) >= 0) {
    return parseMarkdown(innerMd);
  }
  const key = node.tag + '\u0002' + innerMd;
  const hit = zBodyCache.get(key);
  if (hit !== undefined) return hit;
  const html = parseMarkdown(innerMd);
  if (zBodyCache.size > MAX_Z_CACHE) {
    zBodyCache.delete(zBodyCache.keys().next().value);
  }
  zBodyCache.set(key, html);
  return html;
}

function buildZElement(node) {
  const wrap = document.createElement('div');
  wrap.className = 'z-item';
  wrap.dataset.ztype = node.tag;

  const attrs = node.attrs || {};
  if (attrs.description) wrap.dataset.zdesc = attrs.description;
  if (attrs.anchor) wrap.dataset.zanchor = attrs.anchor;

  const head = document.createElement('div');
  head.className = 'z-head';

  const body = document.createElement('div');
  body.className = 'z-body';

  const innerMd = serializeChildren(node);
  body.innerHTML = getZBodyHtml(node, innerMd);

  wrap.appendChild(head);
  wrap.appendChild(body);
  return wrap;
}

/* 手工遍历文本节点：比 TreeWalker 更稳定，也避免不同 DOM 实现的差异 */
function walkTextNodes(root, callback, skipSelector) {
  const skip = skipSelector || 'pre, code, script, style, textarea, .katex';
  (function walk(node) {
    if (!node) return;
    if (node.nodeType === 3) { callback(node); return; }
    if (node.nodeType !== 1 && node.nodeType !== 11) return;
    if (node.nodeType === 1 && node.matches && node.matches(skip)) return;
    const kids = node.childNodes;
    if (!kids) return;
    for (let i = 0; i < kids.length; i++) walk(kids[i]);
  })(root);
}

function collectMarkerTextNodes(root) {
  const nodes = [];
  walkTextNodes(root, node => {
    if (node.nodeValue.indexOf(Z_MARK_OPEN) >= 0) nodes.push(node);
  });
  return nodes;
}

function expandTextMarkerNode(tn) {
  const val = tn.nodeValue;
  const frag = document.createDocumentFragment();
  let last = 0;
  let m;
  Z_MARK_RE.lastIndex = 0;
  while ((m = Z_MARK_RE.exec(val)) !== null) {
    if (m.index > last) frag.appendChild(makeText(val.slice(last, m.index)));
    const id = +m[1];
    const node = zNodes[id];
    if (node) {
      try {
        frag.appendChild(buildZElement(node));
      } catch (e) {
        addDiag('render', '条目渲染失败（' + (node.tag || 'z') + '）：' + (e.message || e));
        frag.appendChild(makeText('<条目渲染失败>'));
      }
    }
    last = Z_MARK_RE.lastIndex;
  }
  if (last < val.length) frag.appendChild(makeText(val.slice(last)));
  if (tn.parentNode) tn.parentNode.replaceChild(frag, tn);
}

function expandZMarkersIn(root) {
  for (let pass = 0; pass < 50; pass++) {
    const nodes = collectMarkerTextNodes(root);
    if (!nodes.length) return;
    for (const tn of nodes) expandTextMarkerNode(tn);
  }
  if (collectMarkerTextNodes(root).length) {
    addDiag('parse', '条目嵌套层级过深，未能全部分析；请拆分嵌套条目');
  }
}

function unwrapZParagraphs(root) {
  const ps = root.querySelectorAll('p');
  ps.forEach(p => {
    const kids = Array.from(p.childNodes);
    if (!kids.some(n => n.nodeType === 1 && n.classList && n.classList.contains('z-item'))) return;
    const hasText = kids.some(n => n.nodeType === 3 && n.nodeValue.trim());
    const hasOther = kids.some(n => n.nodeType === 1 && !(n.classList && n.classList.contains('z-item')));
    if (hasText || hasOther) return;
    const frag = document.createDocumentFragment();
    kids.forEach(n => frag.appendChild(n));
    p.replaceWith(frag);
  });
}

/* =========================================================================
   标题锚点 / 编号 / 交叉引用
   ========================================================================= */
function extractHeadingAnchors(root) {
  root.querySelectorAll('h1,h2,h3,h4,h5,h6').forEach(h => {
    const html = h.innerHTML;
    const m = /\s*\{#([^\s{}]+)\}\s*$/.exec(html);
    if (m) {
      h.innerHTML = html.slice(0, m.index);
      h.dataset.anchor = m[1];
    }
  });
}

function registerAnchor(anchor, data) {
  if (!anchor) return;
  if (!/^[^\s"'<>#{}\[\]]+$/.test(anchor)) {
    addDiag('anchor', '锚点 “' + anchor + '” 含非法字符，已忽略');
    return;
  }
  if (currentAnchors.has(anchor)) {
    addDiag('anchor', '锚点重复：“' + anchor + '” 已存在，后一个不会生效');
    return;
  }
  currentAnchors.set(anchor, data);
  if (!data.el.id) {
    try { data.el.id = 'z-' + anchor; } catch (e) { /* 忽略 */ }
  }
  data.el.dataset.anchor = anchor;
}

function markBlockStartItems(root) {
  root.querySelectorAll('.z-item').forEach(item => {
    const body = directChild(item, '.z-body');
    const first = body ? body.firstElementChild : null;
    let complex = false;
    if (first) {
      if (first.tagName !== 'P') complex = true;
      else if (first.querySelector('img, table, .katex-display, .math-display')) complex = true;
    }
    item.classList.toggle('z-block-start', complex);
  });
}

function numberItemsAndCollectAnchors(root) {
  currentAnchors = new Map();
  const headingCounter = [];
  const perType = Object.create(null);
  let sharedCounter = 0;

  const elements = root.querySelectorAll('h1,h2,h3,h4,h5,h6,.z-item');
  elements.forEach(el => {
    if (/^H[1-6]$/.test(el.tagName)) {
      const depth = +el.tagName[1];
      if (headingCounter.length > depth) headingCounter.length = depth;
      while (headingCounter.length < depth) headingCounter.push(0);
      headingCounter[depth - 1] = (headingCounter[depth - 1] || 0) + 1;
      sharedCounter = 0;
      for (const k in perType) delete perType[k];

      const path = headingCounter.filter(v => v > 0);
      const num = path.join('.') || '1';
      el.dataset.num = num;
      el.dataset.level = String(depth);

      const anchor = el.dataset.anchor;
      if (anchor) {
        registerAnchor(anchor, {
          kind: 'heading', num, label: '', el,
          title: plainText(el)
        });
      }
      return;
    }

    const tag = el.dataset.ztype || 'zItem';
    let n;
    if (settings.numbering === 'perType') {
      perType[tag] = (perType[tag] || 0) + 1;
      n = perType[tag];
    } else {
      sharedCounter++;
      n = sharedCounter;
    }
    const path = headingCounter.filter(v => v > 0);
    const num = (path.length ? path.join('.') + '.' : '') + n;
    el.dataset.num = num;
    el.dataset.level = String(path.length || 1);

    const label = Z_ITEM_TYPES[tag] || '条目';
    const desc = el.dataset.zdesc || '';
    const head = directChild(el, '.z-head');
    if (head) {
      let html = '<span class="z-label">' + escapeHtml(label) +
                 '</span> <span class="z-num">' + escapeHtml(num) + '</span>';
      if (desc) html += '<span class="z-desc">（' + mdInline(desc) + '）</span>';
      head.innerHTML = html;
    }

    const anchor = el.dataset.zanchor;
    if (anchor) {
      registerAnchor(anchor, {
        kind: 'item', num, label, el,
        title: desc ? normalizeSpace(restoreAllTokens(desc)) : (plainText(head) || label)
      });
    }
  });
}

function refLabel(data) {
  if (settings.refStyle === 'num') return data.num;
  if (data.kind === 'heading') return '第 ' + data.num + ' 节';
  return data.label + ' ' + data.num;
}

const REF_RE = /\[\[ref:\s*([^\]\s]+)\s*\]\]|\\ref\{([^}\s]+)\}|\{\{ref:\s*([^}\s]+)\s*\}\}/g;

function resolveReferences(root) {
  const missing = new Set();
  const nodes = [];
  walkTextNodes(root, node => {
    if (/\[\[ref:|\\ref\{|\{\{ref:/.test(node.nodeValue)) nodes.push(node);
  }, 'pre, code, script, style, textarea, .katex, .math-error');

  for (const tn of nodes) {
    const val = tn.nodeValue;
    REF_RE.lastIndex = 0;
    if (!REF_RE.test(val)) continue;
    REF_RE.lastIndex = 0;
    const frag = document.createDocumentFragment();
    let last = 0;
    let m;
    while ((m = REF_RE.exec(val)) !== null) {
      if (m.index > last) frag.appendChild(makeText(val.slice(last, m.index)));
      const anchor = m[1] || m[2] || m[3];
      const data = currentAnchors.get(anchor);
      if (data) {
        const a = document.createElement('a');
        a.className = 'xref';
        a.href = '#z-' + encodeURIComponent(anchor);
        a.dataset.anchor = anchor;
        a.textContent = refLabel(data);
        frag.appendChild(a);
      } else {
        missing.add(anchor);
        const s = document.createElement('span');
        s.className = 'xref xref-missing';
        s.title = '未找到锚点：' + anchor;
        s.textContent = '??';
        frag.appendChild(s);
      }
      last = REF_RE.lastIndex;
    }
    if (last < val.length) frag.appendChild(makeText(val.slice(last)));
    if (tn.parentNode) tn.parentNode.replaceChild(frag, tn);
  }

  if (missing.size) {
    const firstFew = Array.from(missing).slice(0, 3).join('、');
    addDiag('ref', '未找到 ' + missing.size + ' 个引用锚点：' + firstFew + (missing.size > 3 ? '…' : ''));
  }
}

/* =========================================================================
   条目版式：接排 / 悬挂 / 统一对齐
   ========================================================================= */
function applyHeadLayout(stage) {
  const layout = settings.itemLayout;
  const heads = stage.querySelectorAll('.z-head');
  if (!heads.length) {
    document.documentElement.style.setProperty('--z-head-w', 'max-content');
    return;
  }

  if (layout === 'align') {
    document.documentElement.style.setProperty('--z-head-w', 'max-content');
    void stage.offsetWidth;
    let max = 0;
    heads.forEach(h => {
      const w = h.getBoundingClientRect().width;
      if (w > max) max = w;
    });
    const cap = CONTENT_W_PX * 0.4;
    document.documentElement.style.setProperty('--z-head-w', Math.min(max, cap) + 'px');
  } else {
    const threshold = CONTENT_W_PX * (layout === 'runin' ? 0.55 : 0.46);
    heads.forEach(h => {
      const item = h.closest('.z-item');
      if (!item) return;
      const w = h.getBoundingClientRect().width;
      item.classList.toggle('z-long-head', w > threshold);
    });
  }
}

/* =========================================================================
   页码 / 页面工厂
   ========================================================================= */
function makePage(kind) {
  const el = document.createElement('div');
  el.className = 'page';
  el.dataset.kind = kind;

  const header = document.createElement('div');
  header.className = 'page-header';

  const body = document.createElement('div');
  body.className = 'page-body doc-body';

  const footer = document.createElement('div');
  footer.className = 'page-footer';
  const ftext = document.createElement('span');
  ftext.className = 'pf-text';
  const fnum = document.createElement('span');
  fnum.className = 'pf-num';
  footer.appendChild(ftext);
  footer.appendChild(fnum);

  el.appendChild(header);
  el.appendChild(body);
  el.appendChild(footer);

  return { el, header, body, footer, ftext, fnum };
}

function decoratePages(pages, kind, ctx, offset) {
  offset = offset || 0;
  pages.forEach((p, i) => {
    if (ctx.showHF) {
      if (ctx.headerHTML) p.header.innerHTML = ctx.headerHTML;
      if (ctx.footerHTML) p.ftext.innerHTML = ctx.footerHTML;
    }
    if (ctx.showPageNum) {
      p.fnum.textContent = kind === 'toc' ? romanize(i + 1) : String(offset + i + 1);
    } else {
      p.fnum.textContent = '';
    }
  });
}

/* =========================================================================
   正文分页（一次测量 + 算术装箱，避免逐条强制重排）
   ========================================================================= */
function paginateBody(items) {
  const H = CONTENT_H_PX;
  const pages = [];
  let page = makePage('body');
  let used = 0;
  let has = false;

  if (!items.length) {
    pages.push(page);
    return pages;
  }

  const stageH = stageEl ? stageEl.offsetHeight : 0;
  const tops = [];
  for (let i = 0; i < items.length; i++) tops.push(items[i].offsetTop);
  const heights = [];
  for (let i = 0; i < items.length; i++) {
    let h;
    if (i + 1 < items.length) h = tops[i + 1] - tops[i];
    else h = stageH - tops[i];
    if (!(h > 0)) h = items[i].offsetHeight || 1;
    heights.push(h);
  }

  for (let i = 0; i < items.length; i++) {
    const h = Math.max(0.5, heights[i]);
    if (h > H - 4) {
      if (has) {
        pages.push(page);
        page = makePage('body');
        has = false;
        used = 0;
      }
      page.body.appendChild(items[i]);
      page.el.classList.add('page-tall');
      pages.push(page);
      page = makePage('body');
      has = false;
      used = 0;
      continue;
    }
    if (has && used + h > H - 3) {
      pages.push(page);
      page = makePage('body');
      has = false;
      used = 0;
    }
    page.body.appendChild(items[i]);
    used += h;
    has = true;
  }

  if (has) pages.push(page);
  if (!pages.length) pages.push(makePage('body'));
  return pages;
}

/* =========================================================================
   目录
   ========================================================================= */
function makeTOCRow(textHTML, pageNo, level, isItem) {
  const row = document.createElement('div');
  row.className = 'toc-row' + (isItem ? ' is-item' : '');
  row.style.paddingLeft = ((level - 1) * 15) + 'px';

  const t = document.createElement('span');
  t.className = 'toc-text';
  t.innerHTML = textHTML;

  const d = document.createElement('span');
  d.className = 'toc-dots';

  const pg = document.createElement('span');
  pg.className = 'toc-page';
  pg.textContent = String(pageNo);

  row.appendChild(t);
  row.appendChild(d);
  row.appendChild(pg);
  return row;
}

function buildTOCRows(pages) {
  const sel = settings.tocItems
    ? 'h1,h2,h3,h4,h5,h6,.z-item'
    : 'h1,h2,h3,h4,h5,h6';
  const rows = [];

  pages.forEach((p, idx) => {
    p.body.querySelectorAll(sel).forEach(el => {
      let level, textHTML, isItem = false;

      if (/^H[1-6]$/.test(el.tagName)) {
        level = +el.tagName[1];
        textHTML = el.innerHTML.trim();
      } else {
        isItem = true;
        const head = directChild(el, '.z-head');
        textHTML = head ? head.innerHTML.trim() : '';
        level = Math.min(6, (parseInt(el.dataset.level, 10) || 1) + 1);
      }
      if (!textHTML) return;
      rows.push(makeTOCRow(textHTML, idx + 1, level, isItem));
    });
  });

  return rows;
}

function flowTOC(rows) {
  if (!rows.length) return [];

  const host = document.createElement('div');
  host.className = 'measure-host doc-body';
  host.style.width = CONTENT_W_PX + 'px';
  applyDocMetrics(host);
  document.body.appendChild(host);

  const heading = document.createElement('div');
  heading.className = 'toc-heading';
  heading.textContent = '目　录';
  host.appendChild(heading);

  rows.forEach(r => host.appendChild(r));

  const headingH = heading.offsetHeight +
    (parseFloat(getComputedStyle(heading).marginBottom) || 0) +
    (parseFloat(getComputedStyle(heading).marginTop) || 0);
  const tops = rows.map(r => r.offsetTop);
  const hostH = host.offsetHeight;
  const heights = rows.map((r, i) => {
    const h = (i + 1 < rows.length ? tops[i + 1] : hostH) - tops[i];
    return h > 0 ? h : (r.offsetHeight || 1);
  });

  host.remove();

  const H = CONTENT_H_PX;
  const pages = [];
  let page = makePage('toc');
  page.body.appendChild(heading);
  let avail = H - headingH - 3;
  let used = 0;
  let has = false;

  for (let i = 0; i < rows.length; i++) {
    const h = Math.max(0.5, heights[i]);
    if (used + h > avail) {
      if (has) {
        pages.push(page);
        page = makePage('toc');
        avail = H;
        used = 0;
        has = false;
      } else if (used === 0 && h > avail) {
        /* 单行本身超页：极端情况，允许长页 */
        page.body.appendChild(rows[i]);
        page.el.classList.add('page-tall');
        pages.push(page);
        page = makePage('toc');
        avail = H;
        used = 0;
        has = false;
        continue;
      }
    }
    page.body.appendChild(rows[i]);
    used += h;
    has = true;
  }
  if (has) pages.push(page);
  if (!pages.length) pages.push(page);
  return pages;
}

/* =========================================================================
   索引：拼音、排序、分组、多栏布局
   ========================================================================= */
let pinyinTable = null;

function ensurePinyinTable() {
  if (pinyinTable) return pinyinTable;
  const data = window.__MD2S_PINYIN__;
  if (!data || !data.b64) { pinyinTable = { ok: false }; return pinyinTable; }
  try {
    const bin = atob(data.b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    pinyinTable = {
      ok: true,
      start: data.start,
      end: data.end,
      bits: data.bits,
      syllables: data.syllables,
      bytes
    };
  } catch (e) {
    pinyinTable = { ok: false };
  }
  return pinyinTable;
}

function pinyinSyllable(ch) {
  const t = ensurePinyinTable();
  if (!t.ok) return '';
  const code = ch.codePointAt(0);
  if (code < t.start || code > t.end) return '';
  const bit = (code - t.start) * t.bits;
  let v = 0;
  for (let b = 0; b < t.bits; b++) {
    const pos = bit + b;
    if (t.bytes[pos >> 3] & (1 << (pos & 7))) v |= (1 << b);
  }
  return v ? (t.syllables[v - 1] || '') : '';
}

function transliterate(str) {
  let out = '';
  for (const ch of String(str || '')) {
    const code = ch.codePointAt(0);
    if (code >= 0x4E00 && code <= 0x9FFF) {
      const p = pinyinSyllable(ch).replace(/ü/g, 'v');
      if (p) out += ' ' + p + ' ';
      continue;
    }
    if (/[A-Za-z]/.test(ch)) { out += ch.toLowerCase(); continue; }
    if (/[0-9]/.test(ch)) { out += ch; continue; }
    if (GREEK[ch]) { out += ' ' + GREEK[ch] + ' '; continue; }
    if (/\s|[，。、；：,.;:!?！？"'“”‘’（）()\[\]【】《》〈〉—–\-]/.test(ch)) { out += ' '; continue; }
    const norm = ch.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    if (/[A-Za-z]/.test(norm)) out += norm.toLowerCase();
  }
  return out.replace(/\s+/g, ' ').trim();
}

function groupLetter(entry) {
  const text = entry.sortText || transliterate(entry.key);
  const m = /[A-Za-z]/.exec(text);
  if (!m) return '#';
  return m[0].toUpperCase();
}

function cmpString(a, b) {
  if (a === b) return 0;
  return a < b ? -1 : 1;
}

function sortIndexEntries(list) {
  const copy = list.slice();
  if (settings.indexSort === 'source') return copy;

  copy.forEach(e => {
    if (e._py === undefined) e._py = transliterate(e.key).replace(/\s+/g, '');
  });

  if (settings.indexSort === 'pinyin') {
    copy.sort((a, b) => cmpString(a._py, b._py) || cmpString(a.key, b.key));
  } else if (settings.indexSort === 'initial') {
    copy.sort((a, b) => {
      const ga = groupLetter(a), gb = groupLetter(b);
      if (ga === '#' && gb !== '#') return 1;
      if (gb === '#' && ga !== '#') return -1;
      return cmpString(ga, gb) || cmpString(a._py, b._py) || cmpString(a.key, b.key);
    });
  } else {
    copy.sort((a, b) => cmpString(a.key, b.key));
  }
  return copy;
}

function indexTermKey(el) {
  let out = '';
  function walk(node) {
    if (node.nodeType === 3) { out += node.nodeValue; return; }
    if (node.nodeType !== 1) return;
    if (node.classList && node.classList.contains('katex')) {
      /* 用可见的 KaTeX HTML 文本做键：\mathbb{Z} 得到 Z，p 得到 p，
         比 TeX 注解更适合排序与首字母分组；显示仍使用完整公式。 */
      const html = node.querySelector('.katex-html');
      const ann = node.querySelector('annotation[encoding="application/x-tex"]');
      if (html) out += ' ' + (html.textContent || '') + ' ';
      else if (ann) out += ' ' + (ann.textContent || '') + ' ';
      return;
    }
    if (node.classList && node.classList.contains('katex-mathml')) return;
    if (node.tagName === 'BR') { out += ' '; return; }
    for (const c of node.childNodes) walk(c);
  }
  walk(el);
  return trimTermPunct(normalizeSpace(out));
}

function extractIndexTerm(el) {
  if (el.closest('.z-head, .page-header, .page-footer, .toc-row, .index-col, code, pre, .katex')) return null;
  const key = indexTermKey(el);
  if (!key || key.length > 80) return null;
  const clone = el.cloneNode(true);
  clone.querySelectorAll('.katex-mathml').forEach(n => n.remove());
  const html = clone.innerHTML.trim();
  if (!html) return null;
  const sortText = transliterate(key);
  return { key, html, sortText };
}

function collectIndex(pages) {
  const map = new Map();
  pages.forEach((p, idx) => {
    const pageNo = idx + 1;
    p.body.querySelectorAll('strong, b').forEach(el => {
      const term = extractIndexTerm(el);
      if (!term) return;
      let item = map.get(term.key);
      if (!item) {
        item = { key: term.key, html: term.html, sortText: term.sortText, pages: [] };
        map.set(term.key, item);
      }
      if (item.pages[item.pages.length - 1] !== pageNo) item.pages.push(pageNo);
    });
  });
  return Array.from(map.values());
}

/* 索引词条面板 */
function syncIndexPanel(entries, force) {
  lastIndexEntries = entries;
  /* 抽屉关闭时不构建几百个复选框，等打开设置时再一次性构建 */
  if (!force && settingsPanel.hidden) return;

  const sorted = sortIndexEntries(entries);
  const countEl = $('indexCount');
  const excludedCount = sorted.filter(e => indexExcluded.has(e.key)).length;

  if (countEl) {
    countEl.textContent = sorted.length + ' 个词条' +
      (excludedCount ? ' · 已排除 ' + excludedCount : '');
  }

  const sig = sorted.map(e => e.key + '\u0001' + e.html).join('\u0002') + '\u0003' + settings.indexSort;
  if (!force && sig === lastIndexSignature) {
    applyTermFilter();
    return;
  }
  lastIndexSignature = sig;

  const list = $('indexTerms');
  if (!list) return;
  list.innerHTML = '';

  if (!sorted.length) {
    const empty = document.createElement('div');
    empty.className = 'term-empty';
    empty.textContent = '正文中没有加粗词条';
    list.appendChild(empty);
    return;
  }

  sorted.forEach(e => {
    const row = document.createElement('label');
    row.className = 'term-row';
    row.dataset.search = (e.key + ' ' + (e.sortText || '')).toLowerCase();

    const cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.checked = !indexExcluded.has(e.key);
    cb.addEventListener('change', () => {
      if (cb.checked) indexExcluded.delete(e.key);
      else indexExcluded.add(e.key);
      updateIndexCountText();
      scheduleRender(140);
      scheduleAutosave();
    });

    const span = document.createElement('span');
    span.innerHTML = e.html;
    span.title = e.key;

    row.appendChild(cb);
    row.appendChild(span);
    list.appendChild(row);
  });
  applyTermFilter();
}

function updateIndexCountText() {
  const countEl = $('indexCount');
  if (!countEl) return;
  const excludedCount = lastIndexEntries.filter(e => indexExcluded.has(e.key)).length;
  countEl.textContent = lastIndexEntries.length + ' 个词条' +
    (excludedCount ? ' · 已排除 ' + excludedCount : '');
}

function applyTermFilter() {
  const search = $('indexTermSearch');
  const q = search ? search.value.trim().toLowerCase() : '';
  const list = $('indexTerms');
  if (!list) return;
  list.querySelectorAll('.term-row').forEach(row => {
    row.hidden = !!(q && (row.dataset.search || '').indexOf(q) < 0);
  });
}

/* 生成一个索引行 */
function makeIndexRow(entry) {
  const row = document.createElement('div');
  row.className = 'idx-row';

  const t = document.createElement('span');
  t.className = 'idx-term';
  t.innerHTML = entry.html;

  const d = document.createElement('span');
  d.className = 'idx-dots';

  const pg = document.createElement('span');
  pg.className = 'idx-pages';
  pg.textContent = entry.pages.join(', ');

  row.appendChild(t);
  row.appendChild(d);
  row.appendChild(pg);
  return row;
}

/* 索引多栏排版：测量一次，再按高度分配到各栏 / 各页 */
function layoutIndex(entries) {
  if (!entries.length) return [];

  const H = CONTENT_H_PX;
  const cols = clamp(parseInt(settings.indexCols, 10) || 2, 1, 3);
  const dens = DENSITY[settings.indexDensity] || DENSITY.normal;
  const gap = 24;
  const colWidth = (CONTENT_W_PX - gap * (cols - 1)) / cols;

  const sorted = sortIndexEntries(entries);
  const items = [];
  let lastGroup = null;
  const useGroups = settings.indexGroups &&
    (settings.indexSort === 'pinyin' || settings.indexSort === 'initial');
  sorted.forEach(e => {
    if (useGroups) {
      const g = groupLetter(e);
      if (g !== lastGroup) {
        items.push({ type: 'group', letter: g, node: null, h: 0 });
        lastGroup = g;
      }
    }
    items.push({ type: 'row', entry: e, node: null, h: 0 });
  });

  /* 索引标题高度 */
  const headingWrap = document.createElement('div');
  headingWrap.className = 'measure-host doc-body';
  headingWrap.style.width = CONTENT_W_PX + 'px';
  applyDocMetrics(headingWrap);
  const heading = document.createElement('div');
  heading.className = 'index-heading';
  heading.textContent = '索　引';
  headingWrap.appendChild(heading);
  document.body.appendChild(headingWrap);
  const headingH = heading.offsetHeight +
    (parseFloat(getComputedStyle(heading).marginTop) || 0) +
    (parseFloat(getComputedStyle(heading).marginBottom) || 0);
  headingWrap.remove();

  /* 行测量 */
  const measure = document.createElement('div');
  measure.className = 'measure-host index-col';
  measure.style.width = colWidth + 'px';
  measure.style.fontFamily = 'var(--doc-font)';
  measure.style.fontSize = (settings.size * dens.scale) + 'px';
  measure.style.lineHeight = String(dens.lh);
  measure.style.setProperty('--idx-scale', dens.scale);
  measure.style.setProperty('--idx-lh', dens.lh);
  document.body.appendChild(measure);

  items.forEach(it => {
    let node;
    if (it.type === 'group') {
      node = document.createElement('div');
      node.className = 'idx-group';
      node.textContent = it.letter;
    } else {
      node = makeIndexRow(it.entry);
    }
    it.node = node;
    measure.appendChild(node);
  });

  const tops = items.map(it => it.node.offsetTop);
  const totalH = measure.offsetHeight;
  items.forEach((it, i) => {
    const h = (i + 1 < items.length ? tops[i + 1] : totalH) - tops[i];
    it.h = h > 0 ? h : (it.node.offsetHeight || 1);
  });
  measure.remove();

  /* 分配到页 / 栏 */
  const pageColsList = [];
  let currentCols = [];
  pageColsList.push(currentCols);
  let currentCol = [];
  currentCols.push(currentCol);
  let colIndex = 0;
  let used = 0;
  let avail = H - headingH - 3;

  const advanceColumn = () => {
    if (colIndex + 1 >= cols) {
      currentCols = [];
      pageColsList.push(currentCols);
      colIndex = 0;
      currentCol = [];
    } else {
      colIndex++;
      currentCol = [];
    }
    currentCols.push(currentCol);
    used = 0;
    /* 第一页的标题占满整行，所有栏都在标题下方；后续页才用满高度 */
    avail = pageColsList.length === 1 ? H - headingH - 3 : H - 2;
  };

  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    const h = Math.max(0.5, it.h);

    if (used > 0 && used + h > avail) advanceColumn();

    if (it.type === 'group' && used > 0) {
      const nextH = items[i + 1] ? Math.max(0.5, items[i + 1].h) : 0;
      if (used + h + nextH > avail) advanceColumn();
    }

    currentCol.push(it.node);
    used += h;
  }

  /* 去掉末尾空栏 / 空页 */
  while (pageColsList.length) {
    const lastPage = pageColsList[pageColsList.length - 1];
    while (lastPage.length && lastPage[lastPage.length - 1].length === 0) lastPage.pop();
    if (lastPage.length === 0 && pageColsList.length > 1) pageColsList.pop();
    else break;
  }

  const pages = [];
  pageColsList.forEach((colsArr, pi) => {
    const page = makePage('index');
    if (pi === 0) page.body.appendChild(heading);
    const wrap = document.createElement('div');
    wrap.className = 'index-cols';
    wrap.style.setProperty('--idx-scale', dens.scale);
    wrap.style.setProperty('--idx-lh', dens.lh);
    for (let c = 0; c < cols; c++) {
      const col = document.createElement('div');
      col.className = 'index-col';
      const nodes = colsArr[c] || [];
      nodes.forEach(n => col.appendChild(n));
      wrap.appendChild(col);
    }
    page.body.appendChild(wrap);
    pages.push(page);
  });

  return pages;
}

/* =========================================================================
   封面
   ========================================================================= */
function buildCover(meta) {
  const el = document.createElement('div');
  el.className = 'page cover-page';
  el.dataset.kind = 'cover';

  const inner = document.createElement('div');
  inner.className = 'cover';

  if (meta.title) {
    const t = document.createElement('div');
    t.className = 'cover-title';
    t.innerHTML = mdInline(meta.title);
    inner.appendChild(t);
  }
  if (meta.author) {
    const a = document.createElement('div');
    a.className = 'cover-author';
    a.innerHTML = mdInline(meta.author);
    inner.appendChild(a);
  }
  if (meta.note) {
    const n = document.createElement('div');
    n.className = 'cover-note';
    n.innerHTML = mdInline(meta.note);
    inner.appendChild(n);
  }

  el.appendChild(inner);
  return el;
}

/* =========================================================================
   主渲染
   ========================================================================= */
let stageEl = null;

function getStage() {
  if (!stageEl) {
    stageEl = document.createElement('div');
    stageEl.id = 'stage';
    stageEl.className = 'doc-body';
    document.body.appendChild(stageEl);
  }
  return stageEl;
}

function render() {
  const started = performance.now();
  renderPending = false;
  clearTimeout(renderTimer);
  resetProtection();
  resetDiagnostics();

  if (!window.marked) {
    pagesEl.innerHTML = '<div style="color:#c00;padding:24px;font-size:14px;background:#fff">' +
      'marked.js 未能加载，请检查网络后刷新页面。</div>';
    setSaveState('error', '渲染库加载失败');
    return;
  }

  try {
    zNodes = [];
    zNodeSeq = 0;

    const raw = editor.value;
    const masked = maskCodeForZ(raw);
    const tree = parseZ(masked);
    const meta = extractMeta(tree);

    let md = serializeChildren(tree);
    let html = parseMarkdown(md);

    const stage = getStage();
    stage.innerHTML = html;
    expandZMarkersIn(stage);
    unwrapZParagraphs(stage);
    markBlockStartItems(stage);

    /* 图片尺寸通常在第一次排版后才知道；加载完成后重新排版一次 */
    stage.querySelectorAll('img').forEach(img => {
      if (!img.complete) {
        img.addEventListener('load', () => scheduleRender(80), { once: true });
      }
    });

    extractHeadingAnchors(stage);
    numberItemsAndCollectAnchors(stage);
    resolveReferences(stage);
    applyHeadLayout(stage);
    void stage.offsetWidth;

    const items = Array.from(stage.children);

    const ctx = {
      showHF: settings.hf,
      showPageNum: settings.pageNum,
      headerHTML: settings.hf && meta.header ? mdInline(meta.header) : '',
      footerHTML: settings.hf && meta.footer ? mdInline(meta.footer) : ''
    };

    /* 正文（必须在清空 stage 之前完成测量） */
    const bodyPages = paginateBody(items);
    decoratePages(bodyPages, 'body', ctx, 0);
    stage.innerHTML = '';

    /* 索引数据 */
    let allIndexEntries = [];
    if (settings.index) {
      allIndexEntries = collectIndex(bodyPages);
      syncIndexPanel(allIndexEntries);
    }
    const indexEntries = settings.index
      ? sortIndexEntries(allIndexEntries.filter(e => !indexExcluded.has(e.key)))
      : [];

    /* 目录 */
    let tocPages = [];
    if (settings.toc) {
      const tocRows = buildTOCRows(bodyPages);
      if (indexEntries.length) {
        tocRows.push(makeTOCRow('索　引', bodyPages.length + 1, 1, false));
      }
      if (tocRows.length) {
        tocPages = flowTOC(tocRows);
        decoratePages(tocPages, 'toc', ctx, 0);
      }
    }

    /* 索引页 */
    let indexPages = [];
    if (indexEntries.length) {
      indexPages = layoutIndex(indexEntries);
      decoratePages(indexPages, 'index', ctx, bodyPages.length);
    }

    /* 组装 */
    pagesEl.innerHTML = '';
    pagesEl.style.zoom = '';

    let hasCover = false;
    if (settings.cover && (meta.title || meta.author || meta.note)) {
      pagesEl.appendChild(buildCover(meta));
      hasCover = true;
    }
    tocPages.forEach(p => pagesEl.appendChild(p.el));
    bodyPages.forEach(p => pagesEl.appendChild(p.el));
    indexPages.forEach(p => pagesEl.appendChild(p.el));

    currentPageCount = (hasCover ? 1 : 0) + tocPages.length + bodyPages.length + indexPages.length;
    pageCountEl.textContent = currentPageCount + ' 页';
    statEl.textContent = raw.length.toLocaleString('zh-CN') + ' 字符 · ' +
      (raw ? raw.split('\n').length : 1) + ' 行';
    updateDocName();

    /* 诊断 */
    mathErrors.slice(0, 4).forEach(e => {
      addDiag('math', '公式渲染失败：' + e.message + '（' + e.tex.slice(0, 40) + '）');
    });
    updateDiagUI();
    syncAnchorPanel();

    const elapsed = performance.now() - started;
    renderTimeEl.textContent = '渲染 ' + elapsed.toFixed(0) + ' ms';

    requestAnimationFrame(updatePreviewScale);
  } catch (e) {
    console.error(e);
    addDiag('render', '渲染失败：' + (e.message || e));
    updateDiagUI();
    pagesEl.innerHTML = '<div style="color:#b00;padding:24px;font-size:13px;background:#fff;white-space:pre-wrap">' +
      escapeHtml('渲染失败：' + (e.stack || e.message || e)) + '</div>';
    setSaveState('error', '渲染失败');
  }
  renderPending = false;
}

function scheduleRender(delay) {
  renderPending = true;
  clearTimeout(renderTimer);
  const d = delay != null ? delay : (editor.value.length > 40000 ? 620 : 280);
  renderTimer = setTimeout(() => requestAnimationFrame(render), d);
}

function flushRender() {
  if (!renderPending) return;
  clearTimeout(renderTimer);
  render();
}

/* =========================================================================
   预览缩放
   ========================================================================= */
function effectiveScale() {
  const avail = Math.max(100, previewScroll.clientWidth - 44);
  if (settings.previewZoom === 'fit') {
    return clamp(avail / (PAGE.w * MM), MIN_ZOOM, 1);
  }
  return clamp(parseFloat(settings.previewZoom) || 1, MIN_ZOOM, MAX_ZOOM);
}

function updatePreviewScale() {
  if (!pagesEl || !pagesEl.querySelector('.page')) return;
  const s = effectiveScale();
  currentScale = s;
  const label = $('zoomLabel');
  if (label) label.textContent = Math.round(s * 100) + '%';
  if (ZOOM_SUPPORTED) {
    pagesEl.style.zoom = String(s);
    pagesEl.style.transform = '';
    pagesEl.style.marginBottom = '';
  } else {
    pagesEl.style.zoom = '';
    pagesEl.style.transformOrigin = 'top center';
    pagesEl.style.transform = 'scale(' + s + ')';
    const naturalH = pagesEl.offsetHeight;
    pagesEl.style.marginBottom = s < 1 ? (-(naturalH * (1 - s)) + 'px') : '0px';
  }
}

function setZoom(next) {
  const s = clamp(next, MIN_ZOOM, MAX_ZOOM);
  settings.previewZoom = Math.round(s * 100) / 100;
  updatePreviewScale();
  scheduleAutosave();
}

function fitZoom() {
  settings.previewZoom = 'fit';
  updatePreviewScale();
  scheduleAutosave();
}

/* =========================================================================
   编辑器：统计 / 光标 / 编辑动作
   ========================================================================= */
function updateCursor() {
  const val = editor.value;
  const pos = editor.selectionStart || 0;
  const before = val.slice(0, pos);
  const line = before.split('\n').length;
  const col = pos - before.lastIndexOf('\n');
  cursorEl.textContent = '第 ' + line + ' 行，第 ' + col + ' 列';
}

function updateEditorStats() {
  const val = editor.value;
  const lines = val ? val.split('\n').length : 1;
  statEl.textContent = val.length.toLocaleString('zh-CN') + ' 字符 · ' + lines + ' 行';
}

function notifyEdit() {
  fileDirty = true;
  updateDirty();
  updateCursor();
  updateEditorStats();
  setSaveState('saving', '未保存…');
  scheduleRender();
  scheduleAutosave();
}

function updateDocName() {
  const el = $('docName');
  if (el) {
    el.textContent = docName || '未命名.md';
    el.title = docName || '未命名.md';
  }
  const drawer = $('drawerDocName');
  if (drawer) drawer.textContent = docName || '未命名.md';
}

function updateDirty() {
  const dot = $('dirtyDot');
  if (dot) dot.classList.toggle('on', !!fileDirty);
}

function surround(before, after, placeholder) {
  const ta = editor;
  ta.focus();
  const val = ta.value;
  const start = ta.selectionStart;
  const end = ta.selectionEnd;
  const sel = val.slice(start, end);

  if (start >= before.length &&
      val.slice(start - before.length, start) === before &&
      val.slice(end, end + after.length) === after) {
    ta.value = val.slice(0, start - before.length) + sel + val.slice(end + after.length);
    const p = start - before.length;
    ta.selectionStart = p;
    ta.selectionEnd = p + sel.length;
    notifyEdit();
    return;
  }

  const inner = sel || placeholder || '';
  ta.value = val.slice(0, start) + before + inner + after + val.slice(end);
  ta.selectionStart = start + before.length;
  ta.selectionEnd = start + before.length + inner.length;
  notifyEdit();
}

function lineTransform(fn) {
  const ta = editor;
  ta.focus();
  const val = ta.value;
  const start = ta.selectionStart;
  const end = ta.selectionEnd;
  const lineStart = val.lastIndexOf('\n', start - 1) + 1;
  let lineEnd = val.indexOf('\n', end);
  if (lineEnd < 0) lineEnd = val.length;

  const block = val.slice(lineStart, lineEnd);
  const newBlock = block.split('\n').map(fn).join('\n');
  ta.value = val.slice(0, lineStart) + newBlock + val.slice(lineEnd);
  ta.selectionStart = lineStart;
  ta.selectionEnd = lineStart + newBlock.length;
  notifyEdit();
}

function applyHeading(n) {
  lineTransform(line => {
    const m = /^(#{1,6})\s+/.exec(line);
    if (m) {
      if (m[1].length === n) return line.slice(m[0].length);
      return '#'.repeat(n) + ' ' + line.slice(m[0].length);
    }
    return line.trim() ? '#'.repeat(n) + ' ' + line : line;
  });
}

function applyList(marker) {
  lineTransform(line => {
    if (!line.trim()) return line;
    const m = /^(\s*)([-*+]|\d+\.)\s+/.exec(line);
    if (m) {
      const isUL = /^[-*+]$/.test(m[2]);
      const wantUL = marker === '- ';
      if (isUL === wantUL) return line.replace(/^(\s*)([-*+]|\d+\.)\s+/, '$1');
      return line.replace(/^(\s*)([-*+]|\d+\.)\s+/, '$1' + marker);
    }
    return line.replace(/^(\s*)/, '$1' + marker);
  });
}

function applyQuote() {
  lineTransform(line => {
    if (!line.trim()) return line;
    return /^>\s?/.test(line) ? line.replace(/^>\s?/, '') : '> ' + line;
  });
}

function insertText(text, caretOffset) {
  const ta = editor;
  ta.focus();
  const val = ta.value;
  const start = ta.selectionStart;
  const end = ta.selectionEnd;
  ta.value = val.slice(0, start) + text + val.slice(end);
  const pos = start + (caretOffset == null ? text.length : caretOffset);
  ta.selectionStart = pos;
  ta.selectionEnd = pos;
  notifyEdit();
}

function insertZTag(tag) {
  const ta = editor;
  ta.focus();
  const val = ta.value;
  const start = ta.selectionStart;
  const end = ta.selectionEnd;
  const sel = val.slice(start, end);

  const open = '<' + tag + '>';
  const close = '</' + tag + '>';

  if (start >= open.length &&
      val.slice(start - open.length, start) === open &&
      val.slice(end, end + close.length) === close) {
    ta.value = val.slice(0, start - open.length) + sel + val.slice(end + close.length);
    const p = start - open.length;
    ta.selectionStart = p;
    ta.selectionEnd = p + sel.length;
    notifyEdit();
    return;
  }

  const inner = sel || '在此输入内容';
  const pre = (start > 0 && val[start - 1] !== '\n') ? '\n\n' : '';
  const post = (end < val.length && val[end] !== '\n') ? '\n\n' : '';
  const text = pre + open + inner + close + post;
  ta.value = val.slice(0, start) + text + val.slice(end);
  const p = start + pre.length + open.length;
  ta.selectionStart = p;
  ta.selectionEnd = p + inner.length;
  notifyEdit();
}

function indentSelection(outdent) {
  const ta = editor;
  const val = ta.value;
  const start = ta.selectionStart;
  const end = ta.selectionEnd;
  const lineStart = val.lastIndexOf('\n', start - 1) + 1;
  let lineEnd = val.indexOf('\n', end);
  if (lineEnd < 0) lineEnd = val.length;
  const block = val.slice(lineStart, lineEnd);
  const lines = block.split('\n');
  const next = lines.map(line => {
    if (outdent) return line.replace(/^ {1,2}|^\t/, '');
    return '  ' + line;
  }).join('\n');
  ta.value = val.slice(0, lineStart) + next + val.slice(lineEnd);
  ta.selectionStart = lineStart;
  ta.selectionEnd = lineStart + next.length;
  notifyEdit();
}

/* =========================================================================
   引用 / 锚点插入
   ========================================================================= */
function insertSnippetAt(start, end, text, caretOffset) {
  const val = editor.value;
  editor.value = val.slice(0, start) + text + val.slice(end);
  const pos = start + (caretOffset == null ? text.length : caretOffset);
  editor.selectionStart = pos;
  editor.selectionEnd = pos;
  editor.focus();
  notifyEdit();
}

function openRefPicker() {
  const selStart = editor.selectionStart;
  const selEnd = editor.selectionEnd;
  const anchors = Array.from(currentAnchors.entries());

  const search = document.createElement('input');
  search.className = 'modal-search';
  search.type = 'search';
  search.placeholder = '搜索锚点、编号或标题…';

  const list = document.createElement('div');
  list.className = 'picker-list';

  const rows = anchors.map(([code, data]) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'picker-row';
    btn.dataset.search = (code + ' ' + data.label + ' ' + data.num + ' ' + data.title).toLowerCase();

    const body = document.createElement('span');
    body.className = 'p-body';
    const title = document.createElement('span');
    title.className = 'p-title';
    title.textContent = (data.label ? data.label + ' ' : '') + data.num + (data.title ? ' · ' + data.title : '');
    const sub = document.createElement('span');
    sub.className = 'p-sub';
    sub.textContent = '锚点 ' + code;
    body.appendChild(title);
    body.appendChild(sub);

    const pcode = document.createElement('span');
    pcode.className = 'p-code';
    pcode.textContent = '[[ref:' + code + ']]';
    btn.appendChild(body);
    btn.appendChild(pcode);

    btn.addEventListener('click', () => {
      closeModal();
      const snippet = '[[ref:' + code + ']]';
      insertSnippetAt(selStart, selEnd, snippet);
      toast('已插入引用：' + snippet, 'success', 1800);
    });
    return btn;
  });

  if (!rows.length) {
    const empty = document.createElement('div');
    empty.className = 'picker-empty';
    empty.innerHTML = '还没有可引用的锚点。<br>先为条目添加 <code>Anchor="唯一代号"</code>，或为标题添加 <code>{#代号}</code>。';
    list.appendChild(empty);
  } else {
    rows.forEach(r => list.appendChild(r));
  }

  search.addEventListener('input', () => {
    const q = search.value.trim().toLowerCase();
    rows.forEach(r => { r.hidden = !!(q && r.dataset.search.indexOf(q) < 0); });
  });

  const body = document.createElement('div');
  if (rows.length) body.appendChild(search);
  body.appendChild(list);

  openModal({
    title: '插入交叉引用',
    sub: rows.length ? '选择锚点后自动插入最新编号的引用' : '',
    body,
    footerHTML: '提示：引用写作 <code>[[ref:anchor]]</code>，编号变化时会自动更新。'
  });
  setTimeout(() => search.focus(), 30);
}

async function addAnchorAtCursor() {
  const ta = editor;
  ta.focus();
  const val = ta.value;
  const start = ta.selectionStart;

  /* 用标签栈找出光标真正所在的 z 标签（支持嵌套条目） */
  let openIdx = -1;
  let openEnd = -1;
  let zTag = null;
  {
    const stack = [];
    let pos = 0;
    while (pos < start) {
      const lt = val.indexOf('<', pos);
      if (lt < 0 || lt >= start) break;
      const tag = scanZTag(val, lt);
      if (!tag) { pos = lt + 1; continue; }
      if (tag.end > start) break;
      if (!tag.closing) {
        stack.push({ tag: tag.tag, start: lt, end: tag.end });
      } else {
        for (let k = stack.length - 1; k >= 0; k--) {
          if (stack[k].tag === tag.tag) { stack.length = k; break; }
        }
      }
      pos = tag.end;
    }
    if (stack.length) {
      const top = stack[stack.length - 1];
      zTag = top.tag;
      openIdx = top.start;
      openEnd = top.end;
    }
  }

  /* 标题行 */
  let headingLine = null;
  if (!zTag) {
    const lineStart = val.lastIndexOf('\n', start - 1) + 1;
    let lineEnd = val.indexOf('\n', start);
    if (lineEnd < 0) lineEnd = val.length;
    const line = val.slice(lineStart, lineEnd);
    if (/^#{1,6}\s+/.test(line)) headingLine = { lineStart, lineEnd, line };
  }

  if (!zTag && !headingLine) {
    toast('请把光标放在条目内部，或放在标题行上。', 'error');
    return;
  }

  const existing = zTag
    ? (() => {
        const openTag = val.slice(openIdx, openEnd);
        const m = /\bAnchor\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(openTag);
        return m ? (m[1] !== undefined ? m[1] : m[2]) : '';
      })()
    : (() => {
        const m = /\s*\{#([^\s{}]+)\}\s*$/.exec(headingLine.line);
        return m ? m[1] : '';
      })();

  const code = await openPrompt({
    title: '设置锚点',
    sub: '锚点应保持稳定；编号变化不会影响引用。',
    label: '锚点代号',
    value: existing,
    placeholder: '例如 lagrange 或 groups',
    confirmText: existing ? '更新锚点' : '添加锚点'
  });
  if (code == null) return;

  const clean = String(code).trim();
  if (!clean) { toast('锚点不能为空。', 'error'); return; }
  if (!/^[^\s"'<>#{}\[\]]+$/.test(clean)) {
    toast('锚点不能包含空格、引号、尖括号、#、花括号或方括号。', 'error');
    return;
  }

  if (zTag) {
    const openTag = val.slice(openIdx, openEnd);
    let newOpen;
    if (/\bAnchor\s*=\s*(?:"[^"]*"|'[^']*')/i.test(openTag)) {
      newOpen = openTag.replace(/\bAnchor\s*=\s*(?:"[^"]*"|'[^']*')/i, 'Anchor="' + clean + '"');
    } else {
      newOpen = openTag.slice(0, -1) + ' Anchor="' + clean + '">';
    }
    const newVal = val.slice(0, openIdx) + newOpen + val.slice(openEnd);
    const delta = newOpen.length - openTag.length;
    editor.value = newVal;
    editor.selectionStart = start + delta;
    editor.selectionEnd = start + delta;
    notifyEdit();
  } else {
    const line = headingLine.line;
    const stripped = line.replace(/\s*\{#[^\s{}]+\}\s*$/, '');
    const newLine = stripped + ' {#' + clean + '}';
    editor.value = val.slice(0, headingLine.lineStart) + newLine + val.slice(headingLine.lineEnd);
    editor.selectionStart = headingLine.lineStart + newLine.length;
    editor.selectionEnd = editor.selectionStart;
    notifyEdit();
  }

  toast('锚点已设置：' + clean, 'success', 2200);
}

/* =========================================================================
   文件：自动保存之外的显式保存 / 打开
   ========================================================================= */
function sanitizeFilename(name, ext) {
  let base = String(name || '未命名').replace(/[\\/:*?"<>|]+/g, '_').trim() || '未命名';
  if (ext && !base.toLowerCase().endsWith(ext.toLowerCase())) {
    base = base.replace(/\.(md|markdown|txt|html)$/i, '') + ext;
  }
  return base;
}

function ensureMarkdownName(name) {
  let base = sanitizeFilename(name || '未命名.md');
  if (!/\.(md|markdown|txt)$/i.test(base)) base = base.replace(/\.html$/i, '') + '.md';
  return base;
}

async function writeFileHandle(handle, text) {
  const writable = await handle.createWritable();
  await writable.write(text);
  await writable.close();
}

function downloadText(filename, text, mime) {
  const blob = new Blob([text], { type: (mime || 'text/plain') + ';charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1200);
}

async function saveToFile(asNew) {
  flushRender();
  const text = editor.value;
  const suggested = ensureMarkdownName(docName);

  if (!asNew && fileHandle) {
    try {
      const perm = await fileHandle.queryPermission({ mode: 'readwrite' });
      const granted = perm === 'granted' ||
        (await fileHandle.requestPermission({ mode: 'readwrite' })) === 'granted';
      if (granted) {
        await writeFileHandle(fileHandle, text);
        docName = fileHandle.name || suggested;
        fileDirty = false;
        updateDirty();
        updateDocName();
        await rememberFileHandle(fileHandle);
        saveCache();
        toast('已保存到 ' + docName, 'success', 2200);
        return;
      }
    } catch (e) {
      console.warn(e);
    }
  }

  if (hasFileSystem) {
    try {
      const handle = await window.showSaveFilePicker({
        suggestedName: asNew ? suggested.replace(/\.md$/i, '-副本.md') : suggested,
        types: [{
          description: 'Markdown 文档',
          accept: { 'text/markdown': ['.md', '.markdown'], 'text/plain': ['.txt'] }
        }]
      });
      await writeFileHandle(handle, text);
      fileHandle = handle;
      docName = handle.name || suggested;
      fileDirty = false;
      updateDirty();
      updateDocName();
      await rememberFileHandle(handle);
      saveCache();
      toast('已保存到 ' + docName, 'success', 2200);
      return;
    } catch (e) {
      if (e && e.name === 'AbortError') return;
      console.warn('文件保存失败', e);
    }
  }

  /* 回退：下载 Markdown 文件 */
  fileHandle = null;
  downloadText(suggested, text, 'text/markdown');
  docName = suggested;
  fileDirty = false;
  updateDirty();
  updateDocName();
  saveCache();
  toast('浏览器不支持直接覆盖原文件，已下载 ' + suggested +
        '。再次保存会下载同名文件，可在文件窗口中替换原文件。', 'success', 5200);
}

async function openFromFile() {
  if (hasOpenFileSystem) {
    try {
      const [handle] = await window.showOpenFilePicker({
        multiple: false,
        types: [{
          description: 'Markdown 文档',
          accept: { 'text/markdown': ['.md', '.markdown'], 'text/plain': ['.txt'] }
        }]
      });
      if (!handle) return;
      const file = await handle.getFile();
      const text = await file.text();
      loadDocument(text, file.name, handle);
      return;
    } catch (e) {
      if (e && e.name === 'AbortError') return;
      console.warn('打开文件失败', e);
    }
  }
  $('fileInput').click();
}

function loadDocument(text, name, handle) {
  text = String(text || '').replace(/^\uFEFF/, '');
  editor.value = text;
  if (name) docName = name;
  fileHandle = handle || null;
  fileDirty = false;
  updateDirty();
  updateDocName();
  updateCursor();
  updateEditorStats();
  render();
  saveCache();
  if (handle) rememberFileHandle(handle);
  toast('已打开 ' + (docName || '文档'), 'success', 2200);
  editor.focus();
}

function openFromInput(file) {
  if (!file) return;
  const fr = new FileReader();
  fr.onload = () => {
    loadDocument(String(fr.result || ''), file.name, null);
  };
  fr.onerror = () => toast('文件读取失败', 'error');
  fr.readAsText(file, 'utf-8');
}

/* =========================================================================
   导出 / 打印
   ========================================================================= */
function extractTitle() {
  const t = pagesEl.querySelector('.cover-title');
  if (t) return plainText(t);
  const h = pagesEl.querySelector('.page-body h1');
  if (h) return plainText(h);
  return '';
}

function exportHTML() {
  flushRender();
  const css = Array.from(document.querySelectorAll('style')).map(s => s.textContent).join('\n');
  const clone = pagesEl.cloneNode(true);
  clone.removeAttribute('style');
  clone.classList.add('export');

  const title = extractTitle() || '学术文档';
  const font = settings.font === 'sans' ? SANS : SERIF;
  const zHeadW = (getComputedStyle(document.documentElement).getPropertyValue('--z-head-w') || '').trim() || 'max-content';
  const rootStyle =
    '--doc-size:' + settings.size + 'px;' +
    '--doc-lh:' + settings.lh + ';' +
    '--doc-font:' + font + ';' +
    '--z-head-w:' + zHeadW + ';';

  const out = '<!DOCTYPE html>\n' +
    '<html lang="zh-CN" data-item-layout="' + settings.itemLayout + '">\n' +
    '<head>\n' +
    '<meta charset="UTF-8">\n' +
    '<meta name="viewport" content="width=device-width, initial-scale=1">\n' +
    '<title>' + escapeHtml(title) + '</title>\n' +
    '<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/katex@0.16.9/dist/katex.min.css">\n' +
    '<style>\n' + css + '\n' +
    'html,body{height:auto!important;overflow:auto!important;display:block!important;background:#e9edf2!important;}\n' +
    'body{padding:26px 0 70px;margin:0;}\n' +
    '#pages{display:flex!important;flex-direction:column!important;align-items:center!important;gap:22px!important;width:auto!important;margin:0 auto!important;zoom:1!important;transform:none!important;}\n' +
    '.page{box-shadow:0 1px 3px rgba(20,30,50,.1),0 14px 34px rgba(20,30,50,.12);}\n' +
    '@media print{html,body{background:#fff!important;padding:0!important;}#pages{display:block!important;gap:0!important;}.page{box-shadow:none!important;border-radius:0!important;}}\n' +
    ':root{' + rootStyle + '}\n' +
    '</style>\n' +
    '</head>\n' +
    '<body>\n' + clone.outerHTML + '\n</body>\n</html>';

  const filename = sanitizeFilename(title, '.html');
  downloadText(filename, out, 'text/html');
  toast('已导出 ' + filename, 'success', 2600);
}

function printDocument() {
  flushRender();
  window.print();
  setTimeout(updatePreviewScale, 250);
}

/* =========================================================================
   设置界面
   ========================================================================= */
function syncSettingsUI() {
  $('setSize').value = settings.size;
  $('setSizeVal').textContent = settings.size.toFixed(settings.size % 1 ? 1 : 0) + ' px';
  $('setLH').value = settings.lh;
  $('setLHVal').textContent = Number(settings.lh).toFixed(2);
  $('setFont').value = settings.font;
  $('setItemLayout').value = settings.itemLayout;
  $('setCover').checked = settings.cover;
  $('setTOC').checked = settings.toc;
  $('setTOCItems').checked = settings.tocItems;
  $('setHF').checked = settings.hf;
  $('setPageNum').checked = settings.pageNum;
  $('setNumbering').value = settings.numbering;
  $('setRefStyle').value = settings.refStyle;
  $('setIndex').checked = settings.index;
  $('setIndexSort').value = settings.indexSort;
  $('setIndexGroups').checked = settings.indexGroups;
  $('setIndexCols').value = String(settings.indexCols);
  $('setIndexDensity').value = settings.indexDensity;
  $('indexTermsWrap').hidden = !settings.index;
  updateDocName();
}

function applyRootVars() {
  const root = document.documentElement;
  root.style.setProperty('--doc-size', settings.size + 'px');
  root.style.setProperty('--doc-lh', String(settings.lh));
  root.style.setProperty('--doc-font', settings.font === 'sans' ? SANS : SERIF);
  root.style.setProperty('--editor-w', settings.editorWidth + '%');
  root.dataset.itemLayout = settings.itemLayout;
  appEl.dataset.mode = settings.mode;
  applyTheme();
  syncModeButtons();
}

function applyTheme() {
  const theme = settings.theme === 'dark' ? 'dark' : 'light';
  document.documentElement.dataset.theme = theme;
  const btn = $('btnTheme');
  if (btn) {
    const use = btn.querySelector('use');
    if (use) use.setAttribute('href', theme === 'dark' ? '#i-sun' : '#i-moon');
    btn.title = theme === 'dark' ? '切换到浅色主题' : '切换到深色主题';
  }
}

function syncModeButtons() {
  document.querySelectorAll('.mode-btn').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.mode === settings.mode);
  });
}

function settingChanged(delay) {
  applyRootVars();
  scheduleRender(delay != null ? delay : 80);
  scheduleAutosave();
}

function closeSettings() {
  settingsPanel.hidden = true;
  drawerBackdrop.hidden = true;
}

function openSettings() {
  settingsPanel.hidden = false;
  drawerBackdrop.hidden = false;
  syncSettingsUI();
  syncAnchorPanel(true);
  if (settings.index) syncIndexPanel(lastIndexEntries, true);
}

/* =========================================================================
   锚点面板
   ========================================================================= */
function copyText(text) {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(
      () => toast('已复制：' + text, 'success', 1600),
      () => fallbackCopy(text)
    );
  } else {
    fallbackCopy(text);
  }
}

function fallbackCopy(text) {
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.style.cssText = 'position:fixed;left:-9999px;top:0';
  document.body.appendChild(ta);
  ta.select();
  try { document.execCommand('copy'); toast('已复制：' + text, 'success', 1600); }
  catch (e) { toast('复制失败', 'error'); }
  ta.remove();
}

function syncAnchorPanel(force) {
  const entries = Array.from(currentAnchors.entries());
  if (!force && settingsPanel.hidden) return;
  const sig = entries.map(([code, d]) => code + '\u0001' + d.num + '\u0001' + d.title).join('\u0002');
  const empty = $('anchorEmpty');
  const list = $('anchorList');
  if (!list) return;
  if (!force && sig === lastAnchorSignature) return;
  lastAnchorSignature = sig;

  if (empty) empty.hidden = entries.length > 0;
  list.innerHTML = '';

  entries.forEach(([code, data]) => {
    const row = document.createElement('div');
    row.className = 'anchor-row';

    const meta = document.createElement('div');
    meta.className = 'a-meta';
    const c = document.createElement('span');
    c.className = 'a-code';
    c.textContent = '#' + code;
    const d = document.createElement('span');
    d.className = 'a-desc';
    d.textContent = (data.label ? data.label + ' ' : '') + data.num +
      (data.title ? ' · ' + data.title : '');
    meta.appendChild(c);
    meta.appendChild(d);

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'mini-btn';
    btn.title = '复制引用代码';
    btn.textContent = '复制引用';
    btn.addEventListener('click', e => {
      e.stopPropagation();
      copyText('[[ref:' + code + ']]');
    });

    row.appendChild(meta);
    row.appendChild(btn);
    row.addEventListener('click', () => copyText('[[ref:' + code + ']]'));
    list.appendChild(row);
  });
}

/* =========================================================================
   模态框 / 输入框
   ========================================================================= */
let modalOnClose = null;
let promptResolver = null;

function closeModal(result) {
  if (modalBackdrop.hidden) return;
  modalBackdrop.hidden = true;
  modalBody.innerHTML = '';
  modalFoot.innerHTML = '';
  const r = promptResolver;
  promptResolver = null;
  if (r) r(result === undefined ? null : result);
  const cb = modalOnClose;
  modalOnClose = null;
  if (cb) cb();
}

function openModal(opts) {
  opts = opts || {};
  if (!modalBackdrop.hidden) closeModal();
  modalTitle.textContent = opts.title || '';
  modalSub.textContent = opts.sub || '';
  modalSub.hidden = !opts.sub;
  modalBody.innerHTML = '';
  modalFoot.innerHTML = '';
  if (opts.body instanceof Node) modalBody.appendChild(opts.body);
  else if (typeof opts.body === 'string') modalBody.innerHTML = opts.body;
  if (opts.footer instanceof Node) modalFoot.appendChild(opts.footer);
  else if (typeof opts.footerHTML === 'string') modalFoot.innerHTML = opts.footerHTML;
  modalOnClose = opts.onClose || null;
  modalBackdrop.hidden = false;
}

function openPrompt(opts) {
  opts = opts || {};
  return new Promise(resolve => {
    const wrap = document.createElement('div');
    const label = document.createElement('div');
    label.style.cssText = 'font-size:12px;color:var(--text-soft);margin-bottom:7px';
    label.textContent = opts.label || '';
    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'modal-search';
    input.value = opts.value || '';
    input.placeholder = opts.placeholder || '';
    input.style.margin = '0';
    wrap.appendChild(label);
    wrap.appendChild(input);
    if (opts.hint) {
      const hint = document.createElement('div');
      hint.className = 'code-hint';
      hint.textContent = opts.hint;
      wrap.appendChild(hint);
    }

    const foot = document.createElement('div');
    foot.style.cssText = 'display:flex;gap:8px;width:100%;justify-content:flex-end';
    const cancel = document.createElement('button');
    cancel.type = 'button';
    cancel.className = 'btn small';
    cancel.textContent = '取消';
    cancel.addEventListener('click', () => closeModal(null));
    const ok = document.createElement('button');
    ok.type = 'button';
    ok.className = 'btn small primary';
    ok.textContent = opts.confirmText || '确定';
    ok.addEventListener('click', () => closeModal(input.value));
    foot.appendChild(cancel);
    foot.appendChild(ok);

    input.addEventListener('keydown', e => {
      if (e.key === 'Enter') { e.preventDefault(); closeModal(input.value); }
    });

    openModal({
      title: opts.title || '输入',
      sub: opts.sub || '',
      body: wrap,
      footer: foot,
      onClose: () => { /* resolver handled in closeModal */ }
    });
    promptResolver = resolve;
    setTimeout(() => { input.focus(); input.select(); }, 30);
  });
}

function openDiagnostics() {
  const body = document.createElement('div');
  if (!diagnostics.length) {
    const ok = document.createElement('div');
    ok.className = 'diag-ok';
    ok.textContent = '文档检查通过，没有发现问题。';
    body.appendChild(ok);
  } else {
    const list = document.createElement('div');
    list.className = 'diag-list';
    diagnostics.forEach(d => {
      const item = document.createElement('div');
      item.className = 'diag-item' + (d.level === 'error' ? ' error' : '');
      const icon = document.createElement('span');
      icon.className = 'd-icon';
      icon.innerHTML = '<svg class="icon" style="width:15px;height:15px"><use href="#i-alert"/></svg>';
      const msg = document.createElement('div');
      msg.className = 'd-msg';
      const kind = document.createElement('div');
      kind.className = 'd-kind';
      kind.textContent = d.kind;
      const text = document.createElement('div');
      text.textContent = d.message;
      msg.appendChild(kind);
      msg.appendChild(text);
      item.appendChild(icon);
      item.appendChild(msg);
      list.appendChild(item);
    });
    body.appendChild(list);
  }

  openModal({
    title: diagnostics.length ? '文档检查' : '检查通过',
    sub: diagnostics.length ? '这些问题不会阻止排版，但建议修正。' : '',
    body,
    footerHTML: '共 ' + currentAnchors.size + ' 个锚点 · ' + currentPageCount + ' 页'
  });
}

function openShortcuts() {
  const rows = [
    ['保存到文件', 'Ctrl / Cmd + S'],
    ['另存为', 'Ctrl / Cmd + Shift + S'],
    ['打开文件', 'Ctrl / Cmd + O'],
    ['打印 / PDF', 'Ctrl / Cmd + P'],
    ['排版设置', 'Ctrl / Cmd + ,'],
    ['快捷键帮助', 'Ctrl / Cmd + /'],
    ['加粗 / 斜体', 'Ctrl / Cmd + B / I'],
    ['插入引用', '工具栏「引用」'],
    ['缩进 / 反缩进', 'Tab / Shift + Tab'],
    ['关闭弹窗', 'Esc']
  ];
  const grid = document.createElement('div');
  grid.className = 'shortcut-grid';
  rows.forEach(([name, key]) => {
    const row = document.createElement('div');
    row.className = 'shortcut-row';
    const l = document.createElement('span');
    l.textContent = name;
    const k = document.createElement('kbd');
    k.textContent = key;
    row.appendChild(l);
    row.appendChild(k);
    grid.appendChild(row);
  });
  openModal({
    title: '键盘快捷键',
    sub: '编辑、保存与预览',
    body: grid,
    footerHTML: '提示：所有修改都会自动保存到浏览器缓存。'
  });
}

/* =========================================================================
   拖放
   ========================================================================= */
function setupDropZone() {
  const overlay = $('dropOverlay');
  let depth = 0;
  window.addEventListener('dragenter', e => {
    if (!e.dataTransfer || !Array.from(e.dataTransfer.types || []).includes('Files')) return;
    e.preventDefault();
    depth++;
    if (overlay) overlay.hidden = false;
  });
  window.addEventListener('dragover', e => {
    if (!e.dataTransfer || !Array.from(e.dataTransfer.types || []).includes('Files')) return;
    e.preventDefault();
  });
  window.addEventListener('dragleave', e => {
    if (!e.dataTransfer) return;
    depth = Math.max(0, depth - 1);
    if (depth === 0 && overlay) overlay.hidden = true;
  });
  window.addEventListener('drop', e => {
    if (!e.dataTransfer) return;
    const files = e.dataTransfer.files;
    if (!files || !files.length) return;
    e.preventDefault();
    depth = 0;
    if (overlay) overlay.hidden = true;
    const file = files[0];
    if (!/\.(md|markdown|txt)$/i.test(file.name) && !/^text\//.test(file.type)) {
      toast('请拖入 Markdown 或文本文件。', 'error');
      return;
    }
    openFromInput(file);
  });
}

/* =========================================================================
   示例文档
   ========================================================================= */
const SAMPLE = [
  '<zTitle>抽象代数讲义</zTitle>',
  '<zAuthor>张三</zAuthor>',
  '<zNote>数学学院 · 2026 年春季学期</zNote>',
  '',
  '<zHeader>抽象代数讲义</zHeader>',
  '<zFooter>数学学院</zFooter>',
  '',
  '# 群论基础 {#ch-groups}',
  '',
  '<zDefinition Anchor="group">设 $G$ 是一个非空集合。若在 $G$ 上定义了一个二元运算 $\\cdot$，使得对任意 $a,b,c\\in G$ 满足：',
  '（1）**结合律** $(a\\cdot b)\\cdot c=a\\cdot(b\\cdot c)$；',
  '（2）存在**单位元** $e\\in G$，使 $e\\cdot a=a\\cdot e=a$；',
  '（3）对每个 $a\\in G$，存在**逆元** $a^{-1}\\in G$，使 $a\\cdot a^{-1}=a^{-1}\\cdot a=e$，',
  '则称 $(G,\\cdot)$ 为一个**群**。</zDefinition>',
  '',
  '<zTheorem Anchor="lagrange" Description="拉格朗日">设 $G$ 为有限群，$H\\le G$，则 $|H|$ 整除 $|G|$。</zTheorem>',
  '',
  '由 [[ref:lagrange]] 可知，任何子群的阶都整除整个群的阶；结合 [[ref:group]] 的定义，还可以进一步讨论陪集分解。',
  '这一结论是 [[ref:ch-groups]] 中最早出现、也最常用的定量结果之一。',
  '',
  '<zCorollary Anchor="element-order">有限群 $G$ 中每个元素的**阶**都整除 $|G|$。</zCorollary>',
  '',
  '<zLemma Anchor="subgroup-test" Description="子群判别法">设 $H$ 是群 $G$ 的非空子集，则 $H\\le G$ 当且仅当对任意 $a,b\\in H$ 都有 $ab^{-1}\\in H$。</zLemma>',
  '',
  '## 子群与陪集 {#subgroups}',
  '',
  '<zDefinition Anchor="subgroup">设 $H$ 是群 $G$ 的非空子集。若 $H$ 在 $G$ 的运算下也构成群，则称 $H$ 为 $G$ 的**子群**，记作 $H\\le G$。</zDefinition>',
  '',
  '<zExample Anchor="cosets-z">在 $(\\mathbb{Z},+)$ 中，对任意 $n\\in\\mathbb{Z}$，集合',
  '$$n\\mathbb{Z}=\\{nk\\mid k\\in\\mathbb{Z}\\}$$',
  '都是 $\\mathbb{Z}$ 的**子群**。下表列出 $n=3$ 时的三个陪集：',
  '',
  '| 陪集 | 代表元 | 元素 |',
  '| --- | --- | --- |',
  '| $3\\mathbb{Z}$ | $0$ | $\\ldots,-3,0,3,\\ldots$ |',
  '| $1+3\\mathbb{Z}$ | $1$ | $\\ldots,-2,1,4,\\ldots$ |',
  '| $2+3\\mathbb{Z}$ | $2$ | $\\ldots,-1,2,5,\\ldots$ |',
  '',
  '可见 **左陪集** 构成 $\\mathbb{Z}$ 的一个划分。</zExample>',
  '',
  '<zTip>验证**子群**时，先检查**单位元**是否在 $H$ 中往往是最快的切入点。',
  '<zLemma Anchor="nested-id">若 $H\\le G$ 且 $K\\le H$，则 $K\\le G$。这是条目内嵌套条目的演示。</zLemma>',
  '</zTip>',
  '',
  '## 环与域 {#rings}',
  '',
  '<zDefinition Anchor="ring">设 $R$ 是一个非空集合，在 $R$ 上定义了两个二元运算 $+$ 与 $\\cdot$。若 $(R,+)$ 构成**交换群**，$(R,\\cdot)$ 构成**半群**，且乘法对加法满足**分配律**，则称 $(R,+,\\cdot)$ 为**环**。</zDefinition>',
  '',
  '<zTheorem Anchor="quotient-ring" Description="商环基本定理">设 $R$ 是有单位元的环，$I$ 是 $R$ 的**理想**，则**商环** $R/I$ 存在且唯一。</zTheorem>',
  '',
  '在 [[ref:quotient-ring]] 的构造中，**理想**所起的作用恰如**正规子群**在群论中的作用；',
  '而 \\ref{nested-id} 说明了子群关系的传递性。',
  '',
  '<zTip>**理想**在环论中的地位，恰如**正规子群**在群论中的地位。</zTip>',
  '',
  '### 索引演示',
  '',
  '正文中的**左陪集**、**正规子群**、**$p$-群**、**同态**、**商环**、**拉格朗日定理**',
  '等词条会自动进入索引。索引保留公式内容，并按拼音排序、按首字母分组；',
  '页数较多时可以在「排版设置 → 索引」中调整每页列数与密度。',
  '',
  '<div style="border-left:3px solid #8b95a3; padding:.15em 0 .15em 1.1em; color:#4a5561;">',
  '**注记**：这一段写在原生 HTML 块中，其中的 Markdown 依然会被正确解析，',
  '例如行内公式 $\\pi$、*强调* 与 **加粗**，还有列表：',
  '',
  '- 第一项',
  '- 第二项，含公式 $e^{i\\pi}+1=0$',
  '</div>',
  '',
  '## 参考文献 {#refs}',
  '',
  '1. Dummit, D. S., & Foote, R. M. *Abstract Algebra*. Wiley, 2004.',
  '2. Lang, S. *Algebra*. Springer, 2002.'
].join('\n');

/* =========================================================================
   初始化与事件
   ========================================================================= */
function bindEvents() {
  /* 编辑器 */
  editor.addEventListener('input', notifyEdit);
  editor.addEventListener('click', updateCursor);
  editor.addEventListener('keyup', updateCursor);
  editor.addEventListener('select', updateCursor);

  editor.addEventListener('keydown', e => {
    const mod = e.ctrlKey || e.metaKey;
    if (mod && !e.shiftKey && e.key.toLowerCase() === 'b') {
      e.preventDefault();
      surround('**', '**', '粗体');
      return;
    }
    if (mod && !e.shiftKey && e.key.toLowerCase() === 'i') {
      e.preventDefault();
      surround('*', '*', '斜体');
      return;
    }
    if (e.key === 'Tab') {
      e.preventDefault();
      indentSelection(e.shiftKey);
    }
  });

  /* 工具栏 */
  $('mdToolbar').addEventListener('click', e => {
    const btn = e.target.closest('button');
    if (!btn) return;
    if (btn.dataset.z) { insertZTag(btn.dataset.z); return; }
    const act = btn.dataset.act;
    if (!act) return;
    if (act === 'ref') { openRefPicker(); return; }
    if (act === 'anchor') { addAnchorAtCursor(); return; }
    const fn = TB_ACTIONS[act];
    if (fn) { fn(); editor.focus(); }
  });

  /* 顶栏 */
  $('btnOpen').addEventListener('click', openFromFile);
  $('btnSave').addEventListener('click', () => saveToFile(false));
  $('btnSaveAs').addEventListener('click', () => saveToFile(true));
  $('btnExport').addEventListener('click', exportHTML);
  $('btnPrint').addEventListener('click', printDocument);
  $('btnTheme').addEventListener('click', () => {
    settings.theme = settings.theme === 'dark' ? 'light' : 'dark';
    applyTheme();
    scheduleAutosave();
  });
  $('btnSettings').addEventListener('click', () => {
    if (settingsPanel.hidden) openSettings();
    else closeSettings();
  });
  $('btnCloseSettings').addEventListener('click', closeSettings);
  drawerBackdrop.addEventListener('click', closeSettings);

  $('btnSample').addEventListener('click', () => {
    if (editor.value.trim() && !window.confirm('载入示例会替换当前内容。当前内容已自动保存在浏览器缓存中，是否继续？')) return;
    editor.value = SAMPLE;
    notifyEdit();
    render();
    saveCache();
    toast('已载入示例文档', 'success', 2000);
  });

  /* 视图模式 */
  document.querySelectorAll('.mode-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      settings.mode = btn.dataset.mode;
      appEl.dataset.mode = settings.mode;
      syncModeButtons();
      scheduleAutosave();
      requestAnimationFrame(updatePreviewScale);
    });
  });

  /* 分栏拖动 */
  setupSplitter();

  /* 缩放 */
  $('zoomOut').addEventListener('click', () => setZoom(effectiveScale() - 0.1));
  $('zoomIn').addEventListener('click', () => setZoom(effectiveScale() + 0.1));
  $('zoomLabel').addEventListener('click', fitZoom);
  $('zoomFit').addEventListener('click', fitZoom);
  previewScroll.addEventListener('wheel', e => {
    if (!e.ctrlKey && !e.metaKey) return;
    e.preventDefault();
    setZoom(effectiveScale() + (e.deltaY < 0 ? 0.08 : -0.08));
  }, { passive: false });

  /* 检查 / 帮助 */
  btnDiag.addEventListener('click', openDiagnostics);
  $('btnHelp').addEventListener('click', openShortcuts);
  $('btnShortcuts2').addEventListener('click', openShortcuts);

  /* 设置项 */
  bindSettings();

  /* 文件回退 */
  $('fileInput').addEventListener('change', e => {
    const f = e.target.files && e.target.files[0];
    if (f) openFromInput(f);
    e.target.value = '';
  });

  /* 弹窗 */
  $('modalClose').addEventListener('click', () => closeModal());
  modalBackdrop.addEventListener('click', e => {
    if (e.target === modalBackdrop) closeModal();
  });

  /* 引用链接跳转 */
  pagesEl.addEventListener('click', e => {
    const a = e.target.closest('a.xref');
    if (!a) return;
    e.preventDefault();
    const anchor = a.dataset.anchor;
    if (!anchor) return;
    let target = null;
    try { target = document.getElementById('z-' + anchor); } catch (err) { /* ignore */ }
    if (!target) {
      const nodes = pagesEl.querySelectorAll('[data-anchor]');
      for (const n of nodes) {
        if (n.dataset.anchor === anchor) { target = n; break; }
      }
    }
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'center' });
      target.classList.remove('flash-target');
      void target.offsetWidth;
      target.classList.add('flash-target');
      setTimeout(() => target.classList.remove('flash-target'), 1500);
    }
  });

  /* 全局快捷键 */
  document.addEventListener('keydown', e => {
    const mod = e.ctrlKey || e.metaKey;
    if (mod) {
      const key = e.key.toLowerCase();
      if (key === 's') {
        e.preventDefault();
        saveToFile(e.shiftKey);
        return;
      }
      if (key === 'o') { e.preventDefault(); openFromFile(); return; }
      if (key === 'p') { e.preventDefault(); printDocument(); return; }
      if (key === ',') { e.preventDefault(); openSettings(); return; }
      if (key === '/') { e.preventDefault(); openShortcuts(); return; }
    }
    if (e.key === 'Escape') {
      if (!modalBackdrop.hidden) { closeModal(); return; }
      if (!settingsPanel.hidden) { closeSettings(); return; }
    }
  });

  /* 窗口 / 缓存 */
  window.addEventListener('resize', () => {
    requestAnimationFrame(updatePreviewScale);
    fitAfterResize();
  });
  let resizeTimer = null;
  function fitAfterResize() {
    if (settings.previewZoom !== 'fit') return;
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(updatePreviewScale, 80);
  }
  window.addEventListener('beforeunload', () => {
    clearTimeout(autosaveTimer);
    saveCache();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) saveCache();
  });

  window.addEventListener('beforeprint', () => { flushRender(); });
  window.addEventListener('afterprint', () => setTimeout(updatePreviewScale, 120));
}

const TB_ACTIONS = {
  bold:   () => surround('**', '**', '粗体'),
  italic: () => surround('*', '*', '斜体'),
  strike: () => surround('~~', '~~', '删除线'),
  code:   () => surround('`', '`', 'code'),
  math:   () => surround('$', '$', 'x'),
  h1:     () => applyHeading(1),
  h2:     () => applyHeading(2),
  h3:     () => applyHeading(3),
  ul:     () => applyList('- '),
  ol:     () => applyList('1. '),
  quote:  () => applyQuote(),
  table:  () => insertText('\n| 列 1 | 列 2 | 列 3 |\n| --- | --- | --- |\n| 内容 | 内容 | 内容 |\n'),
  hr:     () => insertText('\n\n---\n\n')
};

function bindSettings() {
  const size = $('setSize');
  size.addEventListener('input', () => {
    settings.size = parseFloat(size.value);
    $('setSizeVal').textContent = settings.size.toFixed(settings.size % 1 ? 1 : 0) + ' px';
    settingChanged(90);
  });
  const lh = $('setLH');
  lh.addEventListener('input', () => {
    settings.lh = parseFloat(lh.value);
    $('setLHVal').textContent = Number(settings.lh).toFixed(2);
    settingChanged(90);
  });
  $('setFont').addEventListener('change', e => {
    settings.font = e.target.value;
    settingChanged();
  });
  $('setItemLayout').addEventListener('change', e => {
    settings.itemLayout = e.target.value;
    settingChanged();
  });
  $('setCover').addEventListener('change', e => { settings.cover = e.target.checked; settingChanged(60); });
  $('setTOC').addEventListener('change', e => { settings.toc = e.target.checked; settingChanged(60); });
  $('setTOCItems').addEventListener('change', e => { settings.tocItems = e.target.checked; settingChanged(60); });
  $('setHF').addEventListener('change', e => { settings.hf = e.target.checked; settingChanged(60); });
  $('setPageNum').addEventListener('change', e => { settings.pageNum = e.target.checked; settingChanged(60); });
  $('setNumbering').addEventListener('change', e => { settings.numbering = e.target.value; settingChanged(60); });
  $('setRefStyle').addEventListener('change', e => { settings.refStyle = e.target.value; settingChanged(60); });
  $('setIndex').addEventListener('change', e => {
    settings.index = e.target.checked;
    $('indexTermsWrap').hidden = !settings.index;
    settingChanged(60);
  });
  $('setIndexSort').addEventListener('change', e => { settings.indexSort = e.target.value; settingChanged(60); });
  $('setIndexGroups').addEventListener('change', e => { settings.indexGroups = e.target.checked; settingChanged(60); });
  $('setIndexCols').addEventListener('change', e => { settings.indexCols = clamp(parseInt(e.target.value, 10) || 2, 1, 3); settingChanged(60); });
  $('setIndexDensity').addEventListener('change', e => { settings.indexDensity = e.target.value; settingChanged(60); });

  $('indexTermSearch').addEventListener('input', applyTermFilter);
  $('idxAll').addEventListener('click', () => {
    lastIndexEntries.forEach(e => indexExcluded.delete(e.key));
    document.querySelectorAll('#indexTerms input[type=checkbox]').forEach(cb => { cb.checked = true; });
    updateIndexCountText();
    scheduleRender(140);
    scheduleAutosave();
  });
  $('idxNone').addEventListener('click', () => {
    lastIndexEntries.forEach(e => indexExcluded.add(e.key));
    document.querySelectorAll('#indexTerms input[type=checkbox]').forEach(cb => { cb.checked = false; });
    updateIndexCountText();
    scheduleRender(140);
    scheduleAutosave();
  });

  $('drawerSave').addEventListener('click', () => saveToFile(false));
  $('drawerSaveAs').addEventListener('click', () => saveToFile(true));
}

function setupSplitter() {
  const splitter = $('splitter');
  const workspace = $('workspace');
  let dragging = false;

  const onMove = e => {
    if (!dragging) return;
    const rect = workspace.getBoundingClientRect();
    const pct = clamp(((e.clientX - rect.left) / rect.width) * 100, 24, 72);
    settings.editorWidth = Math.round(pct * 10) / 10;
    document.documentElement.style.setProperty('--editor-w', settings.editorWidth + '%');
    requestAnimationFrame(updatePreviewScale);
  };
  const onUp = () => {
    if (!dragging) return;
    dragging = false;
    splitter.classList.remove('dragging');
    workspace.classList.remove('dragging');
    scheduleAutosave();
  };

  splitter.addEventListener('pointerdown', e => {
    if (window.innerWidth <= 860) return;
    dragging = true;
    splitter.classList.add('dragging');
    workspace.classList.add('dragging');
    try { splitter.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    e.preventDefault();
  });
  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);
  window.addEventListener('pointercancel', onUp);
  splitter.addEventListener('dblclick', () => {
    settings.editorWidth = 42;
    document.documentElement.style.setProperty('--editor-w', '42%');
    requestAnimationFrame(updatePreviewScale);
    scheduleAutosave();
  });

  if (window.ResizeObserver) {
    const ro = new ResizeObserver(() => requestAnimationFrame(updatePreviewScale));
    ro.observe(previewScroll);
  }
}

function init() {
  setupMarked();
  setupDropZone();

  const restored = restore();
  if (!restored) {
    editor.value = SAMPLE;
    fileDirty = true;
  }

  applyRootVars();
  syncSettingsUI();
  updateDirty();
  updateCursor();
  updateEditorStats();
  bindEvents();

  document.documentElement.style.setProperty('--z-head-w', 'max-content');
  setSaveState('ok', restored ? '已恢复浏览器缓存' : '尚未自动保存');

  render();
  setTimeout(updatePreviewScale, 40);
  setTimeout(updatePreviewScale, 260);

  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(() => {
      render();
      setTimeout(updatePreviewScale, 60);
    }).catch(() => {});
  }

  tryRestoreFileHandle().then(() => {
    updateDocName();
  });

  if (!restored) {
    setTimeout(saveCache, 500);
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}

/* =========================================================================
   调试 / 测试接口
   ========================================================================= */
window.md2scholar = {
  version: '2.0',
  render,
  saveCache,
  get settings() { return Object.assign({}, settings); },
  get anchors() { return Array.from(currentAnchors.entries()); },
  get diagnostics() { return diagnostics.slice(); },
  get pages() { return currentPageCount; },
  setText(text) {
    editor.value = String(text);
    notifyEdit();
    flushRender();
  }
};

window.__MD2S_TEST__ = {
  parseAttrs,
  parseZ,
  scanZTag,
  maskCodeForZ,
  materializeMdTokens,
  restoreAllTokens,
  transliterate,
  groupLetter,
  sortIndexEntries,
  extractIndexTerm,
  indexTermKey,
  trimTermPunct,
  cachedMath,
  render
};

})();
