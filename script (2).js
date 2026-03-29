// ============================================
// BIBLE OS — script.js | Brother Kobby
// ============================================

const App = (() => {

  // ---- STATE ----
  let state = {
    xp: 0,
    level: 1,
    streak: 0,
    lastDate: null,
    completed: {},   // { "stories-1": true, "verses-4": true, ... }
    earnedBadges: [],
    currentScreen: 'home',
    currentScroll: null,   // 'stories' | 'verses' | 'chapters' | 'characters'
    currentItemId: 1,
  };

  const SCROLL_KEYS = ['stories','verses','chapters','characters'];
  const SCROLL_META = {
    stories:    { name:'Scroll of Stories',    icon:'📖' },
    verses:     { name:'Scroll of Verses',     icon:'✝️' },
    chapters:   { name:'Scroll of Chapters',   icon:'📜' },
    characters: { name:'Scroll of Characters', icon:'👤' },
  };
  const DATA = {
    stories:    BibleOS.stories,
    verses:     BibleOS.verses,
    chapters:   BibleOS.chapters,
    characters: BibleOS.characters,
  };

  // ---- STORAGE ----
  function save() {
    try { localStorage.setItem('bibleos_state', JSON.stringify(state)); } catch(e) {}
  }
  function load() {
    try {
      const raw = localStorage.getItem('bibleos_state');
      if (raw) { const s = JSON.parse(raw); Object.assign(state, s); }
    } catch(e) {}
  }

  // ---- STREAK ----
  function updateStreak() {
    const today = new Date().toDateString();
    if (state.lastDate === today) return;
    const yesterday = new Date(Date.now() - 86400000).toDateString();
    if (state.lastDate === yesterday) {
      state.streak++;
    } else if (state.lastDate !== today) {
      state.streak = 1;
    }
    state.lastDate = today;
    save();
  }

  // ---- XP & LEVELS ----
  function addXP(amount) {
    const prevLevel = state.level;
    state.xp += amount;
    const levels = BibleOS.meta.levels;
    for (let i = levels.length - 1; i >= 0; i--) {
      if (state.xp >= levels[i].xpRequired) {
        state.level = levels[i].level;
        break;
      }
    }
    save();
    if (state.level > prevLevel) {
      showLevelUpToast(BibleOS.meta.levels[state.level - 1].title);
    }
  }

  function getLevelInfo() {
    const levels = BibleOS.meta.levels;
    const cur = levels[state.level - 1];
    const next = levels[state.level] || null;
    const curXP = cur.xpRequired;
    const nextXP = next ? next.xpRequired : cur.xpRequired;
    const pct = next ? Math.min(100, ((state.xp - curXP) / (nextXP - curXP)) * 100) : 100;
    return { cur, next, pct };
  }

  // ---- COMPLETION ----
  function getKey(scroll, id) { return `${scroll}-${id}`; }

  function isComplete(scroll, id) {
    return !!state.completed[getKey(scroll, id)];
  }

  function getScrollDone(scroll) {
    return DATA[scroll].filter(item => isComplete(scroll, item.id)).length;
  }

  function getTotalDone() {
    return SCROLL_KEYS.reduce((sum, k) => sum + getScrollDone(k), 0);
  }

  function markItemComplete(scroll, id) {
    const key = getKey(scroll, id);
    if (state.completed[key]) return false; // already done
    state.completed[key] = true;
    addXP(BibleOS.meta.xp.completeItem);
    updateStreak();
    checkBadges(scroll);
    save();
    return true;
  }

  // ---- BADGES ----
  function checkBadges(scroll) {
    const earned = state.earnedBadges;
    const total = getTotalDone();
    const done = getScrollDone(scroll);
    const streak = state.streak;

    const checks = [
      { id:'first_step',      cond: total >= 1 },
      { id:'first_flame',     cond: streak >= 3 },
      { id:'week_of_faith',   cond: streak >= 7 },
      { id:'unstoppable',     cond: streak >= 30 },
      { id:'scroll_keeper',   cond: streak >= 90 },
      { id:'halfway',         cond: done >= 45 },
      { id:'story_keeper',    cond: getScrollDone('stories') >= 90 },
      { id:'word_bearer',     cond: getScrollDone('verses') >= 90 },
      { id:'deep_waters',     cond: getScrollDone('chapters') >= 90 },
      { id:'hall_of_faith',   cond: getScrollDone('characters') >= 90 },
      { id:'transformed',     cond: SCROLL_KEYS.filter(k => getScrollDone(k) >= 90).length >= 2 },
      { id:'scripture_master',cond: SCROLL_KEYS.every(k => getScrollDone(k) >= 90) },
    ];

    checks.forEach(({ id, cond }) => {
      if (cond && !earned.includes(id)) {
        earned.push(id);
        save();
        const badge = BibleOS.meta.badges.find(b => b.id === id);
        if (badge) showBadgeToast(badge);
      }
    });
  }

  // ---- TOASTS ----
  function showLevelUpToast(title) {
    const el = document.getElementById('level-up-toast');
    document.getElementById('toast-body').textContent = `You are now a ${title}`;
    el.classList.remove('hidden');
    requestAnimationFrame(() => el.classList.add('show'));
    setTimeout(() => {
      el.classList.remove('show');
      setTimeout(() => el.classList.add('hidden'), 400);
    }, 3000);
  }

  function showBadgeToast(badge) {
    setTimeout(() => {
      const el = document.getElementById('badge-toast');
      document.getElementById('badge-toast-icon').textContent = badge.icon;
      document.getElementById('badge-toast-body').textContent = badge.name;
      el.classList.remove('hidden');
      requestAnimationFrame(() => el.classList.add('show'));
      setTimeout(() => {
        el.classList.remove('show');
        setTimeout(() => el.classList.add('hidden'), 400);
      }, 3000);
    }, 500);
  }

  // ---- NAVIGATION ----
  function goTo(screen) {
    document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
    document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
    document.getElementById(`screen-${screen}`).classList.add('active');
    document.getElementById(`nav-${screen}`)?.classList.add('active');
    state.currentScreen = screen;

    if (screen === 'home')     renderHome();
    if (screen === 'scrolls')  renderScrolls();
    if (screen === 'progress') renderProgress();
    if (screen === 'profile')  renderProfile();
  }

  function goToScrolls() { goTo('scrolls'); }

  // ---- HOME RENDER ----
  function renderHome() {
    // Daily verse — rotate based on day of year
    const dayOfYear = Math.floor((Date.now() - new Date(new Date().getFullYear(),0,0)) / 86400000);
    const verse = BibleOS.verses[dayOfYear % 90];
    document.getElementById('daily-verse-text').textContent = verse.text;
    document.getElementById('daily-verse-ref').textContent = verse.ref;

    // Level badge
    document.getElementById('home-level-badge').textContent =
      BibleOS.meta.levels[state.level - 1].title;

    // Stats
    document.getElementById('stat-streak').textContent = state.streak;
    document.getElementById('stat-xp').textContent = state.xp;
    document.getElementById('stat-done').textContent = getTotalDone();

    // XP bar
    const { cur, next, pct } = getLevelInfo();
    document.getElementById('xp-bar-fill').style.width = pct + '%';
    document.getElementById('xp-label-current').textContent = state.xp + ' XP';
    document.getElementById('xp-label-next').textContent = next
      ? `Next: ${next.title}`
      : 'Max Level!';

    // Today's items
    renderTodayGrid();
  }

  function renderTodayGrid() {
    const grid = document.getElementById('today-grid');
    const dayOfYear = Math.floor((Date.now() - new Date(new Date().getFullYear(),0,0)) / 86400000);
    const idx = dayOfYear % 90; // 0-89

    const todayItems = [
      { scroll:'stories',    item: BibleOS.stories[idx] },
      { scroll:'verses',     item: BibleOS.verses[idx] },
      { scroll:'chapters',   item: BibleOS.chapters[idx] },
      { scroll:'characters', item: BibleOS.characters[idx] },
    ];

    grid.innerHTML = todayItems.map(({ scroll, item }) => {
      const done = isComplete(scroll, item.id);
      const meta = SCROLL_META[scroll];
      const label = item.ref || (item.book ? `${item.book} ${item.chapter}` : '');
      return `
        <div class="today-item ${done ? 'done' : ''}"
             onclick="App.openReader('${scroll}', ${item.id})">
          <div class="today-item-icon">${meta.icon}</div>
          <div class="today-item-content">
            <div class="today-item-scroll">${meta.name}</div>
            <div class="today-item-title">${item.title || item.name || ''}</div>
            <div class="today-item-ref">${label}</div>
          </div>
          <div class="today-item-check">${done ? '✅' : '○'}</div>
        </div>`;
    }).join('');
  }

  // ---- SCROLLS RENDER ----
  function renderScrolls() {
    const grid = document.getElementById('scrolls-grid');
    grid.innerHTML = BibleOS.meta.scrolls.map(scroll => {
      const key = scroll.name.toLowerCase().split(' ').pop();
      const done = getScrollDone(key);
      const pct = Math.round((done / 90) * 100);
      return `
        <div class="scroll-card" onclick="App.openScrollList('${key}')">
          <span class="scroll-card-icon">${scroll.icon}</span>
          <div class="scroll-card-name">${scroll.name}</div>
          <div class="scroll-card-count">${done} / 90 complete</div>
          <div class="scroll-card-bar">
            <div class="scroll-card-fill" style="width:${pct}%"></div>
          </div>
          <div class="scroll-card-pct">${pct}%</div>
        </div>`;
    }).join('');
  }

  function openScrollList(scroll) {
    state.currentScroll = scroll;
    const meta = SCROLL_META[scroll];
    const done = getScrollDone(scroll);

    document.getElementById('scroll-list-title').textContent = meta.name;
    document.getElementById('scroll-list-progress').textContent = `${done}/90`;

    const grid = document.getElementById('items-grid');
    grid.innerHTML = DATA[scroll].map(item => {
      const done = isComplete(scroll, item.id);
      const label = item.ref || (item.book ? `${item.book} ${item.chapter}` : item.ref);
      const title = item.title || item.name || '';
      return `
        <div class="item-row ${done ? 'completed' : ''}"
             onclick="App.openReader('${scroll}', ${item.id})">
          <div class="item-row-num">${done ? '✓' : item.id}</div>
          <div class="item-row-content">
            <div class="item-row-title">${title}</div>
            <div class="item-row-ref">${label}</div>
          </div>
          <div class="item-row-check">${done ? '✅' : ''}</div>
        </div>`;
    }).join('');

    document.getElementById('scroll-item-list').classList.remove('hidden');
  }

  function closeScrollList() {
    document.getElementById('scroll-item-list').classList.add('hidden');
  }

  // ---- READER ----
  function openReader(scroll, id) {
    state.currentScroll = scroll;
    state.currentItemId = id;

    // Switch to read screen (don't use goTo to avoid re-render loops)
    document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
    document.getElementById('screen-read').classList.add('active');

    renderReader();
  }

  function renderReader() {
    const scroll = state.currentScroll;
    const id = state.currentItemId;
    const item = DATA[scroll].find(i => i.id === id);
    if (!item) return;

    const meta = SCROLL_META[scroll];
    document.getElementById('read-scroll-name').textContent = meta.name;

    // Item nav
    document.getElementById('read-item-num').textContent = `${id} / 90`;
    document.getElementById('read-prev').disabled = id <= 1;
    document.getElementById('read-next').disabled = id >= 90;

    // Complete button state
    const done = isComplete(scroll, id);
    const btn = document.getElementById('complete-btn');
    btn.textContent = done ? '✅ Completed' : 'Mark Complete · +20 XP';
    btn.className = 'complete-btn' + (done ? ' done' : '');

    // Build content based on scroll type
    let html = '';
    const theme = item.theme || '';

    html += `<div class="read-day-label">Day ${item.day} of 90</div>`;

    if (scroll === 'stories') {
      html += `
        <div class="read-title">${item.title}</div>
        <div class="read-ref">${item.ref}</div>
        <div class="read-theme-tag">${theme}</div>
        <div class="read-summary">${item.summary}</div>
        <div class="read-section-head">Reflection</div>
        <div class="read-reflection">${item.reflection}</div>`;

    } else if (scroll === 'verses') {
      html += `
        <div class="read-title">${item.ref}</div>
        <div class="read-theme-tag">${theme}</div>
        <div class="read-verse-text">"${item.text}"</div>
        <div class="read-section-head">Context</div>
        <div class="read-summary">${item.context}</div>
        <div class="read-section-head">Application</div>
        <div class="read-reflection">${item.application}</div>`;

    } else if (scroll === 'chapters') {
      html += `
        <div class="read-title">${item.title}</div>
        <div class="read-ref">${item.ref}</div>
        <div class="read-theme-tag">${theme}</div>
        <div class="read-summary">${item.summary}</div>
        <div class="key-verse-box">
          <div class="key-verse-label">Key Verse</div>
          <div class="key-verse-text">${item.keyVerse}</div>
        </div>
        <div class="read-section-head">Takeaway</div>
        <div class="read-takeaway">${item.takeaway}</div>`;

    } else if (scroll === 'characters') {
      html += `
        <div class="read-title">${item.name}</div>
        <div class="read-ref">${item.ref} · ${item.era}</div>
        <div class="read-theme-tag">${item.testament === 'OT' ? 'Old Testament' : 'New Testament'}</div>
        <div class="read-section-head">Their Story</div>
        <div class="read-summary">${item.keyStory}</div>
        <div class="read-section-head">The Lesson</div>
        <div class="read-takeaway">${item.lesson}</div>`;
    }

    document.getElementById('read-body').innerHTML = html;
    document.getElementById('read-body').scrollTop = 0;
  }

  function closeReader() {
    // Return to wherever they came from
    const prev = state.currentScroll ? 'scrolls' : 'home';
    goTo(prev);
    if (state.currentScroll) {
      openScrollList(state.currentScroll);
    }
  }

  function readPrev() {
    if (state.currentItemId > 1) {
      state.currentItemId--;
      renderReader();
    }
  }

  function readNext() {
    if (state.currentItemId < 90) {
      state.currentItemId++;
      renderReader();
    }
  }

  function markComplete() {
    const scroll = state.currentScroll;
    const id = state.currentItemId;
    const wasNew = markItemComplete(scroll, id);

    const btn = document.getElementById('complete-btn');
    btn.textContent = '✅ Completed';
    btn.className = 'complete-btn done';

    if (wasNew) {
      // Refresh stats if on home
      if (state.currentScreen === 'home') renderHome();
    }
  }

  // ---- PROGRESS RENDER ----
  function renderProgress() {
    const total = getTotalDone();
    document.getElementById('progress-sub').textContent = `${total} of 360 completed`;

    // Streak calendar (last 35 days)
    renderCalendar();

    // Scroll progress bars
    const barsEl = document.getElementById('scroll-bars');
    barsEl.innerHTML = BibleOS.meta.scrolls.map(scroll => {
      const key = scroll.name.toLowerCase().split(' ').pop();
      const done = getScrollDone(key);
      const pct = Math.round((done / 90) * 100);
      return `
        <div class="scroll-bar-item">
          <div class="scroll-bar-top">
            <span class="scroll-bar-name">${scroll.icon} ${scroll.name}</span>
            <span class="scroll-bar-pct">${done}/90</span>
          </div>
          <div class="scroll-bar-track">
            <div class="scroll-bar-fill" style="width:${pct}%"></div>
          </div>
        </div>`;
    }).join('');

    // Badge wall
    renderBadgeWall('badge-wall');
  }

  function renderCalendar() {
    const cal = document.getElementById('streak-calendar');
    const today = new Date();
    const days = [];
    for (let i = 34; i >= 0; i--) {
      const d = new Date(today.getTime() - i * 86400000);
      days.push(d);
    }

    // We don't track per-day history precisely — show streak visually
    const streakDays = state.streak || 0;
    cal.innerHTML = days.map((d, idx) => {
      const isToday = d.toDateString() === today.toDateString();
      const inStreak = idx >= 35 - streakDays;
      return `<div class="cal-day ${inStreak ? 'active' : ''} ${isToday ? 'today' : ''}"></div>`;
    }).join('');
  }

  function renderBadgeWall(elId) {
    const el = document.getElementById(elId);
    el.innerHTML = BibleOS.meta.badges.map(badge => {
      const earned = state.earnedBadges.includes(badge.id);
      return `
        <div class="badge-item ${earned ? 'earned' : ''}">
          <div class="badge-icon">${badge.icon}</div>
          <div class="badge-name">${badge.name}</div>
        </div>`;
    }).join('');
  }

  // ---- PROFILE RENDER ----
  function renderProfile() {
    const levelInfo = BibleOS.meta.levels[state.level - 1];
    const { next, pct } = getLevelInfo();

    document.getElementById('profile-name').textContent = levelInfo.title;
    document.getElementById('profile-level-title').textContent =
      `Level ${state.level} · ${levelInfo.title}`;

    document.getElementById('profile-xp-fill').style.width = pct + '%';
    document.getElementById('profile-xp-current').textContent = state.xp + ' XP';
    document.getElementById('profile-xp-next').textContent = next
      ? `${next.xpRequired - state.xp} XP to ${next.title}`
      : 'Maximum Level Reached';

    document.getElementById('profile-streak').textContent = state.streak;
    document.getElementById('profile-total').textContent = getTotalDone();
    document.getElementById('profile-badges').textContent = state.earnedBadges.length;

    renderBadgeWall('profile-badge-wall');
  }

  // ---- INIT ----
  function init() {
    load();
    updateStreak();

    // Telegram Web App setup
    if (window.Telegram?.WebApp) {
      Telegram.WebApp.ready();
      Telegram.WebApp.expand();
      Telegram.WebApp.setHeaderColor('#0d0c0a');
      Telegram.WebApp.setBackgroundColor('#0d0c0a');
    }

    renderHome();
  }

  // Public API
  return {
    init,
    goTo,
    goToScrolls,
    openScrollList,
    closeScrollList,
    openReader,
    closeReader,
    readPrev,
    readNext,
    markComplete,
  };

})();

document.addEventListener('DOMContentLoaded', App.init);
