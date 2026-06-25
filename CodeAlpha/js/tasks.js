/* ═══════════════════════════════════════════════════════════════
   tasks.js — Task detail modal, comments, checklist
   ═══════════════════════════════════════════════════════════════ */

const Tasks = (() => {
  let currentTaskId = null;
  let saveTimer = null;

  /* ── Open Task Detail ────────────────────────────────────── */
  function openDetail(taskId) {
    currentTaskId = taskId;
    WS.setActiveTask(taskId);
    const task = DB.getTask(taskId);
    if (!task) return;

    renderDetail(task);
    UI.openModal('task-modal');
  }

  function renderDetail(task) {
    const project = DB.getProject(task.projectId);

    // Header
    document.getElementById('task-modal-id').textContent = task.tag || task.id;

    // Title & desc (editable)
    const titleEl = document.getElementById('task-modal-title');
    const descEl  = document.getElementById('task-modal-desc');
    titleEl.textContent = task.title;
    descEl.textContent  = task.description || '';

    // Auto-save on edit
    [titleEl, descEl].forEach(el => {
      el.oninput = () => {
        clearTimeout(saveTimer);
        saveTimer = setTimeout(() => {
          DB.updateTask(currentTaskId, {
            title: titleEl.textContent.trim() || task.title,
            description: descEl.textContent.trim(),
          });
          Board.render();
        }, 600);
      };
    });

    // Status select (columns)
    const statusSel = document.getElementById('task-status-select');
    statusSel.innerHTML = (project?.columns || []).map(col =>
      `<option value="${col.id}" ${task.columnId === col.id ? 'selected' : ''}>${col.name}</option>`
    ).join('');
    statusSel.onchange = () => {
      DB.updateTask(currentTaskId, { columnId: statusSel.value });
      Board.render();
    };

    // Priority
    const priSel = document.getElementById('task-priority-select');
    priSel.value = task.priority || 'medium';
    priSel.onchange = () => {
      DB.updateTask(currentTaskId, { priority: priSel.value });
      Board.render();
    };

    // Assignee
    const assignSel = document.getElementById('task-assignee-select');
    assignSel.innerHTML = '<option value="">Unassigned</option>' + (project?.members || []).map(mid => {
      const u = DB.userById(mid);
      return u ? `<option value="${u.id}" ${task.assigneeId === u.id ? 'selected' : ''}>${u.firstName} ${u.lastName}</option>` : '';
    }).join('');
    assignSel.onchange = () => {
      DB.updateTask(currentTaskId, { assigneeId: assignSel.value || null });
      Board.render();
    };

    // Due date
    const dueInput = document.getElementById('task-due-date');
    dueInput.value = task.dueDate || '';
    dueInput.onchange = () => {
      DB.updateTask(currentTaskId, { dueDate: dueInput.value || null });
      Board.render();
    };

    // Labels
    renderLabels(task);
    document.getElementById('task-label-input').onkeydown = e => {
      if (e.key === 'Enter') {
        const val = e.target.value.trim();
        if (val) {
          const t = DB.getTask(currentTaskId);
          t.labels = [...(t.labels || []), val];
          DB.save();
          e.target.value = '';
          renderLabels(t);
          Board.render();
        }
      }
    };

    // Checklist
    renderChecklist(task);

    // Comments
    renderComments(task.id);

    // My avatar for comment
    const me = DB.currentUser();
    if (me) {
      const s = DB.avatarStyle(`${me.firstName}${me.lastName}`);
      document.getElementById('comment-my-avatar').style.cssText =
        `width:28px;height:28px;background:${s.bg};color:${s.text};border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:10px;font-weight:700;flex-shrink:0`;
      document.getElementById('comment-my-avatar').textContent = `${me.firstName[0]}${me.lastName[0]||''}`;
    }

    // Activity
    renderTaskActivity(task.id);

    // Delete
    document.getElementById('delete-task-btn').onclick = () => {
      if (confirm('Delete this task?')) {
        DB.deleteTask(currentTaskId);
        UI.closeModal('task-modal');
        Board.render();
        Projects.renderSidebar();
        UI.showToast('Task deleted', 'info');
      }
    };
  }

  /* ── Labels ──────────────────────────────────────────────── */
  function renderLabels(task) {
    const container = document.getElementById('task-labels');
    container.innerHTML = (task.labels || []).map(l =>
      `<span class="task-label-chip" data-label="${escHtml(l)}">${escHtml(l)} ×</span>`
    ).join('');
    container.querySelectorAll('.task-label-chip').forEach(chip => {
      chip.addEventListener('click', () => {
        const t = DB.getTask(currentTaskId);
        t.labels = t.labels.filter(x => x !== chip.dataset.label);
        DB.save();
        renderLabels(t);
        Board.render();
      });
    });
  }

  /* ── Checklist ───────────────────────────────────────────── */
  function renderChecklist(task) {
    const items = task.checklist || [];
    const done  = items.filter(i => i.checked).length;
    const pct   = items.length ? Math.round((done / items.length) * 100) : 0;

    document.getElementById('checklist-progress').textContent = items.length ? `${done}/${items.length}` : '';
    document.getElementById('checklist-bar').style.width = `${pct}%`;

    const container = document.getElementById('checklist-items');
    container.innerHTML = items.map(item => `
      <div class="checklist-item" data-item="${item.id}">
        <div class="checklist-checkbox ${item.checked ? 'checked' : ''}" data-toggle="${item.id}">
          ${item.checked ? '<svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><path d="M20 6L9 17l-5-5"/></svg>' : ''}
        </div>
        <span class="checklist-text ${item.checked ? 'checked' : ''}">${escHtml(item.text)}</span>
        <button class="checklist-delete btn-icon" data-delete="${item.id}">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 6L6 18M6 6l12 12"/></svg>
        </button>
      </div>`).join('');

    container.querySelectorAll('[data-toggle]').forEach(el => {
      el.addEventListener('click', () => {
        DB.toggleChecklistItem(currentTaskId, el.dataset.toggle);
        renderChecklist(DB.getTask(currentTaskId));
        Board.render();
      });
    });

    container.querySelectorAll('[data-delete]').forEach(el => {
      el.addEventListener('click', () => {
        DB.deleteChecklistItem(currentTaskId, el.dataset.delete);
        renderChecklist(DB.getTask(currentTaskId));
      });
    });

    // Add item
    const input = document.getElementById('checklist-input');
    document.getElementById('add-checklist-btn').onclick = addChecklistItem;
    input.onkeydown = e => { if (e.key === 'Enter') addChecklistItem(); };

    function addChecklistItem() {
      const text = input.value.trim();
      if (!text) return;
      DB.addChecklistItem(currentTaskId, text);
      input.value = '';
      renderChecklist(DB.getTask(currentTaskId));
      Board.render();
    }
  }

  /* ── Comments ────────────────────────────────────────────── */
  function renderComments(taskId) {
    const comments = DB.getComments(taskId);
    const list = document.getElementById('comments-list');
    list.innerHTML = comments.map(c => buildCommentHTML(c)).join('');

    // Send button
    const sendBtn   = document.getElementById('send-comment-btn');
    const commentIn = document.getElementById('comment-input');

    sendBtn.onclick = submitComment;
    commentIn.onkeydown = e => {
      if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); submitComment(); }
      else WS.sendTyping(taskId, DB.currentUser()?.id);
    };

    // Scroll to bottom
    list.scrollTop = list.scrollHeight;
  }

  function buildCommentHTML(comment) {
    const author = DB.userById(comment.authorId);
    if (!author) return '';
    const s = DB.avatarStyle(`${author.firstName}${author.lastName}`);
    const time = timeAgo(comment.createdAt);
    return `
      <div class="comment-item" data-comment="${comment.id}">
        <div class="comment-avatar-sm" style="background:${s.bg};color:${s.text}">${author.firstName[0]}${author.lastName[0]||''}</div>
        <div class="comment-bubble">
          <div class="comment-meta">
            <span class="comment-author">${author.firstName} ${author.lastName}</span>
            <span class="comment-time">${time}</span>
          </div>
          <div class="comment-text">${escHtml(comment.text)}</div>
        </div>
      </div>`;
  }

  function submitComment() {
    const input = document.getElementById('comment-input');
    const text = input.value.trim();
    if (!text) return;
    const user = DB.currentUser();
    const comment = DB.addComment(currentTaskId, user.id, text);
    input.value = '';

    // Append without full re-render
    const list = document.getElementById('comments-list');
    const div = document.createElement('div');
    div.innerHTML = buildCommentHTML(comment);
    list.appendChild(div.firstElementChild);
    list.scrollTop = list.scrollHeight;

    WS.emit('new_comment', { taskId: currentTaskId, comment, actorName: `${user.firstName} ${user.lastName}` });
    Board.render(); // update comment count on card
    renderTaskActivity(currentTaskId);
  }

  function refreshCommentsIfOpen(taskId, comment) {
    if (taskId !== currentTaskId) return;
    const list = document.getElementById('comments-list');
    if (!list) return;
    const div = document.createElement('div');
    div.innerHTML = buildCommentHTML(comment);
    list.appendChild(div.firstElementChild);
    list.scrollTop = list.scrollHeight;

    // Show typing stopped
    document.getElementById('typing-indicator').textContent = '';
  }

  /* ── Task Activity ───────────────────────────────────────── */
  function renderTaskActivity(taskId) {
    const feed = DB.getActivity().filter(a => a.taskId === taskId).slice(0, 8);
    const container = document.getElementById('task-activity');
    container.innerHTML = feed.map(a => {
      const u = DB.userById(a.userId);
      const name = u ? `${u.firstName}` : 'Someone';
      return `<div class="task-activity-item"><strong>${name}</strong> ${a.action} ${a.detail || ''} · ${timeAgo(a.createdAt)}</div>`;
    }).join('') || '<div class="task-activity-item">No activity yet</div>';
  }

  /* ── My Tasks View ───────────────────────────────────────── */
  function renderMyTasks(filter = 'all') {
    const user = DB.currentUser();
    const tasks = DB.getTasksByUser(user.id);
    const projects = DB.getProjects(user.id);
    const projectMap = Object.fromEntries(projects.map(p => [p.id, p]));

    const filtered = tasks.filter(t => {
      if (filter === 'all') return true;
      const project = projectMap[t.projectId];
      const cols = project?.columns || [];
      const doneColId = cols[cols.length - 1]?.id;
      const todoColId = cols[1]?.id;
      if (filter === 'done')        return t.columnId === doneColId;
      if (filter === 'todo')        return t.columnId === todoColId;
      if (filter === 'in-progress') return t.columnId !== doneColId && t.columnId !== todoColId && t.columnId !== cols[0]?.id;
      return true;
    });

    // Update badge
    document.getElementById('my-tasks-badge').textContent = tasks.length;

    const container = document.getElementById('my-tasks-list');
    if (!filtered.length) {
      container.innerHTML = `<div style="text-align:center;padding:60px;color:var(--text-muted)">
        <div style="font-size:28px;margin-bottom:8px">✓</div>
        <div>No tasks in this category</div>
      </div>`;
      return;
    }

    container.innerHTML = filtered.map(t => {
      const project = projectMap[t.projectId];
      const cols = project?.columns || [];
      const doneColId = cols[cols.length - 1]?.id;
      const isDone = t.columnId === doneColId;
      const dueClass = t.dueDate && new Date(t.dueDate) < new Date() && !isDone ? 'overdue' : '';

      return `
        <div class="task-row" data-task="${t.id}">
          <div class="task-row-check ${isDone ? 'checked' : ''}">
            ${isDone ? '<svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><path d="M20 6L9 17l-5-5"/></svg>' : ''}
          </div>
          <div class="task-row-title ${isDone ? 'done' : ''}">${escHtml(t.title)}</div>
          <span class="task-row-project">${project?.name || ''}</span>
          ${t.dueDate ? `<span class="task-row-due ${dueClass}">${formatDate(t.dueDate)}</span>` : ''}
          <span class="chip priority-${t.priority}">${t.priority}</span>
        </div>`;
    }).join('');

    container.querySelectorAll('.task-row').forEach(row => {
      row.addEventListener('click', () => openDetail(row.dataset.task));
    });
  }

  /* ── WS Typing Indicator ─────────────────────────────────── */
  WS.on('typing', ({ taskId, userId }) => {
    if (taskId !== currentTaskId) return;
    const u = DB.userById(userId);
    if (u && userId !== DB.currentUser()?.id) {
      const indicator = document.getElementById('typing-indicator');
      if (indicator) indicator.textContent = `${u.firstName} is typing…`;
    }
  });
  WS.on('typing_stop', ({ taskId }) => {
    if (taskId !== currentTaskId) return;
    const indicator = document.getElementById('typing-indicator');
    if (indicator) indicator.textContent = '';
  });

  /* ── Helpers ─────────────────────────────────────────────── */
  function escHtml(s) {
    return (s || '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
  }

  function formatDate(dateStr) {
    if (!dateStr) return '';
    return new Date(dateStr + 'T00:00:00').toLocaleDateString('en', { month: 'short', day: 'numeric' });
  }

  function timeAgo(iso) {
    const diff = Date.now() - new Date(iso).getTime();
    const m = Math.floor(diff / 60000);
    if (m < 1)  return 'just now';
    if (m < 60) return `${m}m ago`;
    const h = Math.floor(m / 60);
    if (h < 24) return `${h}h ago`;
    return `${Math.floor(h / 24)}d ago`;
  }

  return { openDetail, renderMyTasks, refreshCommentsIfOpen };
})();
