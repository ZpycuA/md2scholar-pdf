# md2scholar

A browser-based academic typesetting tool with a desktop-editor feel. Write in
Markdown, tag definitions / theorems / lemmas, add stable anchors and automatic
cross-references, and print or export a clean A4 document with cover page,
table of contents, running headers, footers, page numbers, and a real index.

Everything runs in the browser. No server, no build step is required to use the
app: open `index.html` and write.

---

## Table of Contents

- [Highlights](#highlights)
- [Quick Start](#quick-start)
- [The Interface](#the-interface)
- [Saving and Opening Files](#saving-and-opening-files)
- [Syntax Reference](#syntax-reference)
  - [Document Metadata](#document-metadata)
  - [Running Header and Footer](#running-header-and-footer)
  - [Content Item Tags](#content-item-tags)
  - [Item Attributes](#item-attributes)
  - [Stable Anchors and Cross-References](#stable-anchors-and-cross-references)
  - [Math](#math)
  - [Index Terms](#index-terms)
  - [Standard Markdown](#standard-markdown)
- [Numbering Rules](#numbering-rules)
- [Element Layout Modes](#element-layout-modes)
- [Pagination and Page Numbers](#pagination-and-page-numbers)
- [Settings Reference](#settings-reference)
- [Export and Printing](#export-and-printing)
- [Keyboard Shortcuts](#keyboard-shortcuts)
- [Editing and Building the Source](#editing-and-building-the-source)
- [Notes and Limitations](#notes-and-limitations)
- [Acknowledgements](#acknowledgements)
- [License](#license)

---

## Highlights

- **Windowed desktop-style UI** — title bar, editor pane, preview pane, status
  bar, resizable splitter, focus modes, light/dark themes.
- **Two-level saving** — automatic save to browser storage, plus explicit
  Save / Save As to a real `.md` file. On Chromium browsers the same file handle
  is reused, so repeated saves overwrite the original file without a new dialog.
- **Stable anchors and automatic references** — give any item
  `Anchor="lagrange"` (or any heading `{#groups}`) and write
  `[[ref:lagrange]]`. The displayed number is always the latest one, even when
  earlier content is added or removed.
- **Real index** — bold terms become index entries; math inside bold terms is
  preserved. Page numbers are ascending and comma-separated. Sort by pinyin,
  initial letter, character code, or first appearance; group by A–Z; choose
  1–3 columns and four density levels.
- **Comfortable item layout** — by default the label and body share a line and
  the body uses the full column width. Optional hanging or uniformly aligned
  label columns are available.
- **Long-item continuation** — a theorem or example that does not fit in the
  remaining space continues on the next page with a **（续）** head instead of
  leaving a large blank area; can be disabled.
- **Robust nesting** — items inside tables, lists, blockquotes, raw HTML blocks
  and other items are supported. Fenced code, inline code and raw code blocks
  are protected from accidental tag parsing.
- **Performance-minded pipeline** — cached Markdown bodies and KaTeX output,
  one-pass arithmetic pagination, one-pass index measurement, deferred settings
  panels, and adaptive render debouncing.

---

## Quick Start

1. Put `index.html` anywhere and open it in a modern browser (Chrome, Edge,
   Firefox, Safari).
2. Write Markdown in the left pane; the right pane shows the paginated A4
   preview.
3. Press **Ctrl/Cmd + S** to write a `.md` file, or use **PDF** to print / save
   as PDF.

The example document that loads on first use demonstrates metadata, anchors,
references, nested items, a table, raw HTML with Markdown, and the index.

> The page loads `marked` and KaTeX from jsDelivr. An internet connection is
> needed on the first load. To work offline, vendor those two libraries locally
> and update the two `<script>` / `<link>` tags in `index.html`.

---

## The Interface

- **Title bar** — current file name, unsaved-to-file indicator, view mode,
  Open / Save / Save As / Export HTML / PDF, theme and settings buttons.
- **Editor pane** — Markdown source, formatting toolbar, live character/line
  count and cursor position.
- **Preview pane** — paginated A4 pages, page count, zoom controls, fit-width
  button, autosave status, document check status, shortcut help.
- **Drag the splitter** between the panes to resize; double-click it to reset.
- **View modes** — Editor only, Split, Preview only. On narrow screens the split
  view stacks vertically.

The preview supports `Ctrl/Cmd + wheel` zooming. The zoom level is remembered.

---

## Saving and Opening Files

### Autosave (browser cache)

Every change is written to `localStorage` after a short debounce (about 0.85 s),
and again when the tab is hidden or closed. On the next visit the document,
settings, excluded index terms, cursor position, and current file name are
restored automatically.

The footer shows **已自动保存 · HH:MM:SS** when the cache write succeeds. If the
browser blocks or fills `localStorage`, the status turns into an error; use
**Save to file** to keep your work.

### Save to file

- **Ctrl/Cmd + S** or **保存** saves the Markdown source.
- **Ctrl/Cmd + Shift + S** or **另存为** always asks for a new location.
- On browsers that support the File System Access API (Chromium-based),
  `md2scholar` remembers the chosen file handle (also across reloads via
  IndexedDB) and writes directly to it on later saves. The system save dialog
  normally reopens in the last-used directory, so choosing the same file again
  replaces it.
- On browsers without that API, Save falls back to downloading a `.md` file. The
  download dialog remembers the last directory in the same way; choose the
  original file name to replace it. (Some browsers append ` (1)` instead of
  overwriting; this is a browser policy, not the app.)

> The autosave cache and the file on disk are independent. The orange dot next
> to the file name means there are changes that have not been written to the
> file yet; autosaving does not clear that dot.

### Open

Use **Open**, `Ctrl/Cmd + O`, or drag a `.md` / `.markdown` / `.txt` file onto
the window. When the File System Access API is available, the selected handle is
remembered for later saves.

---

## Syntax Reference

### Document Metadata

These tags may appear anywhere, but only the first occurrence of each is used.
They are removed from the body.

| Tag | Purpose |
| --- | --- |
| `<zTitle>...</zTitle>` | Document title (cover page and default file name). |
| `<zAuthor>...</zAuthor>` | Author name(s). |
| `<zNote>...</zNote>` | Institution, term, version, or any extra cover note. |
| `<zHeader>...</zHeader>` | Running header on TOC, body, and index pages. |
| `<zFooter>...</zFooter>` | Running footer on TOC, body, and index pages. |

Inline Markdown and math are supported inside these tags.

```markdown
<zTitle>Lecture Notes on Abstract Algebra</zTitle>
<zAuthor>Jane Doe</zAuthor>
<zNote>Department of Mathematics · Spring 2026</zNote>
```

The cover is generated only when at least one of `zTitle`, `zAuthor`, or `zNote`
is present and **Cover page** is enabled in settings.

### Running Header and Footer

```markdown
<zHeader>Abstract Algebra</zHeader>
<zFooter>Department of Mathematics</zFooter>
```

The cover never receives a header, footer, or page number. The header is
centered and underlined by a thin rule; the footer text is left-aligned and the
page number is centered.

### Content Item Tags

| Tag | Rendered label |
| --- | --- |
| `<zDefinition>...</zDefinition>` | 定义 |
| `<zTheorem>...</zTheorem>` | 定理 |
| `<zCorollary>...</zCorollary>` | 推论 |
| `<zLemma>...</zLemma>` | 引理 |
| `<zExample>...</zExample>` | 例 |
| `<zTip>...</zTip>` | 点拨 |

Examples and tips render in a light bordered panel. Each body is full Markdown:
multiple paragraphs, lists, display math, tables, raw HTML, and nested items are
allowed.

Item tags are **block-level**. You may write several item tags and text lines on
consecutive lines without blank lines; after parsing, each item remains its own
block and the surrounding text is split into paragraphs. This keeps long sections
paginating correctly.

```markdown
<zDefinition>A group is a pair $(G, \cdot)$ ...</zDefinition>

<zTheorem Description="Lagrange">
Let $G$ be a finite group and $H \le G$. Then $|H|$ divides $|G|$.
</zTheorem>

<zExample>
In $(\ZZ,+)$, every subgroup has the form $n\ZZ$:

| $n$ | subgroup |
| --- | --- |
| 2 | $2\ZZ$ |
| 3 | $3\ZZ$ |
</zExample>
```

### Item Attributes

Attributes are case-insensitive. Values may use single or double quotes and may
contain `>`.

| Attribute | Meaning |
| --- | --- |
| `Description` | Appended to the number in parentheses: **定理 1.2.1（拉格朗日）**. |
| `Anchor` | Stable unique identifier used by cross-references. |

```markdown
<zTheorem Anchor="lagrange" Description="拉格朗日">
...
</zTheorem>
```

### Stable Anchors and Cross-References

Numbers change when content is inserted or removed. Anchors do not.

**Item anchor**

```markdown
<zLemma Anchor="subgroup-test">...</zLemma>
```

**Heading anchor** — append `{#identifier}` to the heading line:

```markdown
## 子群与陪集 {#subgroups}
```

The marker is not displayed. **Anchor names must be unique.** Duplicate or
invalid anchors are reported in the document check panel; the first definition
wins.

**Reference it from anywhere in the body:**

```markdown
由 [[ref:lagrange]] 可知……        <!-- renders as 定理 1.2.1 -->
参见 [[ref:subgroups]]。            <!-- renders as 第 1.1 节 -->
也可以写成 \ref{lagrange} 或 {{ref:lagrange}}。
```

References are resolved after numbering, so every reference automatically shows
the latest number. In the preview, click a reference to jump to its target.
Unresolved references display `??` in red and are listed under **文档检查**.

Reference display style is configurable: **完整（定理 1.2.1）** or
**仅编号（1.2.1）**.

> Anchors do not have to be in Latin letters, but ASCII identifiers such as
> `lagrange`, `grp-def`, `ch:groups` are easier to type and share.

### Math

Math is rendered with KaTeX.

| Delimiter | Mode |
| --- | --- |
| `$...$` | Inline |
| `$$...$$` | Display |
| `\(...\)` | Inline |
| `\[...\]` | Display |

Predefined macros:

| Macro | Expands to |
| --- | --- |
| `\RR` | `\mathbb{R}` |
| `\NN` | `\mathbb{N}` |
| `\ZZ` | `\mathbb{Z}` |
| `\QQ` | `\mathbb{Q}` |
| `\CC` | `\mathbb{C}` |
| `\FF` | `\mathbb{F}` |
| `\dd` | `\mathrm{d}` |
| `\ee` | `\mathrm{e}` |

```markdown
The group $(\ZZ,+)$ is cyclic.

$$
\int_0^1 x^2 \dd x = \frac{1}{3}
$$
```

Math inside fenced code, inline code, raw `<pre>` / `<code>` blocks, and HTML
comments is protected and is not rendered.

### Index Terms

Any **bold** or `<strong>` / `<b>` text in the body becomes an index entry.
Bold text inside item labels (`定理 1.2.1`) is ignored.

The **name after an item number** is also indexed by default. For example,
`<zTheorem Description="拉格朗日">` adds **拉格朗日** to the index, and
`<zLemma Description="子群判别法">` adds **子群判别法**. The name is taken from
the rendered item label, so math and formatting inside it are preserved. Toggle
**条目名称** under 设置 → 索引 if you do not want these names indexed. Continuation
heads (`（续）`) are not indexed a second time.

```markdown
群 $(G,\cdot)$ 中，**左陪集** 与 **正规子群** 是基本对象；
特别地，**$p$-群** 的阶是 $p$ 的幂。
```

The example creates index entries for `左陪集`, `正规子群`, and `$p$-群`.
**Math inside bold terms is preserved** in the index; it is no longer silently
dropped.

Index options (see [Settings](#settings-reference)):

- **Sort** — 拼音（全拼）, 首字母, 字符编码, 出现顺序.
- **A–Z grouping** — inserts group headings such as **A**, **B**, … for pinyin
  and initial-letter sorting.
- **Columns per page** — 1, 2, or 3.
- **Density** — 宽松 / 标准 / 紧凑 / 极紧.
- **Term selection** — every detected term has a checkbox; excluded terms are
  remembered.

Within an entry, page numbers are always ascending and separated by commas:
`3, 7, 12`. Terms that appear twice on the same page are listed once.

### Standard Markdown

GitHub-Flavored Markdown is supported through `marked`:

- headings `#`–`######`
- bold, italic, strikethrough, inline code
- ordered / unordered / nested lists
- blockquotes
- fenced code blocks (backticks or tildes)
- tables
- links and images
- horizontal rules
- raw HTML blocks

**Markdown inside raw HTML blocks is parsed.** For example:

```markdown
<div style="border-left: 3px solid #8b95a3; padding-left: 1em;">
**Note.** Inline math $\pi$ and *emphasis* still work, and so do lists:

- first
- second, with $e^{i\pi}+1=0$
</div>
```

Item tags also work inside raw HTML blocks, tables, list items, and other items.
They are replaced by placeholders before Markdown parsing, so complex structures
are not broken.

---

## Numbering Rules

Numbering is hierarchical and depends on headings.

- Every heading level occupies one counter level.
- Every item increments a counter **directly below the current heading**.
- Encountering a heading resets the item counter.
- Unused heading levels are omitted (no trailing `.0`).

By default, **all item types share one sequence** within a section:

```markdown
# Part                    →  1
## Chapter A              →  1.1
<zDefinition>...</zDefinition>   →  Definition 1.1.1
<zDefinition>...</zDefinition>   →  Definition 1.1.2
<zTheorem Description="X">...</zTheorem>  →  Theorem 1.1.3 (X)
## Chapter B              →  1.2
<zLemma>...</zLemma>             →  Lemma 1.2.1
```

If you prefer separate counters per item type (Definition 1.1.1, Theorem 1.1.1,
Definition 1.1.2, …), switch **条目编号** to **分类编号** in settings.

Nested items are numbered in document order and use the same counters.

---

## Element Layout Modes

Set the mode under **版式 → 条目版式**.

| Mode | Behavior |
| --- | --- |
| **接排** (default) | Label and first paragraph begin on the same line; subsequent lines use the full column width. There is no empty label column. |
| **悬挂** | Label sits in its own column sized to that label; the body starts to the right and subsequent lines align with the body. |
| **统一对齐** | All labels share one column width, so every body starts at the same horizontal position. Useful for uniform theorem lists. |

If the first block of an item is a table, display math, list, blockquote, or
image, the run-in mode automatically puts the label on its own line so the
complex block can use the full width. Very long labels also fall back to a
block label.

---

## Pagination and Page Numbers

- A4 pages: 210 mm × 297 mm, 20 mm margins.
- Content flows into pages between block elements. Long items can be continued
  across pages: when an item does not fit in the remaining space, its body is
  split at paragraph boundaries and the continuation starts with the same label
  plus **（续）**. This avoids large blank areas. Disable **长条目跨页** if you
  prefer every item to stay intact; a single block taller than one page is then
  allowed to grow and print naturally.
- TOC pages use lowercase Roman numerals (`i`, `ii`, …).
- Body pages use Arabic numerals starting from `1`.
- Index pages continue the body numbering.
- The cover receives no header, footer, or page number.

Page numbers in the TOC and index refer to the final paginated layout.

After the arithmetic page packing, each page is measured against its real content
height; any block that still overflows is moved to the top of the next page and
the check cascades forward. This final pass prevents text from being clipped at
the bottom of a page (for example after a font loads or after an item is split).

---

## Settings Reference

Open with **⚙** or `Ctrl/Cmd + ,`.

### 版式

| Option | Range / values | Default |
| --- | --- | --- |
| 正文字号 | 12–18 px | 15 px |
| 行高 | 1.2–2.0 | 1.55 |
| 字体 | 衬线 / 无衬线 | 衬线 |
| 条目版式 | 接排 / 悬挂 / 统一对齐 | 接排 |

### 结构与编号

| Option | Default | Effect |
| --- | --- | --- |
| 封面 | On | Build a cover when metadata exists. |
| 目录 | On | Generate TOC pages. |
| 目录包含条目 | Off | Add definitions, theorems, etc. to the TOC. |
| 页眉页脚 | On | Use `zHeader` / `zFooter`. |
| 页码 | On | Roman TOC, Arabic body. |
| 条目编号 | 连续 | Shared sequence or per-type sequence. |
| 长条目跨页 | On | Split long items at paragraph boundaries; continuation heads end with （续）. |
| 引用显示 | 完整 | `定理 1.2.1` vs `1.2.1`. |

### 索引

| Option | Values | Default |
| --- | --- | --- |
| 生成索引 | On / Off | On |
| 条目名称 | On / Off | On |
| 排序 | 拼音 / 首字母 / 字符编码 / 出现顺序 | 拼音 |
| A–Z 分组 | On / Off | On |
| 每页列数 | 1 / 2 / 3 | 2 |
| 索引密度 | 宽松 / 标准 / 紧凑 / 极紧 | 标准 |

The term list below the options lets you search, select, or exclude individual
terms. The selected state is saved with the document cache.

### 锚点与交叉引用

Lists every anchor in document order with its current type and number. Click a
row or the copy button to copy `[[ref:anchor]]`.

### 文件与自动保存

Shows the current file name and autosave state, with direct buttons for **保存到
文件** and **另存为**.

All settings are applied immediately and saved to the browser cache.

---

## Export and Printing

### Print / Save PDF

Click **PDF** or press `Ctrl/Cmd + P`. The print stylesheet hides the editor and
UI, keeps the A4 page geometry, preserves color backgrounds, and breaks exactly
between logical pages. Choose **Save as PDF** in the browser dialog.

### Export HTML

Click **HTML** in the title bar. The exported file:

- contains the fully paginated pages and inline styles;
- keeps KaTeX CSS from jsDelivr (math needs network access unless you vendor it);
- keeps anchor links working;
- includes a print stylesheet, so it can be printed from any machine;
- uses the document title as the file name.

---

## Keyboard Shortcuts

| Action | Shortcut |
| --- | --- |
| Save to file | `Ctrl/Cmd + S` |
| Save As | `Ctrl/Cmd + Shift + S` |
| Open | `Ctrl/Cmd + O` |
| Print / PDF | `Ctrl/Cmd + P` |
| Settings | `Ctrl/Cmd + ,` |
| Shortcut help | `Ctrl/Cmd + /` |
| Bold / italic | `Ctrl/Cmd + B` / `Ctrl/Cmd + I` |
| Indent / outdent | `Tab` / `Shift + Tab` |
| Close modal / drawer | `Esc` |

Additional editor actions are available in the Markdown toolbar: headings,
lists, quotes, tables, rules, all six item types, **引用** (insert a reference),
and **# 锚点** (add or update an anchor on the item or heading at the cursor).

---

## Editing and Building the Source

`index.html` is a self-contained build product. The maintainable sources live in
`src/`:

```text
src/
  template.html     markup and inline-script slots
  styles.css        UI + document + print styles
  app.js            parser, renderer, paginator, index, editor, file handling
  pinyin-data.js    generated pinyin reading table
tools/
  build.py          inlines the sources and writes index.html
```

Rebuild after editing:

```bash
python3 tools/build.py
```

Users do **not** need this step; they only need the generated `index.html`.

### Add a new item type

Edit `Z_ITEM_TYPES` near the top of `src/app.js`:

```js
const Z_ITEM_TYPES = {
  zDefinition: '定义',
  zTheorem:    '定理',
  // ...
  zRemark:     '注记'
};
```

The parser, numbering, anchors, reference labels and TOC pick it up
automatically.

### Add a meta tag

Extend `Z_META_TAGS`, then render it in `buildCover()` if it belongs on the
cover.

### Add a KaTeX macro

Extend `KATEX_MACROS` in `src/app.js`.

### Change page geometry

Adjust the `.page` dimensions and padding in `src/styles.css` and the constants
in `PAGE` near the top of `src/app.js` (content width / height in mm).

### Pinyin data

`src/pinyin-data.js` is generated from
[pinyin-pro](https://github.com/zh-lx/pinyin-pro) (MIT). It stores one default
tone-free reading per CJK character in the basic U+4E00–U+9FFF block, packed as
10-bit indexes. Regenerate it only if you need different readings or character
coverage.

---

## Notes and Limitations

- **First load needs a network connection** for `marked` and KaTeX (jsDelivr).
  Vendor them locally for offline use.
- **Pagination is computed in the browser.** Long items can continue across
  pages at paragraph boundaries (setting: 长条目跨页). A single block taller than
  one page is allowed to overflow rather than being cut; its logical page may
  span more than one physical printed page.
- **Anchors are explicit.** They are not generated automatically. Duplicate
  anchors, invalid anchor characters, unresolved references, and KaTeX errors
  are listed under **文档检查**.
- **References use the display form at render time.** If you change
  `refStyle`, numbers update immediately; if an anchor is missing, `??` is
  shown.
- **Index terms are bold text and item `Description` names.** Italic text,
  headings, and item numbers themselves do not
  become index entries. Only the first occurrence for a given key is used for
  display; pages are merged and sorted ascending.
- **Pinyin sorting uses default readings.** Polyphonic characters (for example
  重, 行) are read with their most common standalone reading; context-sensitive
  phrase readings are not applied.
- **`localStorage` is finite.** Very large documents may exceed the browser
  quota; the status bar reports a cache failure. Save to a file in that case.
- **Direct overwrite of the original file** requires the File System Access API
  (Chromium-based browsers). Other browsers fall back to downloads.
- **Only the first occurrence of each metadata tag is used.**
- **Fenced code, inline code, raw `<pre>` / `<code>` blocks, and HTML comments
  are protected** from tag parsing. Four-space indented code blocks are not
  separately masked; avoid putting item tags inside them.
- **Print backgrounds** rely on the browser's “Background graphics” option for
  example/tip panels. Most browsers preserve them with the included print CSS.

---

## Acknowledgements

- [marked](https://github.com/markedjs/marked) — Markdown parser (MIT).
- [KaTeX](https://katex.org/) — math typesetting (MIT).
- [pinyin-pro](https://github.com/zh-lx/pinyin-pro) — source of the bundled
  pinyin readings (MIT).

See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) for the full pinyin-pro
license text.

---

## License

MIT. Use it, fork it, and adapt it to your own writing workflow.
