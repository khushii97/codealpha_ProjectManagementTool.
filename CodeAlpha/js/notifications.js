/* ═══════════════════════════════════════════════════════════════
   notifications.js — Notification panel & real-time push
   ═══════════════════════════════════════════════════════════════ */

const Notifications = (() => {
  const panel    = document.getElementById('notif-panel');
  const dot      = document.getElementById('notif-dot');
  const btn      = document.getElementById('notif-btn');
  const list     = document.getElementById('notif-list');
  const markAll  = document.getElementById('mark-all-read');

  // In-memory queue for real-time simulated notifications
  const queue = [];

  /* ── Toggle panel ────────────────────────────────────────── */
  btn.addEventListener('click', e => {
    e.stopPropagation();
    panel.classList.toggle('hidden');
    if (!panel.classList.contains('hidden')) {
      render();
    }
  });

  document.addEventListener('click', e => {
    if (!panel.contains(e.target) && e.target !== btn) {
      panel.classList.add('hidden');
    }
  });

  /* ── Mark all read ───────────────────────────────────────── */
  markAll.addEventListener('click', () => {
    const user = DB.currentUser();
    if (!user) return;
    DB.markAllNotifsRead(user.id);
    dot.classList.add('hidden');
    render();
  });

  /* ── Render ──────────────────────────────────────────────── */
  function render() {
    const user = DB.currentUser();
    if (!user) return;

    const notifs = DB.getNotifications(user.id);
    const unread = notifs.filter(n => !n.read).length;

    dot.classList.toggle('hidden', unread === 0);

    if (!notifs.length && !queue.length) {
      list.innerHTML = '<div class="notif-empty">No notifications yet</div>';
      return;
    }

    const iconMap = {
      task:    { cls: 'task',    icon: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 11l3 3L22 4"/><rect x="3" y="3" width="18" height="18" rx="2"/></svg>' },
      comment: { cls: 'comment', icon: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z"/></svg>' },
      assign:  { cls: 'assign',  icon: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>' },
      mention: { cls: 'mention', icon: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="4"/><path d="M16 8v5a3 3 0 006 0v-1a10 10 0 10-3.92 7.94"/></svg>' },
    };

    list.innerHTML = notifs.slice(0, 30).map(n => {
      const { cls, icon } = iconMap[n.type] || iconMap.task;
      return `
        <div class="notif-item ${n.read ? '' : 'unread'}" data-id="${n.id}">
          <div class="notif-icon notif-icon--${cls}">${icon}</div>
          <div class="notif-content">
            <div class="notif-text">${n.message}</div>
            <div class="notif-time">${timeAgo(n.createdAt)}</div>
          </div>
        </div>`;
    }).join('');

    list.querySelectorAll('.notif-item').forEach(item => {
      item.addEventListener('click', () => {
        DB.markNotifRead(item.dataset.id);
        item.classList.remove('unread');
        updateDot();
        const notif = DB.getNotifications(DB.currentUser()?.id).find(n => n.id === item.dataset.id);
        if (notif?.taskId) {
          Tasks.openDetail(notif.taskId);
          panel.classList.add('hidden');
        }
      });
    });
  }

  function updateDot() {
    const user = DB.currentUser();
    if (!user) return;
    const unread = DB.getNotifications(user.id).filter(n => !n.read).length;
    dot.classList.toggle('hidden', unread === 0);
  }

  /* ── Real-time push (from WS simulator) ─────────────────── */
  function push({ type, message }) {
    const user = DB.currentUser();
    if (!user) return;

    // Add to DB
    DB.addNotification(user.id, type, message, null, null);
    updateDot();

    // Show toast
    UI.showToast(message.replace(/<[^>]+>/g, ''), 'info');

    // Update panel if open
    if (!panel.classList.contains('hidden')) render();
  }

  function init() {
    updateDot();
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

  return { render, push, init, updateDot };
})();
