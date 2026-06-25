/* ═══════════════════════════════════════════════════════════════
   projects.js — Project management module
   ═══════════════════════════════════════════════════════════════ */

const Projects = (() => {
  let selectedColor = '#6C63FF';
  let currentProjectId = null;

  /* ── New Project Modal ───────────────────────────────────── */
  document.getElementById('new-project-btn').addEventListener('click', () => {
    UI.openModal('new-project-modal');
    document.getElementById('proj-name').focus();
  });

  // Color picker
  document.getElementById('proj-color-picker').addEventListener('click', e => {
    const swatch = e.target.closest('.color-swatch');
    if (!swatch) return;
    document.querySelectorAll('.color-swatch').forEach(s => s.classList.remove('active'));
    swatch.classList.add('active');
    selectedColor = swatch.dataset.color;
  });

  // Create project
  document.getElementById('create-project-btn').addEventListener('click', () => {
    const name = document.getElementById('proj-name').value.trim();
    const desc = document.getElementById('proj-desc').value.trim();
    if (!name) { UI.showToast('Project name is required', 'error'); return; }

    const user = DB.currentUser();
    const project = DB.createProject(name, desc, selectedColor, user.id);
    UI.closeModal('new-project-modal');
    document.getElementById('proj-name').value = '';
    document.getElementById('proj-desc').value = '';
    renderSidebar();
    UI.showToast(`Project "${name}" created!`, 'success');
    WS.emit('project_created', { projectId: project.id, name });
    openProject(project.id);
  });

  /* ── Invite Modal ────────────────────────────────────────── */
  document.getElementById('invite-member-btn').addEventListener('click', () => {
    renderInviteList();
    UI.openModal('invite-modal');
    document.getElementById('invite-name').focus();
  });

  document.getElementById('confirm-invite-btn').addEventListener('click', () => {
    const name  = document.getElementById('invite-name').value.trim();
    const email = document.getElementById('invite-email').value.trim();
    if (!name || !email) { UI.showToast('Name and email are required', 'error'); return; }

    const user = DB.addProjectMember(currentProjectId, name, email);
    document.getElementById('invite-name').value = '';
    document.getElementById('invite-email').value = '';
    renderInviteList();
    Board.renderBoardMembers(currentProjectId);
    UI.showToast(`${name} added to project!`, 'success');
  });

  function renderInviteList() {
    const project = DB.getProject(currentProjectId);
    if (!project) return;
    const container = document.getElementById('invite-members-list');
    container.innerHTML = project.members.map(memberId => {
      const u = DB.userById(memberId);
      if (!u) return '';
      const style = DB.avatarStyle(`${u.firstName}${u.lastName}`);
      return `
        <div class="invite-member-row">
          <div class="avatar" style="width:30px;height:30px;background:${style.bg};color:${style.text};font-size:11px">
            ${u.firstName[0]}${u.lastName[0] || ''}
          </div>
          <div class="invite-member-info">
            <div class="invite-member-name">${u.firstName} ${u.lastName}</div>
            <div class="invite-member-email">${u.email}</div>
          </div>
        </div>
      `;
    }).join('');
  }

  /* ── Sidebar Render ──────────────────────────────────────── */
  function renderSidebar() {
    const user = DB.currentUser();
    if (!user) return;
    const projects = DB.getProjects(user.id);
    const list = document.getElementById('project-list');

    list.innerHTML = projects.map(p => {
      const tasks = DB.getTasksByProject(p.id);
      return `
        <div class="project-list-item ${p.id === currentProjectId ? 'active' : ''}"
             data-project="${p.id}">
          <div class="project-dot" style="background:${p.color}"></div>
          <span class="project-list-name">${p.name}</span>
          <span class="project-task-count">${tasks.length}</span>
        </div>
      `;
    }).join('');

    list.querySelectorAll('.project-list-item').forEach(item => {
      item.addEventListener('click', () => openProject(item.dataset.project));
    });
  }

  /* ── Overview Projects ───────────────────────────────────── */
  function renderOverviewProjects() {
    const user = DB.currentUser();
    const projects = DB.getProjects(user.id);
    const container = document.getElementById('overview-projects');

    if (!projects.length) {
      container.innerHTML = `
        <div style="grid-column:1/-1;text-align:center;padding:60px 20px;color:var(--text-muted)">
          <div style="font-size:32px;margin-bottom:12px">🚀</div>
          <div style="font-size:15px;font-weight:600;margin-bottom:6px">No projects yet</div>
          <div style="font-size:13px">Click the + button in the sidebar to create your first project</div>
        </div>`;
      return;
    }

    container.innerHTML = projects.map(p => {
      const tasks = DB.getTasksByProject(p.id);
      const done  = tasks.filter(t => {
        const col = p.columns[p.columns.length - 1];
        return t.columnId === col?.id;
      }).length;
      const pct = tasks.length ? Math.round((done / tasks.length) * 100) : 0;
      const memberAvatars = p.members.slice(0, 4).map(mid => {
        const u = DB.userById(mid);
        if (!u) return '';
        const s = DB.avatarStyle(`${u.firstName}${u.lastName}`);
        return `<div class="member-avatar" style="background:${s.bg};color:${s.text}" title="${u.firstName} ${u.lastName}">${u.firstName[0]}${u.lastName[0]||''}</div>`;
      }).join('');

      return `
        <div class="project-card" data-project="${p.id}" style="--project-color:${p.color}">
          <div class="project-card-name">${p.name}</div>
          <div class="project-card-desc">${p.description || 'No description'}</div>
          <div class="project-card-meta">
            <div class="project-progress">
              <div class="progress-track"><div class="progress-fill" style="width:${pct}%;background:${p.color}"></div></div>
              <div class="progress-label">${done}/${tasks.length} tasks · ${pct}%</div>
            </div>
            <div class="project-members-stack">${memberAvatars}</div>
          </div>
        </div>`;
    }).join('');

    container.querySelectorAll('.project-card').forEach(card => {
      card.addEventListener('click', () => openProject(card.dataset.project));
    });
  }

  /* ── Open Project Board ──────────────────────────────────── */
  function openProject(projectId) {
    currentProjectId = projectId;
    renderSidebar();
    Board.open(projectId);
    UI.setView('board');
    document.getElementById('page-title').textContent = DB.getProject(projectId)?.name || 'Board';
  }

  function getCurrentProjectId() { return currentProjectId; }

  return { renderSidebar, renderOverviewProjects, openProject, getCurrentProjectId };
})();
