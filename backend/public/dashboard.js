import { api, getUser, getToken, logout } from './api.js';
import { QUOTES } from './quotes.js';
import { getLocalDateString, computeStreak } from './utils.js';
import { startConfetti } from './cofetti.js';

if (!getToken()) {
    window.location.replace('index.html');
}

const $ = id => document.getElementById(id);
const state = {
  subjects: [],
  classes: [],
  activities: [],
  tasks: [],
  goals: [],
  slots: [],
  streak: 0
};

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

$('who').textContent = getUser()?.name || '';
$('avatar').textContent = (getUser()?.name || 'S').trim().charAt(0).toUpperCase();
$('logout-btn').onclick = logout;

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, ch => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;'
  }[ch]));
}

function formatDate(dateString) {
  if (!dateString) return '—';
  const d = new Date(`${dateString}T00:00:00`);
  return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
}

function formatDateTime(dateString) {
  if (!dateString) return '—';
  const d = new Date(dateString.replace(' ', 'T'));
  return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
}

function hoursBetween(start, end) {
  if (!start || !end) return 0;
  const [sh, sm] = start.slice(0, 5).split(':').map(Number);
  const [eh, em] = end.slice(0, 5).split(':').map(Number);
  let mins = (eh * 60 + em) - (sh * 60 + sm);
  if (mins < 0) mins += 24 * 60;
  return mins / 60;
}

function setMessage(text, type = '') {
  const el = $('dashboard-msg');
  el.textContent = text || '';
  el.className = `dashboard-message msg ${type}`.trim();
}

function renderGreeting() {
  const now = new Date();
  const hour = now.getHours();
  const name = getUser()?.name || 'there';
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';

  $('greeting').textContent = `${greeting}, ${name}!`;
  $('today-date').textContent = now.toLocaleDateString(undefined, {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'
  }).toUpperCase();
  $('plan-date').textContent = now.toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
}

function populateSubjectDropdowns() {
  const options = state.subjects.length
    ? state.subjects.map(s => `<option value="${s.id}">${escapeHtml(s.name)}</option>`).join('')
    : '<option value="">Add a subject first</option>';

  ['class-subject', 'task-subject', 'goal-subject'].forEach(id => {
    $(id).innerHTML = options;
    $(id).disabled = !state.subjects.length;
  });
}

function renderSubjectsList() {
  const el = $('subjects-list');
  if (!state.subjects.length) {
    el.innerHTML = '<div class="empty-state small">No subjects yet.</div>';
    return;
  }

  el.innerHTML = state.subjects.map(s => `
    <div class="manage-row">
      <div>
        <strong>${escapeHtml(s.name)}</strong>
        <span class="meta">Difficulty ${s.difficulty} · Confidence ${s.confidence}</span>
      </div>
      <button class="del-btn" data-type="subject" data-id="${s.id}" title="Delete subject">×</button>
    </div>
  `).join('');
}

function renderClassesList() {
  const el = $('classes-list');
  if (!state.classes.length) {
    el.innerHTML = '<div class="empty-state small">No fixed classes yet.</div>';
    $('toggle-copy-btn').classList.add('hidden');
    $('copy-day-section').classList.add('hidden');
    return;
  }

  $('toggle-copy-btn').classList.remove('hidden');
  el.innerHTML = state.classes.map(c => `
    <div class="manage-row">
      <div>
        <strong>${escapeHtml(c.subject_name)}</strong>
        <span class="meta">${c.day_of_week} · ${c.start_time.slice(0,5)}–${c.end_time.slice(0,5)}</span>
      </div>
      <button class="del-btn" data-type="class" data-id="${c.id}" title="Delete class slot">×</button>
    </div>
  `).join('');
}

function renderTasksList() {
  const el = $('tasks-list');
  if (!state.tasks.length) {
    el.innerHTML = '<div class="empty-state small">No tasks yet.</div>';
    return;
  }

  el.innerHTML = state.tasks.map(t => `
    <div class="manage-row">
      <div>
        <strong>${escapeHtml(t.title)}</strong>
        <span class="meta">${escapeHtml(t.subject_name)} · ${formatDateTime(t.deadline)} · P${t.priority || 3}</span>
      </div>
      <button class="del-btn" data-type="task" data-id="${t.id}" title="Delete task">×</button>
    </div>
  `).join('');
}

function renderGoalsList() {
  const el = $('goals-list');
  if (!state.goals.length) {
    el.innerHTML = '<div class="empty-state small">No goals yet.</div>';
    return;
  }

  el.innerHTML = state.goals.map(g => `
    <div class="manage-row">
      <div>
        <strong>${escapeHtml(g.subject_name)}</strong>
        <span class="meta">${g.goal_type} · ${Number(g.hours_completed || 0).toFixed(1)}/${Number(g.target_hours).toFixed(1)}h</span>
      </div>
      <button class="del-btn" data-type="goal" data-id="${g.id}" title="Delete goal">×</button>
    </div>
  `).join('');
}

function renderStats() {
  const plannedHours = state.slots.reduce((sum, s) => sum + hoursBetween(s.start_time, s.end_time), 0);
  const pending = state.tasks.filter(t => String(t.status || '').toLowerCase() !== 'done').length;

  $('stat-subjects').textContent = state.subjects.length;
  $('stat-tasks').textContent = pending;
  $('stat-hours').textContent = `${plannedHours.toFixed(1)}h`;
  $('stat-streak').textContent = `${state.streak} ${state.streak === 1 ? 'day' : 'days'}`;
}

function renderProgress() {
  const total = state.slots.length;
  const completed = state.slots.filter(s => s.completed).length;
  const pct = total ? Math.round((completed / total) * 100) : 0;

  $('progress-fill').style.width = `${pct}%`;
  $('progress-text').textContent = `${completed}/${total} completed · ${pct}%`;
}

function isSlotNow(start, end) {
  const now = new Date();
  const current = now.getHours() * 60 + now.getMinutes();
  const [sh, sm] = start.slice(0, 5).split(':').map(Number);
  const [eh, em] = end.slice(0, 5).split(':').map(Number);
  return current >= sh * 60 + sm && current < eh * 60 + em;
}

function renderNowChip() {
  const now = new Date();
  $('now-chip').textContent = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function renderTodayPlan() {
  const today = getLocalDateString(new Date());
  const dayName = DAYS[new Date().getDay()];

  const classes = state.classes
    .filter(c => c.day_of_week === dayName)
    .map(c => ({
      kind: 'class',
      start: c.start_time,
      end: c.end_time,
      title: c.subject_name,
      subtitle: 'Fixed class',
      completed: false,
      isNow: isSlotNow(c.start_time, c.end_time)
    }));

  const studies = state.slots
    .filter(s => s.date === today)
    .map(s => ({
      id: s.id,
      kind: 'study',
      start: s.start_time,
      end: s.end_time,
      title: s.title,
      subtitle: s.subject_name,
      completed: !!s.completed,
      isNow: isSlotNow(s.start_time, s.end_time)
    }));

  const items = [...classes, ...studies].sort((a, b) => a.start.localeCompare(b.start));
  const el = $('today-plan');

  renderNowChip();

  if (!items.length) {
    el.innerHTML = '<div class="empty-state">No classes or study sessions scheduled for today.</div>';
    return;
  }

  let activeSeen = false;
  el.innerHTML = items.map(item => {
    const active = item.isNow && !item.completed && !activeSeen;
    if (active) activeSeen = true;

    return `
      <div class="timeline-item ${item.completed ? 'completed' : ''} ${active ? 'current-session' : ''}">
        <div class="timeline-time">${item.start.slice(0,5)}<span>${item.end.slice(0,5)}</span></div>
        <div class="timeline-dot ${item.kind}"></div>
        <div class="timeline-content">
          <strong>${escapeHtml(item.title)}</strong>
          <span>${escapeHtml(item.subtitle)} · ${hoursBetween(item.start, item.end).toFixed(1)}h</span>
        </div>
        ${active ? '<span class="live-label">NOW</span>' :
          item.kind === 'study'
            ? `<button class="session-action" data-complete-id="${item.id}" ${item.completed ? 'disabled' : ''}>
                 ${item.completed ? 'Done ✓' : 'Complete'}
               </button>`
            : '<span class="class-label">CLASS</span>'}
      </div>
    `;
  }).join('');
}

let calendarWeekOffset = 0;

function getMonday(date) {
  const d = new Date(date);
  const day = d.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  d.setHours(0, 0, 0, 0);
  return d;
}

function minutesFromMidnight(time) {
  if (!time) return 0;
  const [h, m] = time.slice(0, 5).split(':').map(Number);
  return h * 60 + m;
}

function renderWeeklyBoard() {
  const el = $('weekly-board');
  const monday = getMonday(new Date());
  monday.setDate(monday.getDate() + (calendarWeekOffset * 7));
  const startHour = 7;
  const endHour = 24;
  const totalMinutes = (endHour - startHour) * 60;

  const days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(monday);
    d.setDate(monday.getDate() + i);
    return {
      date: getLocalDateString(d),
      day: DAYS[d.getDay()],
      short: d.toLocaleDateString(undefined, { weekday: 'short' }),
      number: d.getDate(),
      today: getLocalDateString(d) === getLocalDateString(new Date())
    };
  });

  const timeLabels = [];
  for (let h = startHour; h <= endHour; h++) {
    const label = `${String(h).padStart(2, '0')}:00`;
    timeLabels.push(`<span style="top:${((h - startHour) / (endHour - startHour)) * 100}%">${label}</span>`);
  }

const columns = days.map(day => {

  const classes = state.classes
    .filter(c => c.day_of_week === day.day)
    .map(c => ({
      start: c.start_time,
      end: c.end_time,
      title: c.subject_name,
      subtitle: 'Fixed class',
      kind: 'class',
      completed: false
    }));


  const activities = (state.activities || [])
    .filter(a =>
      a.day_of_week === 'Every Day' ||
      a.day_of_week === day.day
    )
    .map(a => ({
      start: a.start_time,
      end: a.end_time,
      title: `🏃 ${a.name}`,
      subtitle: 'Personal activity',
      kind: 'activity',
      completed: false
    }));


  const studies = state.slots
    .filter(s => s.date === day.date)
    .map(s => ({
      id: s.id,
      start: s.start_time,
      end: s.end_time,
      title: s.title,
      subtitle: s.subject_name,
      kind: 'study',
      completed: !!s.completed
    }));


  const events = [
    ...classes,
    ...activities,
    ...studies
  ].sort((a, b) => a.start.localeCompare(b.start));

    const eventHtml = events.map(event => {
      const startMin = Math.max(startHour * 60, minutesFromMidnight(event.start));
      const endMin = Math.min(endHour * 60, minutesFromMidnight(event.end));
      const top = Math.max(0, ((startMin - startHour * 60) / totalMinutes) * 100);
      const height = Math.max(4.5, ((endMin - startMin) / totalMinutes) * 100);
      const now = event.kind === 'study' && isSlotNow(event.start, event.end) && day.today;

      return `
        <div class="calendar-event ${event.kind} ${event.completed ? 'completed' : ''} ${now ? 'calendar-event-now' : ''}"
             style="top:${top}%;height:${height}%;"
             ${event.kind === 'study' ? `data-complete-id="${event.id}"` : ''}>
          <span class="calendar-event-time">${event.start.slice(0,5)}–${event.end.slice(0,5)}</span>
          <strong>${escapeHtml(event.title)}</strong>
          <small>${escapeHtml(event.subtitle)}</small>
          ${now ? '<b class="calendar-now">NOW</b>' : ''}
        </div>
      `;
    }).join('');

    return `
      <div class="calendar-day ${day.today ? 'calendar-today' : ''}">
        <div class="calendar-day-head">
          <span>${day.short}</span>
          <strong>${day.number}</strong>
          ${day.today ? '<small>TODAY</small>' : ''}
        </div>
        <div class="calendar-track">
          ${Array.from({ length: endHour - startHour }, () => '<i></i>').join('')}
          ${eventHtml || '<div class="calendar-free">Free</div>'}
        </div>
      </div>
    `;
  }).join('');

  el.innerHTML = `
    <div class="calendar-shell">
      <div class="calendar-topline">
        <div class="calendar-week-title">
          <strong>${days[0].short} ${days[0].number} – ${days[6].short} ${days[6].number}</strong>
          <span>7-day view · ${startHour}:00–${endHour}:00</span>
        </div>
        <div class="calendar-legend">
  <span><i class="legend-dot study"></i> Study</span>
  <span><i class="legend-dot class"></i> Class</span>
  <span><i class="legend-dot activity"></i> Activity</span>
  <span><i class="legend-dot now"></i> Current</span>
</div>
      </div>

      <div class="calendar-grid">
        <div class="calendar-time-axis">
          <div class="calendar-axis-spacer"></div>
          <div class="calendar-axis-track">${timeLabels.join('')}</div>
        </div>
        ${columns}
      </div>
    </div>
  `;

  const weekStart = days[0].date;
  const weekEnd = days[6].date;
  const rangeText = `${new Date(weekStart + 'T00:00:00').toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} – ${new Date(weekEnd + 'T00:00:00').toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}`;
  const heading = el.closest('.section-block')?.querySelector('h2');
  if (heading) heading.textContent = `Weekly Timetable · ${rangeText}`;

  // Study event cards are clickable completion controls.
  el.querySelectorAll('.calendar-event.study[data-complete-id]').forEach(card => {
    card.title = 'Click to mark this study session complete';
    card.addEventListener('click', async () => {
      const id = card.dataset.completeId;
      try {
        await api(`/api/schedule/${id}/complete`, { method: 'PUT' });
        await loadAll();
        startConfetti();
      } catch (err) {
        setMessage(err.message || 'Could not update session.', 'error');
      }
    });
  });
}

function renderUpcomingSessions() {
  const today = getLocalDateString(new Date());
  const sessions = state.slots.filter(s => s.date >= today).slice(0, 8);
  const el = $('upcoming-sessions');

  if (!sessions.length) {
    el.innerHTML = '<div class="empty-state">No study sessions yet. Generate your plan above.</div>';
    return;
  }

  el.innerHTML = sessions.map(s => `
    <div class="session-row ${s.completed ? 'completed' : ''}">
      <div class="session-date"><strong>${formatDate(s.date)}</strong><span>${s.start_time.slice(0,5)}</span></div>
      <div class="session-info">
        <strong>${escapeHtml(s.title)}</strong>
        <span>${escapeHtml(s.subject_name)} · ${hoursBetween(s.start_time, s.end_time).toFixed(1)}h</span>
      </div>
      ${s.completed
        ? '<span class="status-done">Completed</span>'
        : `<button class="session-action" data-complete-id="${s.id}">Complete</button>`}
    </div>
  `).join('');
}

function getPriorityTasks() {
  const now = Date.now();

  return state.tasks
    .filter(t => String(t.status || '').toLowerCase() !== 'done')
    .map(t => {
      const deadline = new Date(String(t.deadline).replace(' ', 'T')).getTime();
      const hoursLeft = (deadline - now) / 3600000;
      const urgency = hoursLeft <= 0 ? 100 : hoursLeft <= 24 ? 80 : hoursLeft <= 72 ? 55 : 25;
      const priority = Number(t.priority || 3) * 10;
      return { ...t, score: priority + urgency };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, 5);
}

function renderPriorityTasks() {
  const tasks = getPriorityTasks();
  const el = $('priority-tasks');

  if (!tasks.length) {
    el.innerHTML = '<div class="empty-state">No pending tasks. Nice work! 🎉</div>';
    return;
  }

  el.innerHTML = tasks.map(t => {
    const deadline = new Date(String(t.deadline).replace(' ', 'T'));
    const diff = deadline.getTime() - Date.now();
    const urgent = diff <= 24 * 3600000;
    const priority = Number(t.priority || 3);

    return `
      <div class="priority-task">
        <div class="priority-dot p${priority}"></div>
        <div class="task-main">
          <strong>${escapeHtml(t.title)}</strong>
          <span>${escapeHtml(t.subject_name)} · due ${formatDateTime(t.deadline)}</span>
        </div>
        <span class="priority-label ${urgent ? 'urgent' : ''}">${urgent ? 'Due soon' : `P${priority}`}</span>
      </div>
    `;
  }).join('');
}

function recommendationScore(task) {
  const now = Date.now();
  const deadline = new Date(String(task.deadline || '').replace(' ', 'T')).getTime();
  const hoursLeft = Number.isFinite(deadline) ? (deadline - now) / 3600000 : 9999;

  const priority = Math.max(1, Math.min(5, Number(task.priority || 3)));
  const subject = state.subjects.find(s => Number(s.id) === Number(task.subject_id));
  const difficulty = Math.max(1, Math.min(5, Number(subject?.difficulty || 3)));
  const confidence = Math.max(1, Math.min(5, Number(subject?.confidence || 3)));

  // Higher score = stronger reason to recommend this task.
  const urgency =
    hoursLeft <= 0 ? 40 :
    hoursLeft <= 24 ? 35 :
    hoursLeft <= 48 ? 30 :
    hoursLeft <= 72 ? 24 :
    hoursLeft <= 168 ? 15 : 5;

  const priorityScore = priority * 7;
  const difficultyScore = difficulty * 3;
  const lowConfidenceScore = (6 - confidence) * 4;

  return {
    score: urgency + priorityScore + difficultyScore + lowConfidenceScore,
    urgency,
    priority,
    difficulty,
    confidence,
    hoursLeft,
    subject
  };
}

function urgencyText(hoursLeft) {
  if (hoursLeft <= 0) return 'Overdue';
  if (hoursLeft <= 24) return 'Due within 24h';
  if (hoursLeft <= 48) return 'Due within 2 days';
  if (hoursLeft <= 72) return 'Due within 3 days';
  if (hoursLeft <= 168) return 'Due this week';
  return 'Upcoming';
}

function priorityText(priority) {
  if (priority >= 5) return 'Urgent';
  if (priority >= 4) return 'High';
  if (priority >= 3) return 'Medium';
  return 'Low';
}

function renderRecommendation() {
  const el = $('recommendation');

  const pendingTasks = state.tasks
    .filter(t => String(t.status || '').toLowerCase() !== 'done')
    .map(t => ({ task: t, analysis: recommendationScore(t) }))
    .sort((a, b) => b.analysis.score - a.analysis.score);

  if (!pendingTasks.length) {
    const nextSession = state.slots.find(s => !s.completed && s.date >= getLocalDateString(new Date()));

    if (nextSession) {
      el.innerHTML = `
        <div class="recommendation-main">
          <div class="recommendation-icon">📅</div>
          <div>
            <span class="recommendation-label">Next planned session</span>
            <h3>${escapeHtml(nextSession.title)}</h3>
            <p>${escapeHtml(nextSession.subject_name)} · ${hoursBetween(nextSession.start_time, nextSession.end_time).toFixed(1)} hour session</p>
          </div>
        </div>
        <div class="recommendation-reason">You have no pending tasks. Follow your next scheduled study session.</div>
        <button class="btn recommendation-btn" data-complete-id="${nextSession.id}">Start / Mark Complete</button>
      `;
      return;
    }

    el.innerHTML = '<div class="recommendation-empty">You are all caught up! Add a task when you have something new to study.</div>';
    return;
  }

  const { task, analysis } = pendingTasks[0];
  const subject = analysis.subject;
  const estimated = Number(task.estimated_hours || 1);
  const confidence = analysis.confidence;
  const difficulty = analysis.difficulty;
  const urgency = urgencyText(analysis.hoursLeft);
  const priority = priorityText(analysis.priority);

  let reason;
  if (analysis.hoursLeft <= 48 && confidence <= 3) {
    reason = `This is due soon and your confidence in ${task.subject_name} is ${confidence}/5, so it deserves focused attention.`;
  } else if (analysis.priority >= 4 && analysis.hoursLeft <= 72) {
    reason = `It has ${priority.toLowerCase()} priority and is ${urgency.toLowerCase()}, making it one of your most important tasks right now.`;
  } else if (confidence <= 2) {
    reason = `Your confidence is low (${confidence}/5), so StudyFlow is giving this subject extra weight.`;
  } else if (difficulty >= 4) {
    reason = `This subject has difficulty ${difficulty}/5, so starting early gives you more time to understand it.`;
  } else {
    reason = `This task has the strongest combined score from deadline, priority, difficulty and confidence.`;
  }

  const scoreWidth = Math.min(100, Math.round((analysis.score / 100) * 100));

  el.innerHTML = `
    <div class="recommendation-main">
      <div class="recommendation-icon">🧠</div>
      <div>
        <span class="recommendation-label">Recommended next</span>
        <h3>Study ${escapeHtml(task.subject_name)}</h3>
        <p>${escapeHtml(task.title)} · ${estimated.toFixed(1)} hour${estimated === 1 ? '' : 's'} estimated</p>
      </div>
    </div>

    <div class="recommendation-tags">
      <span class="rec-tag danger">⚡ ${urgency}</span>
      <span class="rec-tag">🎯 ${priority}</span>
      <span class="rec-tag">📊 Confidence ${confidence}/5</span>
      <span class="rec-tag">🧩 Difficulty ${difficulty}/5</span>
    </div>

    <div class="recommendation-reason">
      <strong>Why this task?</strong>
      <span>${escapeHtml(reason)}</span>
    </div>

    <div class="recommendation-score">
      <div><span>Study priority score</span><b>${Math.round(analysis.score)}</b></div>
      <div class="score-track"><span style="width:${scoreWidth}%"></span></div>
    </div>

    <button class="btn recommendation-btn" id="recommend-generate">Generate a Plan Around This</button>
  `;

  $('recommend-generate').onclick = generateSchedule;
}

function renderSubjectProgress() {
  const el = $('subject-progress');

  if (!state.subjects.length) {
    el.innerHTML = '<div class="empty-state">Add your first subject below to start tracking progress.</div>';
    return;
  }

  el.innerHTML = state.subjects.map(s => {
    const subjectSlots = state.slots.filter(slot => slot.subject_name === s.name);
    const completed = subjectSlots.filter(slot => slot.completed).length;
    const pct = subjectSlots.length ? Math.round((completed / subjectSlots.length) * 100) : 0;
    const confidence = Number(s.confidence || 3);
    const difficulty = Number(s.difficulty || 3);

    return `
      <div class="subject-card">
        <div class="subject-top">
          <div class="subject-avatar">${escapeHtml(s.name.charAt(0).toUpperCase())}</div>
          <div><strong>${escapeHtml(s.name)}</strong><span>Difficulty ${difficulty}/5</span></div>
          <b>${pct}%</b>
        </div>
        <div class="subject-bar"><span style="width:${pct}%"></span></div>
        <div class="subject-meta">
          <span>Confidence ${confidence}/5</span>
          <span>${completed}/${subjectSlots.length} sessions</span>
        </div>
      </div>
    `;
  }).join('');
}

function renderGoals() {
  const el = $('goal-progress');

  if (!state.goals.length) {
    el.innerHTML = '<div class="empty-state">Set a study goal below to track your progress here.</div>';
    return;
  }

  el.innerHTML = state.goals.map(g => {
    const target = Number(g.target_hours || 0);
    const completed = Number(g.hours_completed || 0);
    const pct = target ? Math.min(100, Math.round((completed / target) * 100)) : 0;

    return `
      <div class="goal-card">
        <div class="goal-heading">
          <div><strong>${escapeHtml(g.subject_name)}</strong><span>${escapeHtml(g.goal_type)} goal</span></div>
          <b>${pct}%</b>
        </div>
        <div class="goal-bar"><span style="width:${pct}%"></span></div>
        <div class="goal-meta">
          <span>${completed.toFixed(1)} / ${target.toFixed(1)} hours</span>
          <span>${formatDate(g.start_date)} – ${formatDate(g.end_date)}</span>
        </div>
      </div>
    `;
  }).join('');
}

function renderWeekStrip() {
  const today = new Date();
  const el = $('week-strip');

  el.innerHTML = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(today);
    d.setDate(today.getDate() + i);
    const ds = getLocalDateString(d);
    const count = state.slots.filter(s => s.date === ds).length;
    const done = state.slots.filter(s => s.date === ds && s.completed).length;

    return `
      <div class="week-day ${i === 0 ? 'today' : ''}">
        <span>${DAY_NAMES[d.getDay()].slice(0,3)}</span>
        <strong>${d.getDate()}</strong>
        <small>${count ? `${done}/${count} study` : 'Free'}</small>
      </div>
    `;
  }).join('');
}

async function loadAll() {
  setMessage('');
  try {
    const [subjects, classes, activities, tasks, goals, slots, streak] = await Promise.all([
  api('GET', '/subjects'),
  api('GET', '/class-schedule'),
  api('GET', '/daily-activities'),
  api('GET', '/tasks'),
  api('GET', '/goals'),
  api('GET', '/schedule'),
  computeStreak()
]);

    state.subjects = subjects;
    state.classes = classes;
    state.activities = activities;
    state.tasks = tasks;
    state.goals = goals;
    state.slots = slots;
    state.streak = streak.count || 0;

    renderGreeting();
    populateSubjectDropdowns();
    renderStats();
    renderProgress();
    renderTodayPlan();
    renderUpcomingSessions();
    renderPriorityTasks();
    renderRecommendation();
    renderSubjectProgress();
    renderGoals();
    renderWeekStrip();
    renderWeeklyBoard();
    renderSubjectsList();
    renderClassesList();
    await loadActivities();
    renderTasksList();
    renderGoalsList();
  } catch (err) {
    console.error(err);
    setMessage(err.message || 'Could not load dashboard.', 'error');
  }
}

let generationTimers = [];

function setGenerationStep(step) {
  for (let i = 1; i <= 4; i++) {
    const el = $(`gen-step-${i}`);
    if (!el) continue;
    el.classList.toggle('active', i === step);
    el.classList.toggle('done', i < step);
  }
}

function setGenerationProgress(percent) {
  const fill = $('generation-progress-fill');
  const text = $('generation-progress-text');
  if (fill) fill.style.width = `${percent}%`;
  if (text) text.textContent = `${percent}%`;
}

function openGenerationModal() {
  const modal = $('plan-modal');
  modal.classList.remove('hidden');
  modal.setAttribute('aria-hidden', 'false');
  $('plan-modal-icon').textContent = '🧠';
  $('plan-modal-title').textContent = 'Building your study plan';
  $('plan-modal-subtitle').textContent = 'Analyzing your study data and finding the best schedule.';
  $('generation-result').classList.add('hidden');
  $('plan-modal-close').classList.add('hidden');
  setGenerationStep(1);
  setGenerationProgress(8);
}

function closeGenerationModal() {
  const modal = $('plan-modal');
  modal.classList.add('hidden');
  modal.setAttribute('aria-hidden', 'true');
  generationTimers.forEach(clearTimeout);
  generationTimers = [];
}

function showGenerationSuccess(slotCount) {
  generationTimers.forEach(clearTimeout);
  generationTimers = [];
  $('plan-modal-icon').textContent = '✨';
  $('plan-modal-title').textContent = 'Your study plan is ready!';
  $('plan-modal-subtitle').textContent = 'StudyFlow has updated your dashboard with the new plan.';
  $('generation-result-text').textContent =
    `${slotCount || 0} study session${Number(slotCount) === 1 ? '' : 's'} created.`;
  $('generation-result').classList.remove('hidden');
  $('plan-modal-close').classList.remove('hidden');
  setGenerationStep(5);
  setGenerationProgress(100);
}

async function generateSchedule() {
  const btn = $('generate-btn');
  btn.disabled = true;
  btn.textContent = 'Generating…';
  openGenerationModal();

  generationTimers = [
    setTimeout(() => { setGenerationStep(2); setGenerationProgress(30); }, 500),
    setTimeout(() => { setGenerationStep(3); setGenerationProgress(52); }, 1000),
    setTimeout(() => { setGenerationStep(4); setGenerationProgress(76); }, 1500)
  ];

  try {
    const result = await api('POST', '/schedule/generate');

    localStorage.setItem('hasGeneratedPlan', '1');
    await loadAll();
    startConfetti(70);
    showGenerationSuccess(result.slotCount);

    setMessage(`Plan generated — ${result.slotCount} study sessions created.`, 'ok');
  } catch (err) {
    generationTimers.forEach(clearTimeout);
    generationTimers = [];
    $('plan-modal-icon').textContent = '⚠️';
    $('plan-modal-title').textContent = 'Could not generate the plan';
    $('plan-modal-subtitle').textContent = err.message || 'Something went wrong while creating your study plan.';
    $('generation-result').classList.remove('hidden');
    $('generation-result-text').textContent = 'Check your subjects, tasks and fixed classes, then try again.';
    $('plan-modal-close').classList.remove('hidden');
    $('plan-modal-close').textContent = 'Close';
    setGenerationProgress(0);
    setMessage(err.message || 'Could not generate your study plan.', 'error');
  } finally {
    btn.disabled = false;
    btn.textContent = '✨ Generate My Study Plan';
  }
}

$('generate-btn').onclick = generateSchedule;
$('refresh-btn').onclick = loadAll;

$('subject-form').onsubmit = async e => {
  e.preventDefault();
  try {
    await api('POST', '/subjects', {
      name: $('subject-name').value.trim(),
      difficulty: Number($('subject-difficulty').value),
      confidence: Number($('subject-confidence').value)
    });
    e.target.reset();
    await loadAll();
    setMessage('Subject added.', 'ok');
  } catch (err) {
    setMessage(err.message, 'error');
  }
};

$('class-form').onsubmit = async e => {
  e.preventDefault();
  try {
    await api('POST', '/class-schedule', {
      subject_id: Number($('class-subject').value),
      day_of_week: $('class-day').value,
      start_time: `${$('class-start').value}:00`,
      end_time: `${$('class-end').value}:00`
    });
    e.target.reset();
    await loadAll();
    setMessage('Class slot added.', 'ok');
  } catch (err) {
    setMessage(err.message, 'error');
  }
};

/* ========== DAILY ACTIVITIES ========== */

async function loadActivities() {
  const el = $('activities-list');
  const activities = state.activities || [];

  if (!activities.length) {
    el.innerHTML = '<div class="empty-state small">No activities yet.</div>';
    return;
  }

  el.innerHTML = activities.map(a => `
    <div class="manage-row">
      <div>
        <strong>${escapeHtml(a.name)}</strong>
        <span class="meta">
          ${escapeHtml(a.day_of_week)} ·
          ${a.start_time.slice(0,5)}–${a.end_time.slice(0,5)}
        </span>
      </div>

      <button
        class="del-btn"
        data-type="activity"
        data-id="${a.id}"
        title="Delete activity"
      >
        ×
      </button>
    </div>
  `).join('');
}


$('activity-form').onsubmit = async e => {
  e.preventDefault();

  try {
    const start = $('activity-start').value;
    const end = $('activity-end').value;

    if (start >= end) {
      $('activity-msg').textContent = 'End time must be after start time.';
      $('activity-msg').className = 'msg error';
      return;
    }

    await api('POST', '/daily-activities', {
      name: $('activity-name').value.trim(),
      day_of_week: $('activity-day').value,
      start_time: `${start}:00`,
      end_time: `${end}:00`
    });

    $('activity-msg').textContent = 'Activity added successfully.';
    $('activity-msg').className = 'msg ok';

    e.target.reset();

    await loadAll();

  } catch (err) {
    $('activity-msg').textContent = err.message;
    $('activity-msg').className = 'msg error';
  }
};

$('task-form').onsubmit = async e => {
  e.preventDefault();
  try {
    await api('POST', '/tasks', {
      subject_id: Number($('task-subject').value),
      title: $('task-title').value.trim(),
      type: $('task-type').value,
      priority: Number($('task-priority').value),
      deadline: $('task-deadline').value.replace('T', ' ') + ':00',
      estimated_hours: Number($('task-hours').value)
    });
    e.target.reset();
    $('task-priority').value = '3';
    await loadAll();
    setMessage('Task added.', 'ok');
  } catch (err) {
    setMessage(err.message, 'error');
  }
};

$('goal-form').onsubmit = async e => {
  e.preventDefault();
  try {
    await api('POST', '/goals', {
      subject_id: Number($('goal-subject').value),
      goal_type: $('goal-type').value,
      target_hours: Number($('goal-hours').value),
      start_date: $('goal-start').value,
      end_date: $('goal-end').value
    });
    e.target.reset();
    await loadAll();
    setMessage('Goal added.', 'ok');
  } catch (err) {
    setMessage(err.message, 'error');
  }
};

$('toggle-copy-btn').onclick = () => {
  const section = $('copy-day-section');
  const opening = section.classList.contains('hidden');
  section.classList.toggle('hidden');
  $('toggle-copy-btn').textContent = opening
    ? '▲ Hide copy tool'
    : "📋 Copy a day's slots to other days";
};

$('copy-day-btn').onclick = async () => {
  const source = $('copy-source-day').value;
  const targets = [...document.querySelectorAll('#copy-day-checkboxes input:checked')]
    .map(cb => cb.value)
    .filter(day => day !== source);

  if (!targets.length) {
    $('copy-msg').textContent = 'Select at least one target day.';
    $('copy-msg').className = 'msg error';
    return;
  }

  const sourceSlots = state.classes.filter(c => c.day_of_week === source);
  if (!sourceSlots.length) {
    $('copy-msg').textContent = `No slots on ${source}.`;
    $('copy-msg').className = 'msg error';
    return;
  }

  $('copy-msg').textContent = 'Copying…';
  $('copy-msg').className = 'msg';

  try {
    const requests = [];
    for (const day of targets) {
      for (const slot of sourceSlots) {
        requests.push(api('POST', '/class-schedule', {
          subject_id: slot.subject_id,
          day_of_week: day,
          start_time: slot.start_time,
          end_time: slot.end_time
        }));
      }
    }
    await Promise.all(requests);
    $('copy-msg').textContent = `Copied ${sourceSlots.length} slot(s) to ${targets.length} day(s).`;
    $('copy-msg').className = 'msg ok';
    document.querySelectorAll('#copy-day-checkboxes input').forEach(cb => cb.checked = false);
    await loadAll();
  } catch (err) {
    $('copy-msg').textContent = err.message;
    $('copy-msg').className = 'msg error';
  }
};

document.body.addEventListener('click', async e => {
  const deleteBtn = e.target.closest('.del-btn');
  if (deleteBtn) {
    const type = deleteBtn.dataset.type;
    const id = deleteBtn.dataset.id;
    const messages = {
  subject: 'Delete subject? This may also remove related classes and tasks.',
  class: 'Delete this class slot?',
  activity: 'Delete this activity?',
  task: 'Delete this task and its scheduled study slots?',
  goal: 'Delete this goal?'
};

    if (!confirm(messages[type] || 'Delete this item?')) return;

const endpoints = {
  subject: '/subjects',
  class: '/class-schedule',
  activity: '/daily-activities',
  task: '/tasks',
  goal: '/goals'
};

    try {
      await api('DELETE', `${endpoints[type]}/${id}`);
      await loadAll();
      setMessage('Item deleted.', 'ok');
    } catch (err) {
      setMessage(err.message, 'error');
    }
    return;
  }

  const completeBtn = e.target.closest('[data-complete-id]');
  if (completeBtn && !completeBtn.disabled) {
    const id = completeBtn.dataset.completeId;
    completeBtn.disabled = true;

    try {
      await api('PUT', `/schedule/${id}/complete`);
      startConfetti(35);
      await loadAll();
      setMessage('Study session completed. Great work! 🎉', 'ok');
    } catch (err) {
      completeBtn.disabled = false;
      setMessage(err.message, 'error');
    }
  }
});

/* Smooth active navigation */
const navItems = [...document.querySelectorAll('.nav-item')];
navItems.forEach(item => {
  item.addEventListener('click', () => {
    navItems.forEach(n => n.classList.remove('active'));
    item.classList.add('active');
  });
});

$('plan-modal-close').onclick = closeGenerationModal;
$('plan-modal').addEventListener('click', e => {
  if (e.target.classList.contains('plan-modal-backdrop')) {
    // Prevent accidentally closing while generation is running.
    if (!$('generation-result').classList.contains('hidden')) closeGenerationModal();
  }
});

document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && !$('generation-result').classList.contains('hidden')) {
    closeGenerationModal();
  }
});

async function startDashboard() {
    if (!getToken()) {
        window.location.replace('index.html');
        return;
    }

    try {
        // Verify the token using a protected API endpoint.
        await api('GET', '/subjects');

        // Reveal the dashboard only after verification succeeds.
        document.body.classList.remove('auth-checking');

        renderGreeting();
        await loadAll();
    } catch (err) {
        // Do not reveal the dashboard if verification fails.
        logout();
    }
}

startDashboard();

$('prev-week-btn').onclick = () => {
  calendarWeekOffset--;
  renderWeeklyBoard();
};

$('next-week-btn').onclick = () => {
  calendarWeekOffset++;
  renderWeeklyBoard();
};

$('this-week-btn').onclick = () => {
  calendarWeekOffset = 0;
  renderWeeklyBoard();
};

setInterval(() => {
  renderNowChip();
  renderTodayPlan();
}, 60000);
