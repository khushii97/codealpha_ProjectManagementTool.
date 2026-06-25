/* ═══════════════════════════════════════════════════════════════
   auth.js — Authentication module
   ═══════════════════════════════════════════════════════════════ */

const Auth = (() => {
  /* ── DOM refs ────────────────────────────────────────────── */
  const tabs        = document.querySelectorAll('.auth-tab');
  const loginForm   = document.getElementById('login-form');
  const regForm     = document.getElementById('register-form');
  const loginErr    = document.getElementById('login-error');
  const regErr      = document.getElementById('reg-error');

  /* ── Tab switching ───────────────────────────────────────── */
  tabs.forEach(tab => {
    tab.addEventListener('click', () => {
      tabs.forEach(t => t.classList.remove('active'));
      tab.classList.add('active');
      const which = tab.dataset.tab;
      loginForm.classList.toggle('active', which === 'login');
      regForm.classList.toggle('active',   which === 'register');
      loginErr.classList.add('hidden');
      regErr.classList.add('hidden');
    });
  });

  /* ── Login ───────────────────────────────────────────────── */
  loginForm.addEventListener('submit', e => {
    e.preventDefault();
    const email    = document.getElementById('login-email').value.trim();
    const password = document.getElementById('login-password').value;

    if (!email) { showError(loginErr, 'Please enter your email.'); return; }
    if (!password) { showError(loginErr, 'Please enter your password.'); return; }

    const result = DB.loginUser(email, password);
    if (result.error) { showError(loginErr, result.error); return; }

    onLoggedIn(result.user);
  });

  /* ── Register ────────────────────────────────────────────── */
  regForm.addEventListener('submit', e => {
    e.preventDefault();
    const firstName = document.getElementById('reg-firstname').value.trim();
    const lastName  = document.getElementById('reg-lastname').value.trim();
    const email     = document.getElementById('reg-email').value.trim();
    const password  = document.getElementById('reg-password').value;

    if (!firstName) { showError(regErr, 'First name is required.'); return; }
    if (!email)     { showError(regErr, 'Email is required.'); return; }
    if (password.length < 6) { showError(regErr, 'Password must be at least 6 characters.'); return; }

    const result = DB.createUser(firstName, lastName, email, password);
    if (result.error) { showError(regErr, result.error); return; }

    DB.loginUser(email, password);
    onLoggedIn(result.user);
  });

  /* ── Logout ──────────────────────────────────────────────── */
  document.getElementById('logout-btn').addEventListener('click', e => {
    e.stopPropagation();
    DB.logout();
    WS.disconnect();
    UI.switchScreen('auth');
    UI.showToast('Signed out', 'info');
  });

  /* ── Helpers ─────────────────────────────────────────────── */
  function showError(el, msg) {
    el.textContent = msg;
    el.classList.remove('hidden');
    el.style.animation = 'none';
    requestAnimationFrame(() => { el.style.animation = ''; });
  }

  function onLoggedIn(user) {
    loginErr.classList.add('hidden');
    DB.seedDemo(user.id);
    App.init(user);
  }

  function checkSession() {
    const user = DB.currentUser();
    if (user) { onLoggedIn(user); return true; }
    return false;
  }

  return { checkSession };
})();
