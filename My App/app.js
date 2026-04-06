// ===== Water Reminder App - Core Logic =====

const STATE_KEY = 'waterReminder_state';
const HISTORY_KEY = 'waterReminder_history';

// ===== Motivational Quotes =====
const QUOTES = [
  '"Water is the driving force of all nature." – Leonardo da Vinci',
  '"Pure water is the world\'s first and foremost medicine." – Slovakian Proverb',
  '"Thousands have lived without love, not one without water." – W.H. Auden',
  '"You\'re not sick, you\'re thirsty. Don\'t treat thirst with medication." – F. Batmanghelidj',
  '"A little water clears us of this deed." – William Shakespeare',
  '"Water is life, and clean water means health." – Audrey Hepburn',
  '"Drinking water is essential to a healthy lifestyle." – Stephen Curry',
  '"In every glass of water, there is a world." – Unknown',
  '"Stay hydrated — your body will thank you every single day." – Unknown',
];

// ===== State Management =====
function today() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
}

function loadState() {
  try {
    const raw = localStorage.getItem(STATE_KEY);
    const state = raw ? JSON.parse(raw) : {};
    const todayDate = today();

    // Daily reset
    if (state.date !== todayDate) {
      if (state.date && state.count > 0) {
        saveHistory(state.date, state.count, state.goal || 8);
      }
      return {
        date: todayDate,
        count: 0,
        goal: state.goal || 8,
        glassML: state.glassML || 250,
        reminderOn: state.reminderOn !== undefined ? state.reminderOn : false,
        reminderInterval: state.reminderInterval || 60,
        vibrationOn: state.vibrationOn !== undefined ? state.vibrationOn : true,
        dndStart: state.dndStart || '07:00',
        dndEnd: state.dndEnd || '22:00',
        theme: state.theme || 'dark',
        streak: computeStreak(state.streak || 0, state.date, state.count, state.goal || 8),
        nextReminder: null
      };
    }
    // Back-fill new fields if missing from old save
    if (!state.glassML) state.glassML = 250;
    if (state.vibrationOn === undefined) state.vibrationOn = true;
    if (!state.dndStart) state.dndStart = '07:00';
    if (!state.dndEnd) state.dndEnd = '22:00';
    if (!state.theme) state.theme = 'dark';
    return state;
  } catch (e) {
    return {
      date: today(), count: 0, goal: 8, glassML: 250,
      reminderOn: false, reminderInterval: 60,
      vibrationOn: true, dndStart: '07:00', dndEnd: '22:00',
      theme: 'dark',
      streak: 0, nextReminder: null
    };
  }
}

function saveState(s) {
  localStorage.setItem(STATE_KEY, JSON.stringify(s));
}

function loadHistory() {
  try {
    return JSON.parse(localStorage.getItem(HISTORY_KEY) || '{}');
  } catch { return {}; }
}

function saveHistory(date, count, goal) {
  const h = loadHistory();
  h[date] = { count, goal, completed: count >= goal };
  const keys = Object.keys(h).sort().slice(-90);
  const trimmed = {};
  keys.forEach(k => trimmed[k] = h[k]);
  localStorage.setItem(HISTORY_KEY, JSON.stringify(trimmed));
}

function computeStreak(prevStreak, prevDate, prevCount, goal) {
  if (!prevDate) return 0;
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  const ystr = `${yesterday.getFullYear()}-${String(yesterday.getMonth()+1).padStart(2,'0')}-${String(yesterday.getDate()).padStart(2,'0')}`;
  if (prevDate === ystr && prevCount >= goal) return prevStreak + 1;
  if (prevDate === ystr && prevCount < goal) return 0;
  return prevStreak || 0;
}

// ===== Global App State =====
let state = loadState();
let reminderTimer = null;
let swRegistration = null;
let undoTimer = null;

// ===== DOM References =====
const $ = id => document.getElementById(id);

// ===== Initialize App =====
document.addEventListener('DOMContentLoaded', () => {
  // Apply theme immediately
  document.body.classList.toggle('light-theme', state.theme === 'light');

  registerSW();
  renderAll();
  setupNav();
  setupDrinkBtn();
  setupUndoBtn();
  setupReminder();
  setupSettings();
  setupQuickSize();
  updateDateDisplay();
  renderMotivationalQuote();
  setInterval(checkDailyReset, 60000);
  setInterval(updateReminderCountdown, 1000);
  if (state.reminderOn) startReminder();
});

function registerSW() {
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').then(reg => {
      swRegistration = reg;
      // Listen for messages from SW (e.g. "I drank!" action)
      navigator.serviceWorker.addEventListener('message', e => {
        if (e.data && e.data.type === 'DRINK_ACTION') {
          drinkWater(null, null);
        }
      });
    }).catch(err => console.warn('SW registration failed:', err));
  }
}

// ===== Motivational Quote =====
function renderMotivationalQuote() {
  const el = $('motivational-quote');
  if (!el) return;
  const quote = QUOTES[Math.floor(Math.random() * QUOTES.length)];
  el.textContent = quote;
}

// ===== Date Display =====
function updateDateDisplay() {
  const el = $('header-date');
  if (!el) return;
  const d = new Date();
  const days = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
  const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  el.textContent = `${days[d.getDay()]}, ${months[d.getMonth()]} ${d.getDate()}`;
}

// ===== Daily Reset =====
function checkDailyReset() {
  const todayDate = today();
  if (state.date !== todayDate) {
    if (state.count > 0) saveHistory(state.date, state.count, state.goal);
    state = {
      date: todayDate,
      count: 0,
      goal: state.goal,
      glassML: state.glassML,
      reminderOn: state.reminderOn,
      reminderInterval: state.reminderInterval,
      vibrationOn: state.vibrationOn,
      dndStart: state.dndStart,
      dndEnd: state.dndEnd,
      theme: state.theme,
      streak: computeStreak(state.streak, state.date, state.count, state.goal),
      nextReminder: null
    };
    saveState(state);
    renderAll();
    showToast('🌅 New day! Water count reset.', 3000);
  }
}

// ===== Render All =====
function renderAll() {
  renderProgress();
  renderGlasses();
  renderStats();
  renderReminderUI();
  renderSettingsUI();
  renderStatsScreen();
  renderStreaks();
  updateAppBadge();
}

// ===== App Badge (PWA) =====
function updateAppBadge() {
  const remaining = Math.max(0, state.goal - state.count);
  if ('setAppBadge' in navigator) {
    if (remaining > 0) {
      navigator.setAppBadge(remaining).catch(() => {});
    } else {
      navigator.clearAppBadge().catch(() => {});
    }
  }
}

// ===== Progress =====
function renderProgress() {
  const pct = Math.min(100, Math.round((state.count / state.goal) * 100));
  const circumference = 565.48;
  const offset = circumference - (pct / 100) * circumference;

  // SVG progress ring
  const fill = $('progress-fill');
  if (fill) fill.style.strokeDashoffset = offset;

  // Water wave animation height
  const wave = $('wave');
  if (wave) {
    // 92% is max visual height before clipping weirdness
    const clampPct = Math.min(92, pct);
    wave.style.height = clampPct > 0 ? clampPct + '%' : '2%';
  }

  const pctEl = $('progress-percent');
  if (pctEl) pctEl.textContent = pct + '%';

  const gtEl = $('glasses-text');
  if (gtEl) gtEl.textContent = `${state.count} / ${state.goal} glasses`;

  const bar = $('progress-bar-fill');
  if (bar) bar.style.width = pct + '%';

  const barVal = $('progress-bar-value');
  if (barVal) barVal.textContent = pct + '%';

  const sb = $('streak-badge-count');
  if (sb) sb.textContent = state.streak + ' day streak';

  const btnSub = $('drink-btn-sub');
  if (btnSub) {
    const remaining = Math.max(0, state.goal - state.count);
    btnSub.textContent = remaining > 0
      ? `${remaining} more to reach your goal`
      : '🎉 Goal achieved! Keep going!';
  }

  const totalML = state.count * state.glassML;
  const mlEl = $('stat-ml');
  if (mlEl) mlEl.textContent = totalML >= 1000 ? (totalML / 1000).toFixed(1) + 'L' : totalML + 'ml';
  const pctStatEl = $('stat-pct');
  if (pctStatEl) pctStatEl.textContent = pct + '%';
  const streakStatEl = $('stat-streak');
  if (streakStatEl) streakStatEl.textContent = state.streak;
}

// ===== Glasses Grid =====
function renderGlasses() {
  const grid = $('glasses-grid');
  if (!grid) return;
  grid.innerHTML = '';
  const total = Math.max(state.goal, 8);
  for (let i = 0; i < total; i++) {
    const div = document.createElement('div');
    div.className = 'glass-icon' + (i < state.count ? ' filled' : '');
    div.textContent = i < state.count ? '💧' : '🥛';
    if (i < state.count) div.title = `Glass ${i+1} - Done!`;
    grid.appendChild(div);
  }
}

// ===== Stats Row =====
function renderStats() {
  renderProgress();
}

// ===== Quick Size Selector =====
function setupQuickSize() {
  const btns = document.querySelectorAll('.quicksize-btn');
  // Set initial active from state
  btns.forEach(btn => {
    btn.classList.toggle('active', parseInt(btn.dataset.ml) === state.glassML);
    btn.addEventListener('click', () => {
      btns.forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      state.glassML = parseInt(btn.dataset.ml);
      saveState(state);
      renderProgress();
      showToast(`🥤 Glass size set to ${state.glassML}ml`, 1800);
    });
  });
}

// ===== Drink Button =====
function setupDrinkBtn() {
  const btn = $('drink-btn');
  if (!btn) return;
  btn.addEventListener('click', e => {
    drinkWater(btn, e);
  });
}

function drinkWater(btn, e) {
  if (state.count >= state.goal * 2) {
    showToast('💡 Amazing! You\'re super hydrated today!', 2500);
    return;
  }
  state.count++;
  saveState(state);
  renderAll();

  // Vibration
  if (state.vibrationOn && navigator.vibrate) {
    navigator.vibrate([50, 30, 80]);
  }

  if (btn) {
    createRipple(btn, e || {});
    btn.classList.add('celebrating');
    setTimeout(() => btn.classList.remove('celebrating'), 700);
  }

  // Show undo button for 8 seconds
  showUndoBtn();

  // Toast messages
  const remaining = state.goal - state.count;
  if (state.count === state.goal) {
    showToast('🎉 Daily goal reached! Amazing!', 3000);
    triggerCelebration();
  } else if (remaining > 0) {
    const msgs = [
      `💧 Great! ${remaining} more to go!`,
      `✅ Drink ${state.count} logged! Keep it up!`,
      `🌊 Hydrating well! ${remaining} left!`,
      `💦 Glass ${state.count} done! ${remaining} to go!`
    ];
    showToast(msgs[Math.floor(Math.random() * msgs.length)], 2000);
  } else {
    showToast('💧 Extra hydration! You\'re doing great!', 2000);
  }
}

// ===== Undo Button =====
function setupUndoBtn() {
  const btn = $('undo-btn');
  if (!btn) return;
  btn.addEventListener('click', () => {
    if (state.count > 0) {
      state.count--;
      saveState(state);
      renderAll();
      showToast('↩ Last drink undone', 1800);
    }
    hideUndoBtn();
  });
}

function showUndoBtn() {
  const btn = $('undo-btn');
  if (!btn) return;
  btn.style.display = 'flex';
  if (undoTimer) clearTimeout(undoTimer);
  undoTimer = setTimeout(() => hideUndoBtn(), 8000);
}

function hideUndoBtn() {
  const btn = $('undo-btn');
  if (btn) btn.style.display = 'none';
  if (undoTimer) { clearTimeout(undoTimer); undoTimer = null; }
}

function createRipple(btn, e) {
  const rect = btn.getBoundingClientRect();
  const x = (e.clientX || rect.left + rect.width/2) - rect.left;
  const y = (e.clientY || rect.top + rect.height/2) - rect.top;
  const ripple = document.createElement('div');
  ripple.className = 'ripple';
  ripple.style.cssText = `left:${x}px;top:${y}px;width:20px;height:20px;margin:-10px`;
  btn.appendChild(ripple);
  setTimeout(() => ripple.remove(), 700);
}

// ===== Celebration =====
function triggerCelebration() {
  const el = $('celebration');
  if (!el) return;
  el.classList.add('active');
  launchConfetti(el);
  setTimeout(() => {
    el.classList.remove('active');
    el.innerHTML = '';
  }, 3500);
}

function launchConfetti(container) {
  const colors = ['#1e90ff', '#00d4aa', '#ffb347', '#ff6b6b', '#64b5f6', '#fff'];
  for (let i = 0; i < 60; i++) {
    setTimeout(() => {
      const dot = document.createElement('div');
      const size = Math.random() * 10 + 5;
      const x = Math.random() * window.innerWidth;
      const color = colors[Math.floor(Math.random() * colors.length)];
      dot.style.cssText = `
        position:absolute;top:-20px;left:${x}px;
        width:${size}px;height:${size}px;
        background:${color};border-radius:${Math.random() > 0.5 ? '50%' : '3px'};
        animation:confettiFall ${1.5+Math.random()*2}s ease-in forwards;
        transform:rotate(${Math.random()*360}deg);
      `;
      container.appendChild(dot);
    }, i * 30);
  }
}

// ===== Do-Not-Disturb Helpers =====
function isWithinDND() {
  if (!state.dndStart || !state.dndEnd) return false;
  const now = new Date();
  const nowMins = now.getHours() * 60 + now.getMinutes();
  const [sh, sm] = state.dndStart.split(':').map(Number);
  const [eh, em] = state.dndEnd.split(':').map(Number);
  const startMins = sh * 60 + sm;
  const endMins = eh * 60 + em;
  return nowMins >= startMins && nowMins <= endMins;
}

// ===== Reminder System =====
function setupReminder() {
  const toggle = $('reminder-toggle');
  const intervals = document.querySelectorAll('.interval-btn');

  if (toggle) {
    toggle.checked = state.reminderOn;
    toggle.addEventListener('change', () => {
      state.reminderOn = toggle.checked;
      if (state.reminderOn) {
        requestNotificationPermission().then(granted => {
          if (granted) {
            startReminder();
            showToast('🔔 Reminders enabled!', 2000);
          } else {
            toggle.checked = false;
            state.reminderOn = false;
            showToast('⚠️ Please allow notifications', 2500);
          }
          saveState(state);
          renderReminderUI();
        });
      } else {
        stopReminder();
        state.nextReminder = null;
        saveState(state);
        renderReminderUI();
        showToast('🔕 Reminders disabled', 2000);
      }
    });
  }

  intervals.forEach(btn => {
    btn.addEventListener('click', () => {
      intervals.forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      state.reminderInterval = parseInt(btn.dataset.mins);
      saveState(state);
      if (state.reminderOn) {
        stopReminder();
        startReminder();
      }
      renderReminderUI();
      showToast(`⏱ Reminder set every ${formatInterval(state.reminderInterval)}`, 2000);
    });
  });
}

async function requestNotificationPermission() {
  if (!('Notification' in window)) return false;
  if (Notification.permission === 'granted') return true;
  if (Notification.permission === 'denied') return false;
  const perm = await Notification.requestPermission();
  return perm === 'granted';
}

function startReminder() {
  stopReminder();
  const ms = state.reminderInterval * 60 * 1000;
  state.nextReminder = Date.now() + ms;
  saveState(state);
  reminderTimer = setInterval(() => {
    // Only fire if within DND window
    if (isWithinDND()) {
      sendReminderNotification();
    }
    state.nextReminder = Date.now() + ms;
    saveState(state);
    renderReminderUI();
  }, ms);
}

function stopReminder() {
  if (reminderTimer) {
    clearInterval(reminderTimer);
    reminderTimer = null;
  }
}

function sendReminderNotification() {
  const remaining = Math.max(0, state.goal - state.count);
  const messages = [
    `Time to drink water! ${remaining > 0 ? remaining + ' glasses left today 💧' : 'Keep going! 🌊'}`,
    "Hey! Your body needs water right now 🌊",
    "Hydration check! Drink a glass of water 💦",
    "Don't forget to stay hydrated! 💙",
    `Water time! Keep your streak going 🔥💧`
  ];
  const msg = messages[Math.floor(Math.random() * messages.length)];

  if (state.vibrationOn && navigator.vibrate) {
    navigator.vibrate([200, 100, 200]);
  }

  if (swRegistration && swRegistration.active) {
    swRegistration.active.postMessage({ type: 'SHOW_NOTIFICATION', body: msg, remaining });
  } else if ('Notification' in window && Notification.permission === 'granted') {
    new Notification('💧 Water Reminder', { body: msg, icon: './icon-192.png' });
  }
}

function updateReminderCountdown() {
  const el = $('next-reminder-text');
  if (!el) return;
  if (!state.reminderOn || !state.nextReminder) {
    el.textContent = state.reminderOn ? 'Starting...' : 'Reminders are off';
    return;
  }
  if (!isWithinDND()) {
    const [sh, sm] = state.dndStart.split(':');
    el.textContent = `😴 DND active — reminders resume at ${sh}:${sm}`;
    return;
  }
  const diff = Math.max(0, Math.round((state.nextReminder - Date.now()) / 1000));
  const m = Math.floor(diff / 60);
  const s = diff % 60;
  el.textContent = diff > 0
    ? `⏱ Next reminder in ${m > 0 ? m + 'm ' : ''}${s}s`
    : 'Sending reminder...';
}

function formatInterval(mins) {
  if (mins < 60) return `${mins} min`;
  return `${mins/60} hr`;
}

function renderReminderUI() {
  const toggle = $('reminder-toggle');
  if (toggle) toggle.checked = state.reminderOn;

  document.querySelectorAll('.interval-btn').forEach(btn => {
    btn.classList.toggle('active', parseInt(btn.dataset.mins) === state.reminderInterval);
  });

  updateReminderCountdown();

  const settingsToggle = $('settings-reminder-toggle');
  if (settingsToggle) settingsToggle.checked = state.reminderOn;
}

// ===== Settings =====
function setupSettings() {
  // Goal controls
  const goalMinus = $('goal-minus');
  const goalPlus = $('goal-plus');

  if (goalMinus) {
    goalMinus.addEventListener('click', () => {
      if (state.goal > 1) {
        state.goal = Math.max(1, state.goal - 1);
        saveState(state);
        renderAll();
        showToast(`🎯 Goal updated: ${state.goal} glasses`, 2000);
      }
    });
  }
  if (goalPlus) {
    goalPlus.addEventListener('click', () => {
      if (state.goal < 20) {
        state.goal = Math.min(20, state.goal + 1);
        saveState(state);
        renderAll();
        showToast(`🎯 Goal updated: ${state.goal} glasses`, 2000);
      }
    });
  }

  // Settings reminder toggle (mirror of home reminder toggle)
  const settingsToggle = $('settings-reminder-toggle');
  if (settingsToggle) {
    settingsToggle.addEventListener('change', () => {
      const remToggle = $('reminder-toggle');
      if (remToggle) {
        remToggle.checked = settingsToggle.checked;
        remToggle.dispatchEvent(new Event('change'));
      }
    });
  }

  // Vibration toggle
  const vibToggle = $('vibration-toggle');
  if (vibToggle) {
    vibToggle.checked = state.vibrationOn;
    vibToggle.addEventListener('change', () => {
      state.vibrationOn = vibToggle.checked;
      saveState(state);
      if (state.vibrationOn && navigator.vibrate) navigator.vibrate(100);
      showToast(state.vibrationOn ? '📳 Vibration on' : '🔇 Vibration off', 1800);
    });
  }

  // DND time range
  const dndStart = $('dnd-start');
  const dndEnd = $('dnd-end');
  if (dndStart) {
    dndStart.value = state.dndStart || '07:00';
    dndStart.addEventListener('change', () => {
      state.dndStart = dndStart.value;
      saveState(state);
      showToast(`🌅 Reminders start at ${state.dndStart}`, 1800);
    });
  }
  if (dndEnd) {
    dndEnd.value = state.dndEnd || '22:00';
    dndEnd.addEventListener('change', () => {
      state.dndEnd = dndEnd.value;
      saveState(state);
      showToast(`🌙 Reminders end at ${state.dndEnd}`, 1800);
    });
  }

  // Theme toggle
  const themeToggle = $('theme-toggle');
  if (themeToggle) {
    themeToggle.checked = state.theme === 'dark';
    themeToggle.addEventListener('change', () => {
      state.theme = themeToggle.checked ? 'dark' : 'light';
      saveState(state);
      document.body.classList.toggle('light-theme', state.theme === 'light');
      showToast(state.theme === 'dark' ? '🌙 Dark Mode' : '☀️ Light Mode', 1800);
    });
  }

  // Export History (CSV)
  const exportBtn = $('export-btn');
  if (exportBtn) {
    exportBtn.addEventListener('click', () => {
      const history = loadHistory();
      // append today
      history[today()] = { count: state.count, goal: state.goal, completed: state.count >= state.goal };
      
      let csv = 'Date,Goal,Glasses Consumed,Completed\n';
      Object.keys(history).sort().forEach(date => {
        const d = history[date];
        csv += `${date},${d.goal},${d.count},${d.completed ? 'Yes' : 'No'}\n`;
      });
      
      const blob = new Blob([csv], { type: 'text/csv' });
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `water-history-${today()}.csv`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.URL.revokeObjectURL(url);
      
      showToast('📊 History exported to CSV!', 2500);
    });
  }

  // Reset today
  const resetBtn = $('reset-btn');
  if (resetBtn) {
    resetBtn.addEventListener('click', () => {
      if (confirm('Reset today\'s water count to 0?')) {
        state.count = 0;
        hideUndoBtn();
        saveState(state);
        renderAll();
        showToast('🔄 Daily count reset!', 2000);
      }
    });
  }

  // Reset all data
  const resetAllBtn = $('reset-all-btn');
  if (resetAllBtn) {
    resetAllBtn.addEventListener('click', () => {
      if (confirm('⚠️ This will delete ALL data including streak and history. Are you sure?')) {
        localStorage.removeItem(STATE_KEY);
        localStorage.removeItem(HISTORY_KEY);
        state = loadState();
        stopReminder();
        hideUndoBtn();
        renderAll();
        showToast('🗑 All data cleared', 2000);
      }
    });
  }
}

function renderSettingsUI() {
  const goalVal = $('goal-value');
  if (goalVal) goalVal.textContent = state.goal;

  const settingsToggle = $('settings-reminder-toggle');
  if (settingsToggle) settingsToggle.checked = state.reminderOn;

  const vibToggle = $('vibration-toggle');
  if (vibToggle) vibToggle.checked = state.vibrationOn;

  const dndStart = $('dnd-start');
  if (dndStart) dndStart.value = state.dndStart || '07:00';
  const dndEnd = $('dnd-end');
  if (dndEnd) dndEnd.value = state.dndEnd || '22:00';

  const themeToggle = $('theme-toggle');
  if (themeToggle) themeToggle.checked = state.theme === 'dark';
}

// ===== Stats Screen =====
function renderStatsScreen() {
  const history = loadHistory();
  const DAYS_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

  const days = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const key = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
    const entry = key === today()
      ? { count: state.count, goal: state.goal }
      : (history[key] || { count: 0, goal: state.goal });
    days.push({ key, count: entry.count, goal: entry.goal, isToday: i === 0, dayName: DAYS_SHORT[d.getDay()] });
  }

  const maxCount = Math.max(...days.map(d => d.count), state.goal, 1);

  const wrappers = document.querySelectorAll('.chart-bar-wrapper');
  wrappers.forEach((wrapper, i) => {
    if (!days[i]) return;
    const bar = wrapper.querySelector('.chart-bar-fill');
    const valEl = wrapper.querySelector('.chart-val');
    const dayEl = wrapper.querySelector('.chart-day');

    if (bar) {
      const h = Math.max(2, (days[i].count / maxCount) * 100);
      bar.style.height = days[i].count > 0 ? h + '%' : '2%';
      bar.classList.toggle('today', days[i].isToday);
    }
    if (valEl) valEl.textContent = days[i].count;
    if (dayEl) dayEl.textContent = days[i].dayName;
  });

  const allHistory = Object.values(history);
  const totalDrinks = allHistory.reduce((s, d) => s + d.count, 0) + state.count;
  const completedDays = allHistory.filter(d => d.count >= d.goal).length + (state.count >= state.goal ? 1 : 0);
  const daysTracked = Math.max(1, Object.keys(history).length + 1);

  const totalEl = $('stat-total-drinks');
  if (totalEl) totalEl.textContent = totalDrinks;
  const completedEl = $('stat-completed-days');
  if (completedEl) completedEl.textContent = completedDays;
  const avgEl = $('stat-avg');
  if (avgEl) avgEl.textContent = Math.round(totalDrinks / daysTracked * 10) / 10;
  const bigStreakEl = $('stat-big-streak');
  if (bigStreakEl) bigStreakEl.textContent = state.streak;
}

// ===== Streak Calendar =====
function renderStreaks() {
  const container = $('streak-dots');
  if (!container) return;
  container.innerHTML = '';
  const history = loadHistory();
  for (let i = 13; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const key = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
    const isToday = i === 0;
    const entry = isToday ? { count: state.count, goal: state.goal } : (history[key] || { count: 0, goal: state.goal });
    const done = entry.count >= entry.goal;

    const dot = document.createElement('div');
    dot.className = `streak-dot${done ? ' done' : ''}${isToday ? ' today-dot' : ''}`;
    dot.textContent = done ? '💧' : (isToday ? '📅' : '○');
    dot.title = isToday ? 'Today' : key;
    container.appendChild(dot);
  }
}

// ===== Navigation =====
function setupNav() {
  document.querySelectorAll('.nav-item').forEach(item => {
    item.addEventListener('click', () => {
      const target = item.dataset.screen;
      switchScreen(target);
      document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
      item.classList.add('active');
    });
  });
}

function switchScreen(name) {
  document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
  const target = document.getElementById('screen-' + name);
  if (target) {
    target.classList.add('active');
    if (name === 'stats') { renderStatsScreen(); renderStreaks(); }
  }
}

// ===== Toast =====
function showToast(msg, duration = 2500) {
  const toast = $('toast');
  if (!toast) return;
  toast.innerHTML = msg;
  toast.classList.add('show');
  setTimeout(() => toast.classList.remove('show'), duration);
}

// Add confetti animation keyframes dynamically
const style = document.createElement('style');
style.textContent = `
  @keyframes confettiFall {
    0% { transform: translateY(0) rotate(0deg); opacity: 1; }
    100% { transform: translateY(${window.innerHeight + 100}px) rotate(720deg); opacity: 0; }
  }
`;
document.head.appendChild(style);
