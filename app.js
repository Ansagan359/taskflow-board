/**
 * TaskFlow — a small, dependency-free kanban board.
 *
 * State lives in localStorage, so the board survives reloads with no backend.
 * Drag & drop uses the native HTML5 API; everything is rendered from a single
 * `state` object so the UI can never drift out of sync with the data.
 */
(() => {
  'use strict';

  const STORAGE_KEY = 'taskflow.board.v1';

  const COLUMNS = [
    { id: 'todo', title: 'To do', color: '#6b6b70' },
    { id: 'doing', title: 'In progress', color: '#6e56f7' },
    { id: 'review', title: 'Review', color: '#f7b955' },
    { id: 'done', title: 'Done', color: '#4ade80' },
  ];

  const PRIORITY_LABEL = { low: 'Low', normal: 'Normal', high: 'High' };

  /** @type {{ tasks: Array<{id:string,title:string,notes:string,priority:string,column:string,order:number}> }} */
  let state = load();

  const board = document.getElementById('board');
  const editor = document.getElementById('editor');
  const editorForm = document.getElementById('editorForm');
  const editorTitle = document.getElementById('editorTitle');
  const titleInput = document.getElementById('taskTitle');
  const notesInput = document.getElementById('taskNotes');
  const priorityInput = document.getElementById('taskPriority');
  const counter = document.getElementById('counter');

  let editingId = null; // null → creating; string → editing existing task

  // ── Persistence ───────────────────────────────
  function load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) return JSON.parse(raw);
    } catch (_) {
      /* corrupted or unavailable storage — fall through to seed */
    }
    return seed();
  }

  function save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (_) {
      /* storage full or blocked — the app still works for this session */
    }
  }

  function seed() {
    return {
      tasks: [
        { id: uid(), title: 'Welcome to TaskFlow 👋', notes: 'Drag me to another column.', priority: 'normal', column: 'todo', order: 0 },
        { id: uid(), title: 'Add a task', notes: 'Use the button at the bottom of a column.', priority: 'low', column: 'todo', order: 1 },
        { id: uid(), title: 'Ship the feature', notes: 'Everything saves to your browser automatically.', priority: 'high', column: 'doing', order: 0 },
      ],
    };
  }

  function uid() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  }

  // ── Rendering ─────────────────────────────────
  function render() {
    board.innerHTML = '';

    for (const col of COLUMNS) {
      const items = state.tasks
        .filter((t) => t.column === col.id)
        .sort((a, b) => a.order - b.order);

      const column = el('section', 'column');
      column.dataset.column = col.id;

      const head = el('div', 'column__head');
      const title = el('div', 'column__title');
      const dot = el('span', 'column__dot');
      dot.style.background = col.color;
      title.append(dot, document.createTextNode(col.title));
      const count = el('span', 'column__count', String(items.length));
      head.append(title, count);

      const list = el('div', 'list');
      list.dataset.column = col.id;

      if (items.length === 0) {
        list.append(el('p', 'empty', 'Nothing here yet'));
      } else {
        for (const task of items) list.append(renderCard(task));
      }

      const foot = el('div', 'column__foot');
      const addBtn = el('button', 'add-btn', '+ Add task');
      addBtn.type = 'button';
      addBtn.addEventListener('click', () => openEditor(null, col.id));
      foot.append(addBtn);

      wireColumnDrop(list, column, col.id);
      column.append(head, list, foot);
      board.append(column);
    }

    const done = state.tasks.filter((t) => t.column === 'done').length;
    counter.textContent = `${state.tasks.length} tasks · ${done} done`;
  }

  function renderCard(task) {
    const card = el('article', 'card');
    card.dataset.id = task.id;
    card.dataset.priority = task.priority;
    card.draggable = true;

    card.append(el('div', 'card__title', task.title));
    if (task.notes) card.append(el('div', 'card__notes', task.notes));

    const foot = el('div', 'card__foot');
    const badgeClass =
      task.priority === 'high' ? 'badge badge--high' : task.priority === 'low' ? 'badge badge--low' : 'badge';
    foot.append(el('span', badgeClass, PRIORITY_LABEL[task.priority] || 'Normal'));

    const actions = el('div', 'card__actions');
    const edit = iconButton('✎', 'Edit task', () => openEditor(task.id));
    const del = iconButton('✕', 'Delete task', () => removeTask(task.id), true);
    actions.append(edit, del);
    foot.append(actions);
    card.append(foot);

    card.addEventListener('dragstart', (e) => {
      card.classList.add('dragging');
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/plain', task.id);
    });
    card.addEventListener('dragend', () => card.classList.remove('dragging'));

    return card;
  }

  // ── Drag & drop ───────────────────────────────
  function wireColumnDrop(list, column, columnId) {
    const show = (on) => column.classList.toggle('drop-target', on);

    list.addEventListener('dragover', (e) => {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
      show(true);
      const after = cardAfterPoint(list, e.clientY);
      const dragging = document.querySelector('.card.dragging');
      if (!dragging) return;
      if (after == null) list.append(dragging);
      else list.insertBefore(dragging, after);
    });
    list.addEventListener('dragleave', (e) => {
      if (!list.contains(e.relatedTarget)) show(false);
    });
    list.addEventListener('drop', (e) => {
      e.preventDefault();
      show(false);
      const id = e.dataTransfer.getData('text/plain');
      if (id) commitOrder(columnId);
    });
  }

  /** Find the card that the dragged item should be inserted before. */
  function cardAfterPoint(list, y) {
    const cards = [...list.querySelectorAll('.card:not(.dragging)')];
    let closest = null;
    let closestOffset = Number.NEGATIVE_INFINITY;
    for (const card of cards) {
      const box = card.getBoundingClientRect();
      const offset = y - box.top - box.height / 2;
      if (offset < 0 && offset > closestOffset) {
        closestOffset = offset;
        closest = card;
      }
    }
    return closest;
  }

  /** Read the DOM order after a drop and write it back into state. */
  function commitOrder(columnId) {
    const list = board.querySelector(`.list[data-column="${columnId}"]`);
    const ids = [...list.querySelectorAll('.card')].map((c) => c.dataset.id);
    ids.forEach((id, index) => {
      const task = state.tasks.find((t) => t.id === id);
      if (task) {
        task.column = columnId;
        task.order = index;
      }
    });
    save();
    render();
  }

  // ── Editor ────────────────────────────────────
  function openEditor(id, columnId) {
    editingId = id;
    if (id) {
      const task = state.tasks.find((t) => t.id === id);
      if (!task) return;
      editorTitle.textContent = 'Edit task';
      titleInput.value = task.title;
      notesInput.value = task.notes;
      priorityInput.value = task.priority;
      editor.dataset.column = task.column;
    } else {
      editorTitle.textContent = 'New task';
      titleInput.value = '';
      notesInput.value = '';
      priorityInput.value = 'normal';
      editor.dataset.column = columnId || 'todo';
    }
    editor.showModal();
    titleInput.focus();
  }

  editorForm.addEventListener('submit', (e) => {
    const action = e.submitter && e.submitter.value;
    if (action !== 'save') return; // cancel just closes
    e.preventDefault();
    const title = titleInput.value.trim();
    if (!title) return;

    if (editingId) {
      const task = state.tasks.find((t) => t.id === editingId);
      if (task) {
        task.title = title;
        task.notes = notesInput.value.trim();
        task.priority = priorityInput.value;
      }
    } else {
      const column = editor.dataset.column || 'todo';
      const order = state.tasks.filter((t) => t.column === column).length;
      state.tasks.push({ id: uid(), title, notes: notesInput.value.trim(), priority: priorityInput.value, column, order });
    }
    save();
    render();
    editor.close();
  });

  function removeTask(id) {
    state.tasks = state.tasks.filter((t) => t.id !== id);
    save();
    render();
  }

  // ── Topbar actions ────────────────────────────
  document.getElementById('clearDone').addEventListener('click', () => {
    state.tasks = state.tasks.filter((t) => t.column !== 'done');
    save();
    render();
  });

  document.getElementById('reset').addEventListener('click', () => {
    if (confirm('Reset the board to the starter tasks?')) {
      state = seed();
      save();
      render();
    }
  });

  // ── Helpers ───────────────────────────────────
  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  function iconButton(glyph, label, onClick, danger) {
    const b = el('button', danger ? 'icon-btn icon-btn--danger' : 'icon-btn', glyph);
    b.type = 'button';
    b.title = label;
    b.setAttribute('aria-label', label);
    b.addEventListener('click', onClick);
    return b;
  }

  render();
})();
