# Third-Party Notices

`md2scholar` itself is MIT-licensed (see `LICENSE`).

The generated pinyin lookup table in `src/pinyin-data.js` is derived from the
default tone-free readings of **pinyin-pro**. The pinyin-pro project is
distributed under the MIT License:

```text
MIT License

Copyright (c) 2022-present zh-lx

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

The application loads the following libraries from jsDelivr at runtime; they
are not bundled into `index.html`:

- **marked** — Copyright (c) 2011-2023, Christopher Jeffrey; MIT License.
- **KaTeX** — Copyright (c) 2013-2023 Khan Academy and other contributors;
  MIT License.
