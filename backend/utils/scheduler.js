const pool = require('../db');

// ===== CONFIG =====
const DAY_START = '08:00:00';   // study day begins
const DAY_END = '22:00:00';     // study day ends
const MAX_SESSION_HOURS = 2;    // longest single study block
const MIN_SESSION_MINUTES = 15; // ignore leftover slots smaller than this
const PLANNING_WINDOW_DAYS = 14; // don't plan further than 2 weeks ahead

// ===== TIME HELPERS =====
function timeToMinutes(timeStr) {
  const [h, m, s] = timeStr.split(':').map(Number);
  return h * 60 + m + (s ? s / 60 : 0);
}

function minutesToTime(mins) {
  const h = Math.floor(mins / 60);
  const m = Math.round(mins % 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:00`;
}

function getDayName(date) {
  const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  return days[date.getDay()];
}

function formatDate(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

// Subtract a busy interval from a list of free intervals
function subtractBusy(freeIntervals, busyStart, busyEnd) {
  const result = [];
  for (const [start, end] of freeIntervals) {
    if (busyEnd <= start || busyStart >= end) {
      result.push([start, end]); // no overlap
    } else {
      if (busyStart > start) result.push([start, busyStart]);
      if (busyEnd < end) result.push([busyEnd, end]);
    }
  }
  return result;
}

// ===== PRIORITY SCORE CALCULATION =====
function calculatePriorityScore(task, now, goalBoostSubjects) {
  const deadline = new Date(task.deadline);
  const daysLeft = Math.max(0, Math.ceil((deadline - now) / (1000 * 60 * 60 * 24)));

  // Urgency: due today/tomorrow = 10, 9+ days away = 1
  const urgencyScore = Math.max(1, 10 - Math.min(daysLeft, 9));

  // Difficulty: subject.difficulty is 1-5, scale to 2-10
  const difficultyWeight = task.difficulty * 2;

  // Confidence penalty: low confidence = higher penalty, scale to 2-10
  const confidencePenalty = (6 - task.confidence) * 2;

  let priorityScore =
    urgencyScore * 0.5 +
    difficultyWeight * 0.25 +
    confidencePenalty * 0.25;

  // Goal boost: if this task's subject is behind on its weekly/daily goal, bump priority
  if (goalBoostSubjects.has(task.subject_id)) {
    priorityScore += 2;
  }

  return priorityScore;
}

// ===== MAIN SCHEDULER =====
async function generateSchedule(userId) {
  const now = new Date();

  // 1. Fetch pending/in-progress tasks with subject info
  const [tasks] = await pool.query(
    `SELECT t.id, t.subject_id, t.title, t.type, t.deadline, t.estimated_hours,
            s.difficulty, s.confidence, s.name AS subject_name
     FROM tasks t
     JOIN subjects s ON t.subject_id = s.id
     WHERE t.user_id = ? AND t.status != 'done' AND t.deadline >= ?`,
    [userId, now]
  );

  if (tasks.length === 0) {
    // Still clear old slots even if nothing to schedule
    await pool.query('DELETE FROM study_slots WHERE user_id = ?', [userId]);
    return [];
  }

  // 2. Fetch fixed class schedule
  const [classSlots] = await pool.query(
    'SELECT day_of_week, start_time, end_time FROM class_schedule WHERE user_id = ?',
    [userId]
  );

  // 3. Fetch goals, determine which subjects are behind target
  const [goals] = await pool.query(
    `SELECT subject_id, target_hours, hours_completed, end_date
     FROM goals WHERE user_id = ? AND end_date >= ?`,
    [userId, formatDate(now)]
  );
  const goalBoostSubjects = new Set(
    goals.filter(g => g.hours_completed < g.target_hours).map(g => g.subject_id)
  );

  // 4. Calculate priority score for each task
  tasks.forEach(task => {
    task.priority_score = calculatePriorityScore(task, now, goalBoostSubjects);
    task.remaining_hours = task.estimated_hours;
  });

  // 5. Sort tasks by priority score, highest first
  tasks.sort((a, b) => b.priority_score - a.priority_score);

  // 6. Determine planning window (today until furthest deadline, capped)
  const maxDeadline = tasks.reduce((max, t) => {
    const d = new Date(t.deadline);
    return d > max ? d : max;
  }, now);

  const windowEnd = new Date(now);
  windowEnd.setDate(windowEnd.getDate() + PLANNING_WINDOW_DAYS);
  const planningEnd = maxDeadline < windowEnd ? maxDeadline : windowEnd;

  // 7. Build free-time map for each day in the window
  const freeMap = {}; // { 'YYYY-MM-DD': [[startMin, endMin], ...] }
  const cursor = new Date(now);
  cursor.setHours(0, 0, 0, 0);

  while (cursor <= planningEnd) {
    const dateStr = formatDate(cursor);
    const dayName = getDayName(cursor);

    let free = [[timeToMinutes(DAY_START), timeToMinutes(DAY_END)]];

    // Subtract fixed classes for this day of week
    const todaysClasses = classSlots.filter(c => c.day_of_week === dayName);
    for (const cls of todaysClasses) {
      free = subtractBusy(free, timeToMinutes(cls.start_time), timeToMinutes(cls.end_time));
    }

    freeMap[dateStr] = free;
    cursor.setDate(cursor.getDate() + 1);
  }

  // 8. Allocate tasks into free slots
  const generatedSlots = [];

  for (const task of tasks) {
    const taskDeadline = new Date(task.deadline);
    const dayCursor = new Date(now);
    dayCursor.setHours(0, 0, 0, 0);

    while (task.remaining_hours > 0.01 && dayCursor <= taskDeadline && dayCursor <= planningEnd) {
      const dateStr = formatDate(dayCursor);
      const freeIntervals = freeMap[dateStr] || [];

      for (let i = 0; i < freeIntervals.length && task.remaining_hours > 0.01; i++) {
        const [start, end] = freeIntervals[i];
        const intervalMinutes = end - start;
        if (intervalMinutes < MIN_SESSION_MINUTES) continue;

        const allocMinutes = Math.min(
          intervalMinutes,
          MAX_SESSION_HOURS * 60,
          task.remaining_hours * 60
        );

        if (allocMinutes < MIN_SESSION_MINUTES) continue;

        const slotStart = start;
        const slotEnd = start + allocMinutes;

        generatedSlots.push({
          user_id: userId,
          task_id: task.id,
          date: dateStr,
          start_time: minutesToTime(slotStart),
          end_time: minutesToTime(slotEnd)
        });

        task.remaining_hours -= allocMinutes / 60;

        // Shrink this free interval so next task doesn't reuse it
        freeIntervals[i] = [slotEnd, end];
      }

      dayCursor.setDate(dayCursor.getDate() + 1);
    }
  }

  // 9. Wipe old slots, insert new ones
  await pool.query('DELETE FROM study_slots WHERE user_id = ?', [userId]);

  if (generatedSlots.length > 0) {
    const values = generatedSlots.map(s => [s.user_id, s.task_id, s.date, s.start_time, s.end_time]);
    await pool.query(
      'INSERT INTO study_slots (user_id, task_id, date, start_time, end_time) VALUES ?',
      [values]
    );
  }

  return generatedSlots;
}

module.exports = { generateSchedule };