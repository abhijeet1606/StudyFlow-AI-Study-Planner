import { api, getUser, getToken, logout } from './api.js';

// Guard: kick back to login if no token
if (!getToken()) location.href = 'index.html';

document.getElementById('who').textContent = getUser()?.name || '';
document.getElementById('logout-btn').onclick = logout;

let subjects = [];

// ---------- SUBJECTS ----------
async function loadSubjects() {
  subjects = await api('GET', '/subjects');
  renderSubjectsList();
  populateSubjectDropdowns();
}

function renderSubjectsList() {
  const el = document.getElementById('subjects-list');
  if (subjects.length === 0) {
    el.innerHTML = '<p style="color:#8b93a1;font-size:13px;">No subjects yet.</p>';
    return;
  }
  el.innerHTML = subjects.map(s => `
    <div class="item-row">
      <span class="left">${s.name} <span class="meta">Diff ${s.difficulty} · Conf ${s.confidence}</span></span>
      <button class="del-btn" data-type="subject" data-id="${s.id}" title="Delete subject (also removes its class slots and tasks)">✕</button>
    </div>
  `).join('');
}

function populateSubjectDropdowns() {
  const opts = subjects.map(s => `<option value="${s.id}">${s.name}</option>`).join('');
  ['class-subject', 'task-subject', 'goal-subject'].forEach(id => {
    document.getElementById(id).innerHTML = opts || '<option value="">Add a subject first</option>';
  });
}

document.getElementById('subject-form').onsubmit = async (e) => {
  e.preventDefault();
  await api('POST', '/subjects', {
    name: document.getElementById('subject-name').value,
    difficulty: Number(document.getElementById('subject-difficulty').value),
    confidence: Number(document.getElementById('subject-confidence').value)
  });
  e.target.reset();
  loadSubjects();
};

// ---------- CLASS SCHEDULE ----------
async function loadClasses() {
  const classes = await api('GET', '/class-schedule');
  const el = document.getElementById('classes-list');

  // Show copy section only if there are slots to copy
  const copySection = document.getElementById('copy-day-section');
  const toggleBtn = document.getElementById('toggle-copy-btn');

  if (classes.length === 0) {
    el.innerHTML = '<p style="color:#8b93a1;font-size:13px;">No class slots yet.</p>';
    toggleBtn.classList.add('hidden');
    copySection.classList.add('hidden');
    return;
  }

  toggleBtn.classList.remove('hidden');

  el.innerHTML = classes.map(c => `
    <div class="item-row">
      <span class="left">
        ${c.subject_name} — ${c.day_of_week}
        <span class="meta">${c.start_time.slice(0,5)}-${c.end_time.slice(0,5)}</span>
      </span>
      <button class="del-btn" data-type="class" data-id="${c.id}" title="Delete class slot">✕</button>
    </div>
  `).join('');

  // Store classes in a variable for the copy feature to use
  window._classSlots = classes;
}

document.getElementById('class-form').onsubmit = async (e) => {
  e.preventDefault();
  await api('POST', '/class-schedule', {
    subject_id: Number(document.getElementById('class-subject').value),
    day_of_week: document.getElementById('class-day').value,
    start_time: document.getElementById('class-start').value + ':00',
    end_time: document.getElementById('class-end').value + ':00'
  });
  e.target.reset();
  loadClasses();
};

// Toggle the copy section open/closed
document.getElementById('toggle-copy-btn').addEventListener('click', () => {
  const section = document.getElementById('copy-day-section');
  const btn = document.getElementById('toggle-copy-btn');
  const isHidden = section.classList.contains('hidden');
  section.classList.toggle('hidden');
  btn.textContent = isHidden ? '▲ Hide copy tool' : '📋 Copy a day\'s slots to other days';
});

// Copy slots from one day to selected days
document.getElementById('copy-day-btn').addEventListener('click', async () => {
  const sourceDay = document.getElementById('copy-source-day').value;
  const targetDays = [...document.querySelectorAll('#copy-day-checkboxes input:checked')]
    .map(cb => cb.value)
    .filter(d => d !== sourceDay); // don't copy to same day

  const msgEl = document.getElementById('copy-msg');

  if (targetDays.length === 0) {
    msgEl.textContent = 'Select at least one target day (different from source).';
    msgEl.className = 'msg error';
    return;
  }

  // Get slots from source day
  const sourceSlots = (window._classSlots || []).filter(c => c.day_of_week === sourceDay);

  if (sourceSlots.length === 0) {
    msgEl.textContent = `No slots found on ${sourceDay} to copy.`;
    msgEl.className = 'msg error';
    return;
  }

  msgEl.textContent = 'Copying...';
  msgEl.className = 'msg';

  try {
    // Post each slot for each target day
    const promises = [];
    for (const day of targetDays) {
      for (const slot of sourceSlots) {
        promises.push(api('POST', '/class-schedule', {
          subject_id: slot.subject_id,
          day_of_week: day,
          start_time: slot.start_time,
          end_time: slot.end_time
        }));
      }
    }
    await Promise.all(promises);

    const count = sourceSlots.length * targetDays.length;
    msgEl.textContent = `Done — copied ${sourceSlots.length} slot(s) to ${targetDays.length} day(s). (${count} total added)`;
    msgEl.className = 'msg ok';

    // Uncheck all target days after copy
    document.querySelectorAll('#copy-day-checkboxes input').forEach(cb => cb.checked = false);

    loadClasses();
  } catch (err) {
    msgEl.textContent = err.message;
    msgEl.className = 'msg error';
  }
});

// ---------- TASKS ----------
async function loadTasks() {
  const tasks = await api('GET', '/tasks');
  const el = document.getElementById('tasks-list');
  if (tasks.length === 0) {
    el.innerHTML = '<p style="color:#8b93a1;font-size:13px;">No tasks yet.</p>';
    return;
  }
  el.innerHTML = tasks.map(t => `
    <div class="item-row">
      <span class="left">${t.title} <span class="pill ${t.type}">${t.type}</span> <span class="meta">${t.deadline.slice(0,10)}</span></span>
      <button class="del-btn" data-type="task" data-id="${t.id}" title="Delete task">✕</button>
    </div>
  `).join('');
}

document.getElementById('task-form').onsubmit = async (e) => {
  e.preventDefault();
  await api('POST', '/tasks', {
    subject_id: Number(document.getElementById('task-subject').value),
    title: document.getElementById('task-title').value,
    type: document.getElementById('task-type').value,
    deadline: document.getElementById('task-deadline').value.replace('T', ' ') + ':00',
    estimated_hours: Number(document.getElementById('task-hours').value)
  });
  e.target.reset();
  loadTasks();
};

// ---------- GOALS ----------
async function loadGoals() {
  const goals = await api('GET', '/goals');
  const el = document.getElementById('goals-list');
  if (goals.length === 0) {
    el.innerHTML = '<p style="color:#8b93a1;font-size:13px;">No goals yet.</p>';
    return;
  }
  el.innerHTML = goals.map(g => `
    <div class="item-row">
      <span class="left">${g.subject_name} (${g.goal_type}) <span class="meta">${g.hours_completed}/${g.target_hours}h</span></span>
      <button class="del-btn" data-type="goal" data-id="${g.id}" title="Delete goal">✕</button>
    </div>
  `).join('');
}

document.getElementById('goal-form').onsubmit = async (e) => {
  e.preventDefault();
  await api('POST', '/goals', {
    subject_id: Number(document.getElementById('goal-subject').value),
    goal_type: document.getElementById('goal-type').value,
    target_hours: Number(document.getElementById('goal-hours').value),
    start_date: document.getElementById('goal-start').value,
    end_date: document.getElementById('goal-end').value
  });
  e.target.reset();
  loadGoals();
};

// ---------- DELETE HANDLER (event delegation — works for all lists) ----------
const endpointFor = {
  subject: '/subjects',
  class: '/class-schedule',
  task: '/tasks',
  goal: '/goals'
};

const confirmMsg = {
  subject: 'Delete this subject? This also removes its linked class slots and tasks.',
  class: 'Delete this class slot?',
  task: 'Delete this task? This also removes its scheduled study slots.',
  goal: 'Delete this goal?'
};

document.body.addEventListener('click', async (e) => {
  const btn = e.target.closest('.del-btn');
  if (!btn) return;

  const type = btn.dataset.type;
  const id = btn.dataset.id;

  if (!confirm(confirmMsg[type])) return;

  try {
    await api('DELETE', `${endpointFor[type]}/${id}`);
    // Refresh everything relevant since deletes can cascade across tables
    await Promise.all([loadSubjects(), loadClasses(), loadTasks(), loadGoals(), loadSchedule()]);
  } catch (err) {
    alert(err.message);
  }
});

// ---------- SCHEDULE (generate + view) ----------
document.getElementById('generate-btn').onclick = async () => {
  const msg = document.getElementById('generate-msg');
  msg.textContent = 'Generating...';
  msg.className = 'msg';
  try {
    const result = await api('POST', '/schedule/generate');
    msg.textContent = `Done — ${result.slotCount} study sessions scheduled.`;
    msg.className = 'msg ok';
    loadSchedule();
  } catch (err) {
    msg.textContent = err.message;
    msg.className = 'msg error';
  }
};

async function loadSchedule() {
  const slots = await api('GET', '/schedule');
  const body = document.getElementById('schedule-body');
  if (slots.length === 0) {
    body.innerHTML = '<tr><td colspan="6" style="color:#8b93a1;">No timetable generated yet.</td></tr>';
    return;
  }
  body.innerHTML = slots.map(s => `
    <tr class="${s.completed ? 'done' : ''}">
      <td>${s.date}</td>
      <td>${s.start_time.slice(0,5)}-${s.end_time.slice(0,5)}</td>
      <td>${s.subject_name}</td>
      <td>${s.title}</td>
      <td><span class="pill ${s.type}">${s.type}</span></td>
      <td><input type="checkbox" ${s.completed ? 'checked' : ''} data-id="${s.id}" class="complete-check" /></td>
    </tr>
  `).join('');

  document.querySelectorAll('.complete-check').forEach(cb => {
    cb.onchange = async () => {
      if (cb.checked) {
        await api('PUT', `/schedule/${cb.dataset.id}/complete`);
        loadSchedule();
        loadGoals();
      }
    };
  });
}

// ---------- INIT ----------
loadSubjects();
loadClasses();
loadTasks();
loadGoals();
loadSchedule();