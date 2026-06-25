/* ═══════════════════════════════════════════════════════════════
   app.js — Main entry point
   ═══════════════════════════════════════════════════════════════ */

const App = (() => {
  function init(user) {
    // Switch to dashboard
    UI.switchScreen('dashboard');

    // Set up user profile display
    UI.initUserProfile(user);

    // Start WebSocket (real-time simulation)
    WS.connect(user.id);

    // Init notifications
    Notifications.init();

    // Render sidebar projects
    Projects.renderSidebar();

    // Show overview by default
    UI.setView('overview');

    // Update my-tasks badge
    const myTasks = DB.getTasksByUser(user.id);
    document.getElementById('my-tasks-badge').textContent = myTasks.length;
  }

  /* ── Boot ─────────────────────────────────────────────────── */
  document.addEventListener('DOMContentLoaded', () => {
    // Check for existing session
    if (!Auth.checkSession()) {
      UI.switchScreen('auth');
    }
  });

  return { init };
})();
