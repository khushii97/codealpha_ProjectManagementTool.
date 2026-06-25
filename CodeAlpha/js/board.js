/* ═══════════════════════════════════════════════════════════════
   board.js — Kanban board rendering & drag-and-drop
   ═══════════════════════════════════════════════════════════════ */

const Board = (() => {
  let currentProjectId = null;
  let dragTask = null;
  let dragOriginCol = null;
  let addingToColumnId = null;

  /* ── Open board ──────────────────────────────────────────── */
  function open(projectId) {
    currentProjectId = projectId;
    render();
    renderBoardMembers(projectId);
  }

  /* ── Render full board ───────────────────────────────────── */
  function render() {
    const project = DB.getProject(currentProjectId);
    if (!project) return;

    // Header
    const dot = document.getElementById('board-color-dot');
    dot.style.background = project.color;
    dot.style.color = project.color;
    document.getElementById('board-title').textContent = project.name;
    document.getElementById('board-tag').textContent = project.tag;

    // Board
    const board = document.getElementById('kanban-board');
    board.innerHTML = '';

    const cols = [...project.columns].sort((a, b) => a.order - b.order);
    cols.forEach(col => {
      board.appendChild(buildColumn(col, project));
    });

    // Add column ghost
    const ghost = document.createElement('div');
    ghost.className = 'add-column-ghost';
    ghost.innerHTML = `
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 5v14M5 12h14"/></svg>
      <span>Add Column</span>`;
    ghost.addEventListener('click', () => UI.openModal('add-column-modal'));
    board.appendChild(ghost);
  }

  /* ── Build Column ────────────────────────────────────────── */
  function buildColumn(col, project) {
    const tasks = DB.getTasksByColumn(col.id);
    const el = document.createElement('div');
    el.className = 'kanban-column';
    el.dataset.columnId = col.id;
    el.style.setProperty('--column-color', col.color);

    el.innerHTML = `
      <div class="column-header">
        <div class="column-color-pip" style="background:${col.color}"></div>
        <div class="column-title" contenteditable="true" spellcheck="false">${col.name}</div>
        <div class="column-count">${tasks.length}</div>
        <button class="btn-icon column-menu-btn" data-col="${col.id}" title="Delete column">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="5" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="12" cy="19" r="1"/></svg>
        </button>
      </div>
      <div class="column-cards" data-column-id="${col.id}"></div>
      <div class="column-footer">
        <button class="add-task-btn" data-col="${col.id}">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 5v14M5 12h14"/></svg>
          Add task
        </button>
      </div>`;

    // Render cards
    const cardsContainer = el.querySelector('.column-cards');
    tasks.forEach(task => cardsContainer.appendChild(buildCard(task)));

    // Column title edit
    const titleEl = el.querySelector('.column-title');
    titleEl.addEventListener('blur', () => {
      const newName = titleEl.textContent.trim();
      if (newName) {
        const p = DB.getProject(currentProjectId);
        const c = p.columns.find(c => c.id === col.id);
        if (c) { c.name = newName; DB.save(); }
      }
    });
    titleEl.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); titleEl.blur(); } });

    // Delete column menu
    el.querySelector('.column-menu-btn').addEventListener('click', (e) => {
      e.stopPropagation();
      if (confirm(`Delete column "${col.name}"? Tasks will be moved to the first column.`)) {
        DB.deleteColumn(currentProjectId, col.id);
        render();
        UI.showToast('Column deleted', 'info');
      }
    });

    // Add task
    el.querySelector('.add-task-btn').addEventListener('click', () => {
      addingToColumnId = col.id;
      populateTaskAssignees();
      UI.openModal('add-task-modal');
      setTimeout(() => document.getElementById('new-task-title').focus(), 100);
    });

    // Drop zone
    setupDropZone(cardsContainer, col.id);

    return el;
  }

  /* ── Build Card ──────────────────────────────────────────── */
  function buildCard(task) {
    const el = document.createElement('div');
    el.className = 'task-card';
    el.dataset.taskId = task.id;
    el.draggable = true;

    // Priority color
    const priorityColors = { low: '#10B981', medium: '#F59E0B', high: '#EF4444', urgent: '#FF4040' };
    el.style.setProperty('--priority-color', priorityColors[task.priority] || 'transparent');

    // Due date display
    let dueHtml = '';
    if (task.dueDate) {
      const due = new Date(task.dueDate + 'T00:00:00');
      const now = new Date(); now.setHours(0,0,0,0);
      const diff = Math.ceil((due - now) / 86400000);
      const cls = diff < 0 ? 'overdue' : diff <= 2 ? 'soon' : '';
      const label = diff < 0 ? `${Math.abs(diff)}d overdue` : diff === 0 ? 'Today' : diff === 1 ? 'Tomorrow' : formatDate(task.dueDate);
      dueHtml = `<span class="card-due ${cls}">
        <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>
        ${label}</span>`;
    }

    // Checklist
    let checkHtml = '';
    if (task.checklist && task.checklist.length) {
      const done = task.checklist.filter(i => i.checked).length;
      const pct  = Math.round((done / task.checklist.length) * 100);
      checkHtml = `<span class="card-checklist-progress">
        <div class="card-checklist-mini-bar"><div class="card-checklist-mini-fill" style="width:${pct}%"></div></div>
        ${done}/${task.checklist.length}</span>`;
    }

    // Assignee
    let assigneeHtml = '';
    if (task.assigneeId) {
      const u = DB.userById(task.assigneeId);
      if (u) {
        const s = DB.avatarStyle(`${u.firstName}${u.lastName}`);
        assigneeHtml = `<div class="card-assignee" style="background:${s.bg};color:${s.text}" title="${u.firstName} ${u.lastName}">${u.firstName[0]}${u.lastName[0]||''}</div>`;
      }
    }

    // Labels
    const labelColors = ['#6C63FF','#EC4899','#F97316','#10B981','#3B82F6'];
    const labelsHtml = (task.labels || []).map((l, i) =>
      `<span class="card-label" style="background:${labelColors[i%labelColors.length]}22;color:${labelColors[i%labelColors.length]}">${l}</span>`
    ).join('');

    // Comment count
    const commentCount = DB.getComments(task.id).length;
    const commentHtml = commentCount > 0 ? `
      <span class="card-comment-count">
        <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z"/></svg>
        ${commentCount}
      </span>` : '';

    el.innerHTML = `
      ${labelsHtml ? `<div class="card-labels">${labelsHtml}</div>` : ''}
      <div class="card-title">${escHtml(task.title)}</div>
      ${task.description ? `<div class="card-desc">${escHtml(task.description)}</div>` : ''}
      <div class="card-meta">
        <div class="card-meta-left">${dueHtml}${checkHtml}</div>
        <div class="card-meta-right">${commentHtml}${assigneeHtml}</div>
      </div>`;

    // Click opens task detail
    el.addEventListener('click', () => Tasks.openDetail(task.id));

    // Drag
    el.addEventListener('dragstart', e => {
      dragTask = task.id;
      dragOriginCol = task.columnId;
      setTimeout(() => el.classList.add('dragging'), 0);
      e.dataTransfer.effectAllowed = 'move';
    });

    el.addEventListener('dragend', () => {
      el.classList.remove('dragging');
      dragTask = null;
    });

    return el;
  }

  /* ── Drop Zones ──────────────────────────────────────────── */
  function setupDropZone(container, columnId) {
    container.addEventListener('dragover', e => {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
      container.closest('.kanban-column').classList.add('drag-over');
    });

    container.addEventListener('dragleave', e => {
      if (!container.contains(e.relatedTarget)) {
        container.closest('.kanban-column').classList.remove('drag-over');
      }
    });

    container.addEventListener('drop', e => {
      e.preventDefault();
      container.closest('.kanban-column').classList.remove('drag-over');
      if (!dragTask) return;

      DB.moveTask(dragTask, columnId);
      WS.emit('task_moved', { taskId: dragTask, columnId, projectId: currentProjectId });
      render();
      UI.showToast('Task moved', 'info');
    });
  }

  /* ── Board Members ───────────────────────────────────────── */
  function renderBoardMembers(projectId) {
    const project = DB.getProject(projectId);
    if (!project) return;
    const container = document.getElementById('board-members');
    container.innerHTML = project.members.map(mid => {
      const u = DB.userById(mid);
      if (!u) return '';
      const s = DB.avatarStyle(`${u.firstName}${u.lastName}`);
      return `<div class="board-member-avatar" style="background:${s.bg};color:${s.text}" title="${u.firstName} ${u.lastName}">${u.firstName[0]}${u.lastName[0]||''}</div>`;
    }).join('');
  }

  /* ── Add Column ──────────────────────────────────────────── */
  document.getElementById('add-column-btn').addEventListener('click', () => {
    UI.openModal('add-column-modal');
    setTimeout(() => document.getElementById('column-name-input').focus(), 100);
  });

  document.getElementById('confirm-add-column-btn').addEventListener('click', () => {
    const name = document.getElementById('column-name-input').value.trim();
    if (!name) { UI.showToast('Column name required', 'error'); return; }
    DB.addColumn(currentProjectId, name);
    document.getElementById('column-name-input').value = '';
    UI.closeModal('add-column-modal');
    render();
    UI.showToast(`Column "${name}" added`, 'success');
  });

  /* ── Add Task (from board) ───────────────────────────────── */
  document.getElementById('create-task-btn').addEventListener('click', () => {
    const title    = document.getElementById('new-task-title').value.trim();
    const desc     = document.getElementById('new-task-desc').value.trim();
    const priority = document.getElementById('new-task-priority').value;
    const assignee = document.getElementById('new-task-assignee').value;
    const due      = document.getElementById('new-task-due').value;

    if (!title) { UI.showToast('Task title required', 'error'); return; }

    const user = DB.currentUser();
    const task = DB.createTask(
      currentProjectId, addingToColumnId,
      title, desc, priority, assignee || null, due || null, user.id
    );

    document.getElementById('new-task-title').value = '';
    document.getElementById('new-task-desc').value  = '';
    document.getElementById('new-task-due').value   = '';
    UI.closeModal('add-task-modal');

    render();
    Projects.renderSidebar();
    WS.emit('task_created', { taskId: task.id, projectId: currentProjectId });
    UI.showToast('Task created!', 'success');
  });

  function populateTaskAssignees() {
    const project = DB.getProject(currentProjectId);
    if (!project) return;
    const sel = document.getElementById('new-task-assignee');
    sel.innerHTML = '<option value="">Unassigned</option>' + project.members.map(mid => {
      const u = DB.userById(mid);
      return u ? `<option value="${u.id}">${u.firstName} ${u.lastName}</option>` : '';
    }).join('');
  }

  /* ── WS Listeners ────────────────────────────────────────── */
  WS.on('task_moved', ({ projectId }) => {
    if (projectId === currentProjectId) render();
  });
  WS.on('new_comment', ({ taskId, comment }) => {
    Tasks.refreshCommentsIfOpen(taskId, comment);
  });

  /* ── Helpers ─────────────────────────────────────────────── */
  function escHtml(s) {
    return (s || '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
  }

  function formatDate(dateStr) {
    if (!dateStr) return '';
    const d = new Date(dateStr + 'T00:00:00');
    return d.toLocaleDateString('en', { month: 'short', day: 'numeric' });
  }

  function getCurrentProjectId() { return currentProjectId; }

  return { open, render, buildCard, renderBoardMembers, getCurrentProjectId, populateTaskAssignees };
})();
