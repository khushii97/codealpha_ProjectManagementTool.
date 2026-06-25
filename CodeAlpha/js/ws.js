/* ═══════════════════════════════════════════════════════════════
   ws.js — WebSocket simulation using BroadcastChannel + intervals
   Simulates real-time: other users' actions appear live
   ═══════════════════════════════════════════════════════════════ */

const WS = (() => {
  let channel      = null;
  let connected    = false;
  let typingTimer  = null;
  let activeTaskId = null;
  let simTimer     = null;
  const listeners  = {};

  const indicator  = document.getElementById('ws-indicator');

  /* ── Connect ─────────────────────────────────────────────── */
  function connect(userId) {
    if (connected) return;

    try {
      channel = new BroadcastChannel('flowboard_ws');
      channel.onmessage = ({ data }) => handleMessage(data);
      setStatus(true);
    } catch(e) {
      // BroadcastChannel not available (file:// etc.)
      setStatus(true); // still show as "connected" for demo
    }

    // Start activity simulator
    startSimulator(userId);
  }

  function disconnect() {
    stopSimulator();
    if (channel) { channel.close(); channel = null; }
    connected = false;
    setStatus(false);
  }

  /* ── Publish ─────────────────────────────────────────────── */
  function emit(type, payload) {
    if (!channel) return;
    try { channel.postMessage({ type, payload, ts: Date.now() }); } catch(e) {}
  }

  /* ── Subscribe ───────────────────────────────────────────── */
  function on(type, cb) {
    if (!listeners[type]) listeners[type] = [];
    listeners[type].push(cb);
  }

  function off(type, cb) {
    if (!listeners[type]) return;
    listeners[type] = listeners[type].filter(fn => fn !== cb);
  }

  function handleMessage({ type, payload }) {
    (listeners[type] || []).forEach(cb => cb(payload));
    (listeners['*'] || []).forEach(cb => cb({ type, payload }));
  }

  /* ── Typing indicators ───────────────────────────────────── */
  function sendTyping(taskId, userId) {
    emit('typing', { taskId, userId });
    clearTimeout(typingTimer);
    typingTimer = setTimeout(() => emit('typing_stop', { taskId, userId }), 2500);
  }

  function setActiveTask(taskId) { activeTaskId = taskId; }

  /* ── Status UI ───────────────────────────────────────────── */
  function setStatus(isConnected) {
    connected = isConnected;
    indicator.classList.toggle('disconnected', !isConnected);
    indicator.querySelector('span').textContent = isConnected ? 'Live' : 'Offline';
  }

  /* ── Activity Simulator ──────────────────────────────────── */
  // Simulates other users doing things — makes the app feel alive
  const simMessages = [
    (ctx) => {
      const projects = DB.getProjects(ctx.userId);
      if (!projects.length) return;
      const p = projects[Math.floor(Math.random() * projects.length)];
      const tasks = DB.getTasksByProject(p.id);
      if (!tasks.length) return;
      const task = tasks[Math.floor(Math.random() * tasks.length)];
      const members = p.members.filter(id => id !== ctx.userId);
      if (!members.length) return;
      const actorId = members[Math.floor(Math.random() * members.length)];
      const actor = DB.userById(actorId);
      if (!actor) return;

      // Simulate: other user moves a task
      const newCol = p.columns[Math.floor(Math.random() * p.columns.length)];
      DB.moveTask(task.id, newCol.id);

      const event = {
        type: 'task_moved',
        payload: { taskId: task.id, columnId: newCol.id, columnName: newCol.name, actorName: `${actor.firstName} ${actor.lastName}`, projectId: p.id }
      };
      handleMessage(event);

      Notifications.push({
        type: 'task',
        message: `<strong>${actor.firstName}</strong> moved "${task.title}" to ${newCol.name}`,
      });
    },
    (ctx) => {
      const projects = DB.getProjects(ctx.userId);
      if (!projects.length) return;
      const p = projects[Math.floor(Math.random() * projects.length)];
      const tasks = DB.getTasksByProject(p.id);
      if (!tasks.length) return;
      const task = tasks[Math.floor(Math.random() * tasks.length)];
      const members = p.members.filter(id => id !== ctx.userId);
      if (!members.length) return;
      const actorId = members[Math.floor(Math.random() * members.length)];
      const actor = DB.userById(actorId);
      if (!actor) return;

      const phrases = [
        'Looks good to me! 👍',
        'Can we discuss this in the next standup?',
        'I\'ll pick this up once the design is ready.',
        'Updated the ticket with the latest requirements.',
        'Almost done with this, just need to fix one edge case.',
        'Blocked on the API — following up with the backend team.',
        'Ready for review!',
      ];
      const text = phrases[Math.floor(Math.random() * phrases.length)];
      const comment = DB.addComment(task.id, actorId, text);

      const event = {
        type: 'new_comment',
        payload: { taskId: task.id, comment, actorName: `${actor.firstName} ${actor.lastName}`, taskTitle: task.title, projectId: p.id }
      };
      handleMessage(event);

      if (task.id === activeTaskId) {
        // Will be handled by board.js to update UI live
      } else {
        Notifications.push({
          type: 'comment',
          message: `<strong>${actor.firstName}</strong> commented on "${task.title}"`,
        });
      }
    },
  ];

  function startSimulator(userId) {
    stopSimulator();
    // Fire first simulation after 8 seconds, then every 18-30 seconds
    const schedule = () => {
      const delay = 18000 + Math.random() * 12000;
      simTimer = setTimeout(() => {
        const fn = simMessages[Math.floor(Math.random() * simMessages.length)];
        try { fn({ userId }); } catch(e) {}
        schedule();
      }, delay);
    };
    simTimer = setTimeout(() => {
      const fn = simMessages[Math.floor(Math.random() * simMessages.length)];
      try { fn({ userId }); } catch(e) {}
      schedule();
    }, 8000);
  }

  function stopSimulator() {
    clearTimeout(simTimer);
    simTimer = null;
  }

  return { connect, disconnect, emit, on, off, sendTyping, setActiveTask };
})();
