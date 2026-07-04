# TaskFlow

A calm, fast **kanban board** that runs entirely in your browser. Drag & drop
tasks between columns, set priorities, and everything saves automatically — no
account, no server, no build step.

**[▶ Live demo](https://ansagan359.github.io/taskflow-board/)**

![Vanilla JS](https://img.shields.io/badge/Vanilla_JS-141417?style=flat-square&logo=javascript&logoColor=6e56f7)
![No dependencies](https://img.shields.io/badge/dependencies-0-141417?style=flat-square)
![License MIT](https://img.shields.io/badge/license-MIT-141417?style=flat-square)

## Features

- **Four columns** — To do · In progress · Review · Done
- **Drag & drop** with live re-ordering inside and across columns (native HTML5 API)
- **Priorities** — low / normal / high, shown with a coloured accent
- **Inline editor** — title, notes and priority in a native `<dialog>`
- **Offline-first** — the board is persisted to `localStorage`, so a reload never loses anything
- **Clear done** and **Reset** helpers
- **Responsive** — columns scroll horizontally on phones
- **Zero dependencies** — one HTML file, one stylesheet, one script

## Run it locally

No build step. Just open the file, or serve the folder:

```bash
# option 1 — open directly
open index.html

# option 2 — any static server
python -m http.server 8000
# then visit http://localhost:8000
```

## How it works

The whole app is driven by a single `state` object (`{ tasks: [...] }`). Every
change mutates that object, writes it to `localStorage`, and re-renders the
board from scratch — so the UI can never drift out of sync with the data.
Drag & drop uses the native HTML5 drag events; on drop, the DOM order is read
back and written into each task's `order` field.

```
taskflow-board/
├── index.html   # markup + task editor dialog
├── styles.css   # dark, premium theme
└── app.js       # state, rendering, drag & drop, persistence
```

## License

MIT — see [LICENSE](LICENSE).
