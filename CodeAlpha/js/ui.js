/* ═══════════════════════════════════════════════════════════════
   ui.js — UI utilities: modals, toasts, views, screen switching
   ═══════════════════════════════════════════════════════════════ */

const UI = (() => {
  /* ── Screen switching ────────────────────────────────────── */
  function switchScreen(name) {
    document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
    const target = document.getElementById(`${name}-screen`);
    if (target) target.classList.add('active');
  }

  /* ── View switching (within dashboard) ──────────────────── */
  function setView(name) {
    document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
    const target = document.getElementById(`view-${name}`);
    if (target) target.classList.add('active');

    // Update nav items
    document.querySelectorAll('.nav-item').forEach(n => {
      n.classList.toggle('active', n.dataset.view === name);
    });

    // Update page title
    const titles = { overview: 'Overview', 'my-tasks': 'My Tasks', activity: 'Activity', board: '' };
    const title = document.getElementById('page-title');
    if (name !== 'board' && title) title.textContent = titles[name] || '';

    // Trigger render for specific views
    if (name === 'overview')  renderOverview();
    if (name === 'my-tasks')  Tasks.renderMyTasks('all');
    if (name === 'activity')  renderActivity();
  }

  /* ── Nav items ───────────────────────────────────────────── */
  document.querySelectorAll('.nav-item[data-view]').forEach(item => {
    item.addEventListener('click', () => setView(item.dataset.view));
  });

  /* ── Sidebar toggle ──────────────────────────────────────── */
  document.getElementById('sidebar-toggle').addEventListener('click', () => {
    const sidebar = document.querySelector('.sidebar');
    const main    = document.querySelector('.main-content');
    sidebar.classList.toggle('collapsed');
    main.classList.toggle('sidebar-collapsed');
  });

  /* ── My Tasks filter ─────────────────────────────────────── */
  document.querySelectorAll('.filter-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      Tasks.renderMyTasks(btn.dataset.filter);
    });
  });

  /* ── Search ──────────────────────────────────────────────── */
  let searchDebounce = null;
  document.getElementById('search-input').addEventListener('input', e => {
    clearTimeout(searchDebounce);
    searchDebounce = setTimeout(() => {
      const q = e.target.value.trim();
      if (!q) return;
      const user = DB.currentUser();
      const results = DB.search(q, user.id);
      if (results.length) {
        Tasks.openDetail(results[0].id);
        e.target.value = '';
      } else {
        showToast('No tasks found', 'info');
      }
    }, 300);
  });

  /* ── Modals ──────────────────────────────────────────────── */
  function openModal(id) {
    const modal = document.getElementById(id);
    if (modal) modal.classList.remove('hidden');
  }

  function closeModal(id) {
    const modal = document.getElementById(id);
    if (modal) modal.classList.add('hidden');
  }

  // Close buttons
  document.querySelectorAll('.modal-close, [data-modal]').forEach(el => {
    el.addEventListener('click', () => {
      const modalId = el.dataset.modal || el.closest('.modal-overlay')?.id;
      if (modalId) closeModal(modalId);
    });
  });

  // Click outside to close
  document.querySelectorAll('.modal-overlay').forEach(overlay => {
    overlay.addEventListener('click', e => {
      if (e.target === overlay) closeModal(overlay.id);
    });
  });

  // Escape key
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      document.querySelectorAll('.modal-overlay:not(.hidden)').forEach(m => closeModal(m.id));
    }
  });

  /* ── Toasts ──────────────────────────────────────────────── */
  const icons = {
    success: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M20 6L9 17l-5-5"/></svg>',
    error:   '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M18 6L6 18M6 6l12 12"/></svg>',
    info:    '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>',
  };

  function showToast(message, type = 'info', duration = 3000) {
    const container = document.getElementById('toast-container');
    const toast = document.createElement('div');
    toast.className = `toast toast--${type}`;
    toast.innerHTML = `<span class="toast-icon">${icons[type] || icons.info}</span><span>${message}</span>`;
    container.appendChild(toast);
    setTimeout(() => {
      toast.classList.add('toast-out');
      toast.addEventListener('animationend', () => toast.remove());
    }, duration);
  }

  /* ── Overview render ─────────────────────────────────────── */
  function renderOverview() {
    const user = DB.currentUser();
    const projects = DB.getProjects(user.id);
    const myTasks  = DB.getTasksByUser(user.id);

    // Stats
    const totalTasks  = projects.reduce((s, p) => s + DB.getTasksByProject(p.id).length, 0);
    const doneTasks   = projects.reduce((s, p) => {
      const cols = p.columns;
      const doneCol = cols[cols.length - 1];
      return s + DB.getTasksByProject(p.id).filter(t => t.columnId === doneCol?.id).length;
    }, 0);
    const overdue = myTasks.filter(t => {
      if (!t.dueDate) return false;
      const p = DB.getProject(t.projectId);
      const doneCol = p?.columns[p.columns.length - 1];
      return t.columnId !== doneCol?.id && new Date(t.dueDate) < new Date();
    }).length;

    const statsHTML = [
      { label: 'Projects',    value: projects.length, icon: '📁', color: 'var(--accent)' },
      { label: 'Total Tasks', value: totalTasks,      icon: '📋', color: 'var(--info)' },
      { label: 'Completed',   value: doneTasks,       icon: '✅', color: 'var(--success)' },
      { label: 'Overdue',     value: overdue,         icon: '⚠️', color: 'var(--warning)' },
    ].map(s => `
      <div class="stat-card">
        <div class="stat-icon" style="background:${s.color}22;font-size:18px">${s.icon}</div>
        <div class="stat-label">${s.label}</div>
        <div class="stat-value" style="color:${s.color}">${s.value}</div>
      </div>`).join('');

    document.getElementById('overview-stats').innerHTML = statsHTML;

    // Projects
    Projects.renderOverviewProjects();

    // Recent activity
    renderRecentActivity();
  }

  function renderRecentActivity() {
    const feed = DB.getActivity().slice(0, 8);
    const container = document.getElementById('overview-recent');

    const actionIcons = {
      'created project': { bg: 'var(--accent-soft)', color: 'var(--accent)', icon: '📁' },
      'created task':    { bg: 'var(--success-soft)', color: 'var(--success)', icon: '✨' },
      'commented on':    { bg: 'var(--info-soft)', color: 'var(--info)', icon: '💬' },
      'moved':           { bg: 'var(--warning-soft)', color: 'var(--warning)', icon: '↗️' },
      'assigned':        { bg: 'rgba(168,85,247,0.1)', color: '#A855F7', icon: '👤' },
    };

    const getIcon = (action) => {
      const key = Object.keys(actionIcons).find(k => action.startsWith(k));
      return key ? actionIcons[key] : { bg: 'var(--bg-elevated)', color: 'var(--text-muted)', icon: '•' };
    };

    container.innerHTML = `
      <div class="overview-recent-header">Recent Activity</div>
      ${feed.map(a => {
        const u = DB.userById(a.userId);
        const name = u ? `${u.firstName} ${u.lastName}` : 'Someone';
        const { bg, color, icon } = getIcon(a.action);
        const time = timeAgo(a.createdAt);
        return `
          <div class="recent-item">
            <div class="recent-icon" style="background:${bg};color:${color}">${icon}</div>
            <div class="recent-text"><strong>${name}</strong> ${a.action}${a.detail ? ' — ' + a.detail : ''}</div>
            <div class="recent-time">${time}</div>
          </div>`;
      }).join('') || '<div class="recent-item"><div class="recent-text" style="color:var(--text-muted)">No activity yet</div></div>'}`;
  }

  /* ── Full Activity View ──────────────────────────────────── */
  function renderActivity() {
    const user = DB.currentUser();
    const projects = DB.getProjects(user.id);
    const pIds = new Set(projects.map(p => p.id));
    const feed = DB.getActivity().filter(a => pIds.has(a.projectId));
    const container = document.getElementById('activity-feed');

    container.innerHTML = feed.map(a => {
      const u = DB.userById(a.userId);
      if (!u) return '';
      const s = DB.avatarStyle(`${u.firstName}${u.lastName}`);
      const project = DB.getProject(a.projectId);
      return `
        <div class="activity-item">
          <div class="activity-avatar" style="background:${s.bg};color:${s.text}">${u.firstName[0]}${u.lastName[0]||''}</div>
          <div class="activity-content">
            <div class="activity-text"><strong>${u.firstName} ${u.lastName}</strong> ${a.action}${a.detail ? ' — <em>' + a.detail + '</em>' : ''}</div>
            <div class="activity-meta">${project?.name || ''} · ${timeAgo(a.createdAt)}</div>
          </div>
        </div>`;
    }).join('') || '<div style="color:var(--text-muted);padding:40px;text-align:center">No activity yet</div>';
  }

  /* ── User Profile ────────────────────────────────────────── */
  function initUserProfile(user) {
    const s = DB.avatarStyle(`${user.firstName}${user.lastName}`);
    const initials = `${user.firstName[0]}${user.lastName[0]||''}`;

    const sideAvatar = document.getElementById('sidebar-avatar');
    sideAvatar.style.background = s.bg;
    sideAvatar.style.color = s.text;
    sideAvatar.textContent = initials;

    document.getElementById('sidebar-username').textContent = `${user.firstName} ${user.lastName}`;

    const topAvatar = document.getElementById('topbar-avatar');
    topAvatar.style.background = s.bg;
    topAvatar.style.color = s.text;
    topAvatar.textContent = initials;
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

  return { switchScreen, setView, openModal, closeModal, showToast, initUserProfile, renderOverview };
})();
