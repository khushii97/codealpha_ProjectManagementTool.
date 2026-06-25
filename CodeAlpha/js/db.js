/* ═══════════════════════════════════════════════════════════════
   db.js — In-memory store with localStorage persistence
   Acts as the "backend" for this self-contained demo
   ═══════════════════════════════════════════════════════════════ */

const DB = (() => {
  const STORAGE_KEY = 'flowboard_data';

  const defaults = {
    users: [],
    projects: [],
    tasks: [],
    comments: [],
    notifications: [],
    activity: [],
    currentUser: null,
  };

  let state = JSON.parse(JSON.stringify(defaults));

  /* ── Persist / Load ──────────────────────────────────────── */
  function save() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch(e) {}
  }

  function load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) state = { ...defaults, ...JSON.parse(raw) };
    } catch(e) { state = JSON.parse(JSON.stringify(defaults)); }
  }

  /* ── ID generation ───────────────────────────────────────── */
  function uid(prefix = '') {
    return prefix + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  }

  /* ── Users ───────────────────────────────────────────────── */
  const AVATAR_COLORS = [
    ['#6C63FF','#E8E6FF'],['#EC4899','#FCE7F3'],['#F97316','#FEF3E2'],
    ['#10B981','#D1FAE5'],['#3B82F6','#DBEAFE'],['#A855F7','#F3E8FF'],
    ['#F59E0B','#FEF9C3'],['#14B8A6','#CCFBF1'],
  ];

  function avatarStyle(name) {
    const i = (name.charCodeAt(0) + (name.charCodeAt(1) || 0)) % AVATAR_COLORS.length;
    return { bg: AVATAR_COLORS[i][0], text: AVATAR_COLORS[i][1] };
  }

  function createUser(firstName, lastName, email, password) {
    const existing = state.users.find(u => u.email === email);
    if (existing) return { error: 'Email already registered' };
    const user = {
      id: uid('u_'),
      firstName, lastName, email, password,
      createdAt: new Date().toISOString(),
      avatar: avatarStyle(`${firstName}${lastName}`),
    };
    state.users.push(user);
    save();
    return { user };
  }

  function loginUser(email, password) {
    // Demo: allow any email/password, create user if not exist
    let user = state.users.find(u => u.email === email);
    if (!user) {
      const parts = email.split('@')[0].split('.');
      const firstName = parts[0] ? (parts[0].charAt(0).toUpperCase() + parts[0].slice(1)) : 'User';
      const lastName  = parts[1] ? (parts[1].charAt(0).toUpperCase() + parts[1].slice(1)) : '';
      const res = createUser(firstName, lastName, email, password);
      if (res.error) return res;
      user = res.user;
    }
    state.currentUser = user;
    save();
    return { user };
  }

  function logout() {
    state.currentUser = null;
    save();
  }

  function currentUser() { return state.currentUser; }

  function userById(id) { return state.users.find(u => u.id === id) || null; }

  /* ── Projects ────────────────────────────────────────────── */
  const DEFAULT_COLUMNS = [
    { name: 'Backlog', color: '#4A4A6A' },
    { name: 'To Do',   color: '#3B82F6' },
    { name: 'In Progress', color: '#F59E0B' },
    { name: 'In Review',   color: '#A855F7' },
    { name: 'Done',        color: '#10B981' },
  ];

  function createProject(name, description, color, ownerId) {
    const project = {
      id: uid('p_'),
      name, description, color,
      ownerId,
      members: [ownerId],
      columns: DEFAULT_COLUMNS.map((c, i) => ({
        id: uid('col_'),
        name: c.name,
        color: c.color,
        order: i,
      })),
      createdAt: new Date().toISOString(),
      tag: name.split(' ').map(w => w[0]).join('').toUpperCase().slice(0, 4),
    };
    state.projects.push(project);
    logActivity(ownerId, 'created project', project.id, null);
    save();
    return project;
  }

  function getProjects(userId) {
    return state.projects.filter(p => p.members.includes(userId));
  }

  function getProject(id) { return state.projects.find(p => p.id === id) || null; }

  function addProjectMember(projectId, memberName, memberEmail) {
    const project = getProject(projectId);
    if (!project) return null;
    // Create or find user
    let user = state.users.find(u => u.email === memberEmail);
    if (!user) {
      const parts = memberName.split(' ');
      const res = createUser(parts[0] || memberName, parts[1] || '', memberEmail, 'member');
      user = res.user;
    }
    if (!project.members.includes(user.id)) {
      project.members.push(user.id);
      logActivity(state.currentUser?.id, 'invited', project.id, null, `${memberName} to the project`);
      save();
    }
    return user;
  }

  function addColumn(projectId, name) {
    const project = getProject(projectId);
    if (!project) return null;
    const col = {
      id: uid('col_'),
      name,
      color: '#6C63FF',
      order: project.columns.length,
    };
    project.columns.push(col);
    save();
    return col;
  }

  function deleteColumn(projectId, columnId) {
    const project = getProject(projectId);
    if (!project) return;
    project.columns = project.columns.filter(c => c.id !== columnId);
    // Move tasks to first column or delete
    const tasks = getTasksByProject(projectId).filter(t => t.columnId === columnId);
    tasks.forEach(t => { t.columnId = project.columns[0]?.id || null; });
    save();
  }

  /* ── Tasks ───────────────────────────────────────────────── */
  function createTask(projectId, columnId, title, description, priority, assigneeId, dueDate, creatorId) {
    const project = getProject(projectId);
    if (!project) return null;
    const taskCount = state.tasks.filter(t => t.projectId === projectId).length + 1;
    const task = {
      id: uid('t_'),
      projectId, columnId, title, description,
      priority: priority || 'medium',
      assigneeId: assigneeId || null,
      dueDate: dueDate || null,
      creatorId,
      labels: [],
      checklist: [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      tag: `${project.tag}-${taskCount}`,
    };
    state.tasks.push(task);
    logActivity(creatorId, 'created task', projectId, task.id, title);
    if (assigneeId && assigneeId !== creatorId) {
      addNotification(assigneeId, 'assign', `You were assigned to "${title}"`, projectId, task.id);
    }
    save();
    return task;
  }

  function updateTask(taskId, updates) {
    const task = state.tasks.find(t => t.id === taskId);
    if (!task) return null;
    const prev = { ...task };
    Object.assign(task, updates, { updatedAt: new Date().toISOString() });

    // Log meaningful changes
    const userId = state.currentUser?.id;
    if (updates.assigneeId && updates.assigneeId !== prev.assigneeId) {
      if (updates.assigneeId !== userId) {
        addNotification(updates.assigneeId, 'assign', `You were assigned to "${task.title}"`, task.projectId, taskId);
      }
      logActivity(userId, 'assigned task', task.projectId, taskId, task.title);
    }
    if (updates.columnId && updates.columnId !== prev.columnId) {
      const project = getProject(task.projectId);
      const col = project?.columns.find(c => c.id === updates.columnId);
      logActivity(userId, `moved task to ${col?.name || 'column'}`, task.projectId, taskId, task.title);
    }
    save();
    return task;
  }

  function deleteTask(taskId) {
    const task = state.tasks.find(t => t.id === taskId);
    if (!task) return;
    logActivity(state.currentUser?.id, 'deleted task', task.projectId, null, task.title);
    state.tasks = state.tasks.filter(t => t.id !== taskId);
    state.comments = state.comments.filter(c => c.taskId !== taskId);
    save();
  }

  function getTask(id) { return state.tasks.find(t => t.id === id) || null; }
  function getTasksByProject(projectId) { return state.tasks.filter(t => t.projectId === projectId); }
  function getTasksByColumn(columnId) { return state.tasks.filter(t => t.columnId === columnId); }
  function getTasksByUser(userId) { return state.tasks.filter(t => t.assigneeId === userId); }

  function moveTask(taskId, newColumnId, newIndex) {
    const task = state.tasks.find(t => t.id === taskId);
    if (!task) return;
    const oldColumnId = task.columnId;
    task.columnId = newColumnId;
    task.updatedAt = new Date().toISOString();
    if (oldColumnId !== newColumnId) {
      const project = getProject(task.projectId);
      const col = project?.columns.find(c => c.id === newColumnId);
      logActivity(state.currentUser?.id, `moved "${task.title}" to ${col?.name}`, task.projectId, taskId);
    }
    save();
  }

  /* ── Checklist ───────────────────────────────────────────── */
  function addChecklistItem(taskId, text) {
    const task = state.tasks.find(t => t.id === taskId);
    if (!task) return null;
    const item = { id: uid('ci_'), text, checked: false };
    task.checklist.push(item);
    task.updatedAt = new Date().toISOString();
    save();
    return item;
  }

  function toggleChecklistItem(taskId, itemId) {
    const task = state.tasks.find(t => t.id === taskId);
    if (!task) return;
    const item = task.checklist.find(i => i.id === itemId);
    if (item) { item.checked = !item.checked; task.updatedAt = new Date().toISOString(); }
    save();
    return item;
  }

  function deleteChecklistItem(taskId, itemId) {
    const task = state.tasks.find(t => t.id === taskId);
    if (!task) return;
    task.checklist = task.checklist.filter(i => i.id !== itemId);
    save();
  }

  /* ── Comments ────────────────────────────────────────────── */
  function addComment(taskId, authorId, text) {
    const task = getTask(taskId);
    if (!task) return null;
    const comment = {
      id: uid('c_'),
      taskId, authorId, text,
      createdAt: new Date().toISOString(),
    };
    state.comments.push(comment);
    logActivity(authorId, 'commented on', task.projectId, taskId, task.title);
    // Notify task creator & assignee (not the commenter)
    const notify = new Set([task.creatorId, task.assigneeId].filter(id => id && id !== authorId));
    const author = userById(authorId);
    notify.forEach(uid => {
      addNotification(uid, 'comment', `${author?.firstName} commented on "${task.title}"`, task.projectId, taskId);
    });
    save();
    return comment;
  }

  function getComments(taskId) {
    return state.comments.filter(c => c.taskId === taskId).sort((a,b) => a.createdAt.localeCompare(b.createdAt));
  }

  /* ── Notifications ───────────────────────────────────────── */
  function addNotification(userId, type, message, projectId, taskId) {
    const notif = {
      id: uid('n_'),
      userId, type, message, projectId, taskId,
      read: false,
      createdAt: new Date().toISOString(),
    };
    state.notifications.unshift(notif);
    if (state.notifications.length > 100) state.notifications = state.notifications.slice(0, 100);
    save();
    return notif;
  }

  function getNotifications(userId) {
    return state.notifications.filter(n => n.userId === userId);
  }

  function markNotifRead(notifId) {
    const n = state.notifications.find(n => n.id === notifId);
    if (n) { n.read = true; save(); }
  }

  function markAllNotifsRead(userId) {
    state.notifications.filter(n => n.userId === userId).forEach(n => n.read = true);
    save();
  }

  /* ── Activity ────────────────────────────────────────────── */
  function logActivity(userId, action, projectId, taskId, detail = '') {
    state.activity.unshift({
      id: uid('a_'),
      userId, action, projectId, taskId, detail,
      createdAt: new Date().toISOString(),
    });
    if (state.activity.length > 200) state.activity = state.activity.slice(0, 200);
    save();
  }

  function getActivity(projectId = null) {
    let feed = state.activity;
    if (projectId) feed = feed.filter(a => a.projectId === projectId);
    return feed.slice(0, 50);
  }

  /* ── Search ──────────────────────────────────────────────── */
  function search(query, userId) {
    const q = query.toLowerCase().trim();
    if (!q) return [];
    const projects = getProjects(userId);
    const pIds = new Set(projects.map(p => p.id));
    const tasks = state.tasks.filter(t => pIds.has(t.projectId) && (
      t.title.toLowerCase().includes(q) || (t.description || '').toLowerCase().includes(q)
    ));
    return tasks.slice(0, 10);
  }

  /* ── Seed demo data ──────────────────────────────────────── */
  function seedDemo(userId) {
    if (getProjects(userId).length > 0) return; // already seeded

    const members = [
      { first: 'Jordan', last: 'Lee', email: 'jordan@demo.com' },
      { first: 'Sam', last: 'Park', email: 'sam@demo.com' },
      { first: 'Riley', last: 'Kim', email: 'riley@demo.com' },
    ];
    members.forEach(m => {
      if (!state.users.find(u => u.email === m.email)) {
        createUser(m.first, m.last, m.email, 'demo');
      }
    });

    const jordan = state.users.find(u => u.email === 'jordan@demo.com');
    const sam    = state.users.find(u => u.email === 'sam@demo.com');

    // Project 1
    const p1 = createProject('Website Redesign', 'Overhaul the marketing site with new brand guidelines', '#6C63FF', userId);
    p1.members = [userId, jordan?.id, sam?.id].filter(Boolean);

    const cols1 = p1.columns;
    createTask(p1.id, cols1[1].id, 'Audit current site pages', 'Document all existing pages and identify content gaps', 'high', jordan?.id, datePlus(-2), userId);
    createTask(p1.id, cols1[2].id, 'Design new hero section', 'Create multiple variants for A/B testing', 'urgent', userId, datePlus(3), userId);
    createTask(p1.id, cols1[2].id, 'Update color palette', 'Implement new brand colors across all components', 'medium', sam?.id, datePlus(5), userId);
    createTask(p1.id, cols1[3].id, 'Copywriting for About page', 'Refresh the team bios and company story', 'low', jordan?.id, datePlus(7), userId);
    createTask(p1.id, cols1[4].id, 'Set up CI/CD pipeline', 'Configure GitHub Actions for auto-deploy', 'medium', userId, datePlus(-5), userId);
    const t1 = createTask(p1.id, cols1[1].id, 'SEO metadata audit', 'Check all meta tags, OG images, and schema markup', 'medium', sam?.id, datePlus(10), userId);

    // Add checklist to one task
    if (t1) {
      addChecklistItem(t1.id, 'Review meta titles');
      addChecklistItem(t1.id, 'Update OG images');
      addChecklistItem(t1.id, 'Add schema markup');
      toggleChecklistItem(t1.id, t1.checklist[0].id);
    }

    // Project 2
    const p2 = createProject('Mobile App v2', 'Launch new features for the iOS and Android apps', '#10B981', userId);
    p2.members = [userId, jordan?.id].filter(Boolean);

    const cols2 = p2.columns;
    createTask(p2.id, cols2[0].id, 'Push notification system', 'Implement FCM for Android, APNs for iOS', 'high', userId, datePlus(14), userId);
    createTask(p2.id, cols2[1].id, 'Dark mode support', 'Add system theme detection and manual toggle', 'medium', jordan?.id, datePlus(8), userId);
    createTask(p2.id, cols2[2].id, 'Biometric authentication', 'Face ID and fingerprint login flow', 'urgent', userId, datePlus(2), userId);
    createTask(p2.id, cols2[4].id, 'App store screenshots', 'Create new screenshots for both stores', 'low', jordan?.id, datePlus(-10), userId);

    // Project 3
    const p3 = createProject('Q3 Marketing', 'Campaign planning and execution for Q3', '#F97316', userId);
    const cols3 = p3.columns;
    createTask(p3.id, cols3[1].id, 'Email newsletter template', 'Design monthly newsletter with new branding', 'medium', userId, datePlus(6), userId);
    createTask(p3.id, cols3[2].id, 'Social media calendar', 'Plan 30 days of content across all platforms', 'high', userId, datePlus(1), userId);

    // Add some comments
    const allTasks = state.tasks;
    if (allTasks[1]) {
      addComment(allTasks[1].id, jordan?.id || userId, 'I\'ve started the wireframes. Should have something to share by EOD.');
      addComment(allTasks[1].id, userId, 'Great! Let\'s sync tomorrow morning to review before we hand off to dev.');
    }

    save();
  }

  function datePlus(days) {
    const d = new Date();
    d.setDate(d.getDate() + days);
    return d.toISOString().split('T')[0];
  }

  load();

  return {
    save, load, uid,
    avatarStyle,
    // Users
    createUser, loginUser, logout, currentUser, userById,
    // Projects
    createProject, getProjects, getProject, addProjectMember, addColumn, deleteColumn,
    // Tasks
    createTask, updateTask, deleteTask, getTask, getTasksByProject, getTasksByColumn, getTasksByUser, moveTask,
    // Checklist
    addChecklistItem, toggleChecklistItem, deleteChecklistItem,
    // Comments
    addComment, getComments,
    // Notifications
    addNotification, getNotifications, markNotifRead, markAllNotifsRead,
    // Activity
    logActivity, getActivity,
    // Search
    search,
    // Demo
    seedDemo,
    // Raw access for WS simulation
    get state() { return state; },
  };
})();
