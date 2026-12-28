const pool = require('../db');

// ============================================================
// StudyFlow V9.2 Scheduler
// ============================================================
// V9.2 regeneration rules:
//
// 1. Completed study sessions are ALWAYS preserved.
// 2. Old unfinished/generated study sessions are deleted before
//    creating a new plan.
// 3. Completed sessions are treated as occupied calendar time.
// 4. Completed hours are deducted from the corresponding task.
// 5. Completed sessions also count toward daily study limits.
// 6. Newly generated sessions cannot overlap completed sessions.
// 7. Repeated plan generation does NOT multiply sessions.
// ============================================================


// ------------------------------------------------------------
// Scheduler configuration
// ------------------------------------------------------------

const DAY_START = '07:00:00';
const DAY_END = '23:45:00';

const MAX_SESSION_HOURS = 1.5;
const MIN_SESSION_MINUTES = 30;

const MAX_DAILY_STUDY_HOURS = 6;
const MAX_DAILY_SUBJECT_HOURS = 4;

const PLANNING_WINDOW_DAYS = 14;

const SLOT_GRANULARITY_MINUTES = 15;


// ------------------------------------------------------------
// Time helpers
// ------------------------------------------------------------

function timeToMinutes(timeStr) {
  const [h, m, s] = String(timeStr).split(':').map(Number);

  return (
    h * 60 +
    m +
    (s ? s / 60 : 0)
  );
}


function minutesToTime(mins) {
  const rounded =
    Math.round(mins / SLOT_GRANULARITY_MINUTES) *
    SLOT_GRANULARITY_MINUTES;

  const h = Math.floor(rounded / 60);
  const m = rounded % 60;

  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:00`;
}


function getDayName(date) {
  return [
    'Sun',
    'Mon',
    'Tue',
    'Wed',
    'Thu',
    'Fri',
    'Sat'
  ][date.getDay()];
}


function formatDate(date) {
  const y = date.getFullYear();

  const m = String(date.getMonth() + 1).padStart(2, '0');

  const d = String(date.getDate()).padStart(2, '0');

  return `${y}-${m}-${d}`;
}


function startOfDay(date) {
  const d = new Date(date);

  d.setHours(0, 0, 0, 0);

  return d;
}


function sameDate(a, b) {
  return formatDate(a) === formatDate(b);
}


function roundUpToQuarter(mins) {
  return (
    Math.ceil(mins / SLOT_GRANULARITY_MINUTES) *
    SLOT_GRANULARITY_MINUTES
  );
}


// ------------------------------------------------------------
// Interval helper
// ------------------------------------------------------------

function subtractBusy(
  freeIntervals,
  busyStart,
  busyEnd
) {
  const result = [];

  for (const [start, end] of freeIntervals) {

    // No overlap
    if (
      busyEnd <= start ||
      busyStart >= end
    ) {
      result.push([start, end]);
      continue;
    }

    // Space before busy interval
    if (busyStart > start) {
      result.push([
        start,
        busyStart
      ]);
    }

    // Space after busy interval
    if (busyEnd < end) {
      result.push([
        busyEnd,
        end
      ]);
    }
  }

  return result;
}


// ------------------------------------------------------------
// Deadline / priority calculations
// ------------------------------------------------------------

function deadlineHoursLeft(task, now) {
  const deadline = new Date(task.deadline);

  return (
    (deadline - now) /
    (1000 * 60 * 60)
  );
}


function urgencyScore(task, now) {
  const hoursLeft =
    deadlineHoursLeft(task, now);

  if (hoursLeft <= 0) return 100;
  if (hoursLeft <= 12) return 95;
  if (hoursLeft <= 24) return 90;
  if (hoursLeft <= 48) return 80;
  if (hoursLeft <= 72) return 70;
  if (hoursLeft <= 168) return 55;
  if (hoursLeft <= 336) return 35;

  return 20;
}

function baseTaskScore(
  task,
  now,
  goalInfo
) {

  const urgency =
    urgencyScore(task, now);

  const priority =
    Math.max(
      1,
      Math.min(
        5,
        Number(task.priority || 3)
      )
    );

  const difficulty =
    Math.max(
      1,
      Math.min(
        5,
        Number(task.difficulty || 3)
      )
    );

  const confidence =
    Math.max(
      1,
      Math.min(
        5,
        Number(task.confidence || 3)
      )
    );


  // Deadline is the strongest factor.
  // Then explicit priority.
  // Difficulty and low confidence increase importance.

  let score =
    urgency * 0.55 +
    priority * 7 +
    difficulty * 3 +
    (6 - confidence) * 4;


  // Goal-based priority

  if (goalInfo) {

    const target =
      Number(
        goalInfo.target_hours || 0
      );

    const completed =
      Number(
        goalInfo.hours_completed || 0
      );

    const remainingGoal =
      Math.max(
        0,
        target - completed
      );

    const end =
      new Date(
        goalInfo.end_date
      );

    const daysRemaining =
      Math.max(
        1,
        Math.ceil(
          (end - now) /
          86400000
        )
      );

    const dailyNeed =
      remainingGoal /
      daysRemaining;

    score += Math.min(
      12,
      dailyNeed * 3
    );
  }

  return score;
}


// ------------------------------------------------------------
// Check whether a task can be scheduled on a date
// ------------------------------------------------------------

function taskFitsDay(
  task,
  date,
  now
) {

  const deadline =
    new Date(task.deadline);

  // Date must not be after deadline date.
  if (
    startOfDay(date) >
    startOfDay(deadline)
  ) {
    return false;
  }


  // On deadline day, only schedule before
  // the actual deadline time.

  if (
    sameDate(date, deadline) &&
    deadline <= now
  ) {
    return false;
  }

  return true;
}


// ------------------------------------------------------------
// Choose the best task for the current slot
// ------------------------------------------------------------

function chooseTask(
  tasks,
  date,
  now,
  scheduledTodayBySubject,
  scheduledTodayTotal
) {

  const candidates =
  tasks.filter(task => {

    const subjectHours =
      scheduledTodayBySubject.get(
        task.subject_id
      ) || 0;

    if (
      task._blockedToday
    ) {
      return false;
    }

    if (
      task.remaining_hours <=
      0.01
    ) {
      return false;
    }

    if (
      !taskFitsDay(
        task,
        date,
        now
      )
    ) {
      return false;
    }

    return (
      subjectHours <
      MAX_DAILY_SUBJECT_HOURS -
      0.01
    );
  });


  if (!candidates.length) {
    return null;
  }


  const ranked =
    candidates.map(task => {

      const subjectHours =
        scheduledTodayBySubject.get(
          task.subject_id
        ) || 0;

      const todayHours =
        scheduledTodayTotal;


      const score =
        baseTaskScore(
          task,
          now,
          task.goalInfo
        )
        - subjectHours * 9
        - todayHours * 2;


      return {
        task,
        score,
        subjectHours
      };
    });


  ranked.sort((a, b) => {

    if (b.score !== a.score) {
      return b.score - a.score;
    }

    if (
      a.subjectHours !==
      b.subjectHours
    ) {
      return (
        a.subjectHours -
        b.subjectHours
      );
    }

    return (
      new Date(a.task.deadline) -
      new Date(b.task.deadline)
    );
  });


  return ranked[0].task;
}


// ------------------------------------------------------------
// Get available time for a particular day
// ------------------------------------------------------------
//
// Fixed classes + completed study sessions are both treated
// as busy time.
// ------------------------------------------------------------

function getDayFreeIntervals(
  date,
  now,
  classSlots,
  completedSlots,
  dailyActivities
) {

  let start =
    timeToMinutes(DAY_START);

  const end =
    timeToMinutes(DAY_END);


  // For today, never schedule in the past.

  if (sameDate(date, now)) {

    const current =
      roundUpToQuarter(
        now.getHours() * 60 +
        now.getMinutes()
      );

    start =
      Math.max(
        start,
        current
      );
  }


  if (start >= end) {
    return [];
  }


  let free = [
    [start, end]
  ];


  // ----------------------------------------------------------
  // Remove fixed classes
  // ----------------------------------------------------------

  const dayName =
    getDayName(date);


  const todaysClasses =
    classSlots.filter(
      c =>
        c.day_of_week ===
        dayName
    );


  for (
    const cls of todaysClasses
  ) {

    const classStart =
      timeToMinutes(
        cls.start_time
      );

    const classEnd =
      timeToMinutes(
        cls.end_time
      );


    if (
      classEnd >
      classStart
    ) {

      free =
        subtractBusy(
          free,
          classStart,
          classEnd
        );
    }
  }

  // ----------------------------------------------------------
// Remove daily personal activities
// ----------------------------------------------------------

const todaysActivities =
  dailyActivities.filter(
    activity =>
      activity.day_of_week === 'Every Day' ||
      activity.day_of_week === dayName
  );

for (
  const activity of todaysActivities
) {

  const activityStart =
    timeToMinutes(
      activity.start_time
    );

  const activityEnd =
    timeToMinutes(
      activity.end_time
    );

  if (
    activityEnd >
    activityStart
  ) {

    free =
      subtractBusy(
        free,
        activityStart,
        activityEnd
      );
  }
}


  // ----------------------------------------------------------
  // Remove completed study sessions
  // ----------------------------------------------------------

  const todaysCompleted =
    completedSlots.filter(
      slot =>
        String(slot.date)
          .substring(0, 10) ===
        formatDate(date)
    );


  for (
    const slot of todaysCompleted
  ) {

    const completedStart =
      timeToMinutes(
        slot.start_time
      );

    const completedEnd =
      timeToMinutes(
        slot.end_time
      );


    if (
      completedEnd >
      completedStart
    ) {

      free =
        subtractBusy(
          free,
          completedStart,
          completedEnd
        );
    }
  }


  return free;
}


// ============================================================
// MAIN SCHEDULER
// ============================================================

async function generateSchedule(userId) {

  const now =
    new Date();


  // ----------------------------------------------------------
  // Use a DB connection so regeneration can be transactional.
  // ----------------------------------------------------------

  const connection =
    await pool.getConnection();


  try {

    await connection.beginTransaction();


    // ========================================================
    // 1. GET COMPLETED STUDY SESSIONS
    // ========================================================
    //
    // IMPORTANT:
    // These sessions MUST survive regeneration.
    //

    const [
      completedSlots
    ] =
      await connection.query(
        `SELECT
            ss.id,
            ss.task_id,
            ss.date,
            ss.start_time,
            ss.end_time,
            TIME_TO_SEC(
              TIMEDIFF(
                ss.end_time,
                ss.start_time
              )
            ) / 3600 AS duration_hours
         FROM study_slots ss
         WHERE ss.user_id = ?
           AND ss.completed = TRUE
         ORDER BY
           ss.date,
           ss.start_time`,
        [userId]
      );


    // ========================================================
    // 2. GET ALL ACTIVE TASKS
    // ========================================================

    const [
      tasks
    ] =
      await connection.query(
        `SELECT
            t.id,
            t.subject_id,
            t.title,
            t.type,
            t.deadline,
            t.estimated_hours,
            t.priority,
            s.difficulty,
            s.confidence,
            s.name AS subject_name
         FROM tasks t
         JOIN subjects s
           ON t.subject_id = s.id
         WHERE t.user_id = ?
           AND t.status != 'done'
           AND t.deadline >= ?
         ORDER BY
           t.deadline ASC`,
        [
          userId,
          now
        ]
      );


    // ========================================================
    // 3. IMPORTANT V9.2 CLEANUP
    // ========================================================
    //
    // Delete ONLY unfinished study sessions.
    //
    // Completed sessions remain untouched.
    //
    // This is the main fix for:
    //
    // 8 sessions
    //       ↓ regenerate
    // 16 sessions ❌
    //
    // Instead:
    //
    // 8 sessions
    // 2 completed + 6 unfinished
    //       ↓ regenerate
    // 2 completed + fresh sessions ✅
    // ========================================================

    await connection.query(
      `DELETE FROM study_slots
       WHERE user_id = ?
         AND completed = FALSE`,
      [userId]
    );


    // --------------------------------------------------------
    // If there are no active tasks, cleanup is still valid.
    // --------------------------------------------------------

    if (!tasks.length) {

      await connection.commit();

      return {
        slots: [],
        warnings: []
      };
    }


    // ========================================================
    // 4. FIXED CLASS SCHEDULE
    // ========================================================

    const [
      classSlots
    ] =
      await connection.query(
        `SELECT
            day_of_week,
            start_time,
            end_time
         FROM class_schedule
         WHERE user_id = ?`,
        [userId]
      );

      // ========================================================
// 4B. DAILY ACTIVITIES
// ========================================================

const [
  dailyActivities
] =
  await connection.query(
    `SELECT
        name,
        day_of_week,
        start_time,
        end_time
     FROM daily_activities
     WHERE user_id = ?`,
    [userId]
  );


    // ========================================================
    // 5. GOALS
    // ========================================================

    const [
      goals
    ] =
      await connection.query(
        `SELECT
            subject_id,
            target_hours,
            hours_completed,
            end_date
         FROM goals
         WHERE user_id = ?
           AND end_date >= ?`,
        [
          userId,
          formatDate(now)
        ]
      );


    const goalsBySubject =
      new Map();


    for (
      const goal of goals
    ) {

      const existing =
        goalsBySubject.get(
          goal.subject_id
        );


      if (
        !existing ||
        new Date(goal.end_date) <
        new Date(existing.end_date)
      ) {

        goalsBySubject.set(
          goal.subject_id,
          goal
        );
      }
    }


    // ========================================================
    // 6. CALCULATE COMPLETED HOURS PER TASK
    // ========================================================

    const completedHoursByTask =
      new Map();


    const completedHoursByDate =
      new Map();


    const completedHoursBySubject =
      new Map();


    for (
      const slot of completedSlots
    ) {

      const hours =
        Number(
          slot.duration_hours || 0
        );


      // ------------------------------------------------------
      // Per-task completed hours
      // ------------------------------------------------------

      completedHoursByTask.set(
        slot.task_id,
        (
          completedHoursByTask.get(
            slot.task_id
          ) || 0
        ) + hours
      );


      // ------------------------------------------------------
      // Per-date completed hours
      // ------------------------------------------------------

      const dateKey =
        String(slot.date)
          .substring(0, 10);


      completedHoursByDate.set(
        dateKey,
        (
          completedHoursByDate.get(
            dateKey
          ) || 0
        ) + hours
      );
    }


    // ========================================================
    // 7. INITIALIZE REMAINING TASK WORK
    // ========================================================

    for (
      const task of tasks
    ) {

      const estimatedHours =
        Math.max(
          0,
          Number(
            task.estimated_hours || 0
          )
        );


      const alreadyCompleted =
        completedHoursByTask.get(
          task.id
        ) || 0;


      // ------------------------------------------------------
      // IMPORTANT:
      //
      // If a task was estimated for 3 hours and 1 hour was
      // already completed, only 2 hours should be scheduled.
      // ------------------------------------------------------

      task.remaining_hours =
        Math.max(
          0,
          estimatedHours -
          alreadyCompleted
        );


      task.goalInfo =
        goalsBySubject.get(
          task.subject_id
        ) || null;


      task.base_score =
        baseTaskScore(
          task,
          now,
          task.goalInfo
        );
    }


    // ========================================================
    // 8. PLANNING WINDOW
    // ========================================================

    const windowEnd =
      new Date(now);


    windowEnd.setHours(
      23,
      59,
      59,
      999
    );


    windowEnd.setDate(
      windowEnd.getDate() +
      PLANNING_WINDOW_DAYS
    );


    // ========================================================
    // 9. CREATE FREE-TIME MAP
    // ========================================================

    const freeMap =
      new Map();


    const cursor =
      startOfDay(now);


    while (
      cursor <= windowEnd
    ) {

      const date =
        new Date(cursor);


freeMap.set(
  formatDate(date),
  getDayFreeIntervals(
    date,
    now,
    classSlots,
    completedSlots,
    dailyActivities
  )
);


      cursor.setDate(
        cursor.getDate() + 1
      );
    }


    // ========================================================
    // 10. GENERATE NEW STUDY SESSIONS
    // ========================================================

    const generatedSlots =
      [];


    const scheduledHoursByTask =
      new Map();


    const scheduledHoursBySubject =
      new Map();


    const warnings =
      [];


    // --------------------------------------------------------
    // Plan day by day
    // --------------------------------------------------------

    for (
      const [
        dateStr,
        initialIntervals
      ] of freeMap.entries()
    ) {

      let intervals =
        initialIntervals.map(
          pair => [...pair]
        );


      // ------------------------------------------------------
      // Completed hours already consumed on this day.
      //
      // This prevents regeneration from exceeding the daily
      // study limit because completed sessions are preserved.
      // ------------------------------------------------------

      let scheduledTodayTotal =
        completedHoursByDate.get(
          dateStr
        ) || 0;


      // ------------------------------------------------------
      // Calculate completed subject hours for this day.
      //
      // We need this so the subject daily limit remains valid.
      // ------------------------------------------------------

      const scheduledTodayBySubject =
        new Map();
      const scheduledTodayByTask =
        new Map();


      for (
        const slot of completedSlots
      ) {

        const slotDate =
          String(slot.date)
            .substring(0, 10);


        if (
          slotDate !== dateStr
        ) {
          continue;
        }


        // Get subject through the task list.
        //
        // The task itself may not be active anymore, so this
        // is only used when matching an active task.

        const matchingTask =
          tasks.find(
            task =>
              task.id ===
              slot.task_id
          );


        if (!matchingTask) {
          continue;
        }


        const hours =
          Number(
            slot.duration_hours || 0
          );


        scheduledTodayBySubject.set(
          matchingTask.subject_id,
          (
            scheduledTodayBySubject.get(
              matchingTask.subject_id
            ) || 0
          ) + hours
        );
        scheduledTodayByTask.set(
  matchingTask.id,
  (
    scheduledTodayByTask.get(
      matchingTask.id
    ) || 0
  ) + hours
);
      }


      // ------------------------------------------------------
      // Do not allow more study if today's already completed
      // study time has reached the daily limit.
      // ------------------------------------------------------

      if (
        scheduledTodayTotal >=
        MAX_DAILY_STUDY_HOURS - 0.01
      ) {

        tasks.forEach(
          task => {
            delete task._blockedToday;
          }
        );

        continue;
      }


      // ======================================================
      // Fill today's free intervals
      // ======================================================

      while (
        scheduledTodayTotal <
        MAX_DAILY_STUDY_HOURS - 0.01
      ) {

        const task =
          chooseTask(
            tasks,
            new Date(
              `${dateStr}T00:00:00`
            ),
            now,
            scheduledTodayBySubject,
            scheduledTodayTotal
          );


        if (!task) {
          break;
        }


        const subjectToday =
          scheduledTodayBySubject.get(
            task.subject_id
          ) || 0;


        let placed =
          false;


        // ----------------------------------------------------
        // Search every free interval
        // ----------------------------------------------------

        for (
          let i = 0;
          i < intervals.length;
          i++
        ) {

          let [
            start,
            end
          ] = intervals[i];


          if (
            end - start <
            MIN_SESSION_MINUTES
          ) {
            continue;
          }


          // --------------------------------------------------
          // On deadline day, never schedule after deadline.
          // --------------------------------------------------

          const deadline =
            new Date(
              task.deadline
            );


          if (
            sameDate(
              new Date(
                `${dateStr}T00:00:00`
              ),
              deadline
            )
          ) {

            end =
              Math.min(
                end,
                deadline.getHours() * 60 +
                deadline.getMinutes()
              );
          }


          if (
            end - start <
            MIN_SESSION_MINUTES
          ) {
            continue;
          }


          // --------------------------------------------------
          // Remaining limits
          // --------------------------------------------------

          const remainingDaily =
            MAX_DAILY_STUDY_HOURS -
            scheduledTodayTotal;


          const remainingSubject =
  MAX_DAILY_SUBJECT_HOURS -
  subjectToday;


const allocMinutes =
  Math.min(
    end - start,
    MAX_SESSION_HOURS * 60,
    task.remaining_hours * 60,
    remainingDaily * 60,
    remainingSubject * 60
  );


          const usableMinutes =
            Math.floor(
              allocMinutes /
              SLOT_GRANULARITY_MINUTES
            ) *
            SLOT_GRANULARITY_MINUTES;


          if (
            usableMinutes <
            MIN_SESSION_MINUTES
          ) {
            continue;
          }


          // --------------------------------------------------
          // Create new study slot
          // --------------------------------------------------

          const slotEnd =
            start +
            usableMinutes;


          generatedSlots.push({
            user_id: userId,
            task_id: task.id,
            date: dateStr,
            start_time:
              minutesToTime(start),
            end_time:
              minutesToTime(slotEnd)
          });


          // --------------------------------------------------
          // Update remaining task workload
          // --------------------------------------------------

          task.remaining_hours =
            Math.max(
              0,
              task.remaining_hours -
              usableMinutes / 60
            );


          // --------------------------------------------------
          // Update today's totals
          // --------------------------------------------------

          scheduledTodayTotal +=
            usableMinutes / 60;


          scheduledTodayBySubject.set(
            task.subject_id,
            (
              scheduledTodayBySubject.get(
                task.subject_id
              ) || 0
            ) +
            usableMinutes / 60
          );
          scheduledTodayByTask.set(
  task.id,
  (
    scheduledTodayByTask.get(
      task.id
    ) || 0
  ) +
  usableMinutes / 60
);



          // --------------------------------------------------
          // Global tracking
          // --------------------------------------------------

          scheduledHoursByTask.set(
            task.id,
            (
              scheduledHoursByTask.get(
                task.id
              ) || 0
            ) +
            usableMinutes / 60
          );


          scheduledHoursBySubject.set(
            task.subject_id,
            (
              scheduledHoursBySubject.get(
                task.subject_id
              ) || 0
            ) +
            usableMinutes / 60
          );


          // --------------------------------------------------
          // Remove used portion of interval
          // --------------------------------------------------

          if (
            slotEnd >= end
          ) {

            intervals.splice(
              i,
              1
            );

          } else {

            intervals[i] = [
              slotEnd,
              end
            ];
          }


          placed =
            true;


          break;
        }


        // ====================================================
        // Couldn't place this task today
        // ====================================================

        if (!placed) {

          // Block only for the current day.

          task._blockedToday =
            true;


          const currentDate =
            new Date(
              `${dateStr}T00:00:00`
            );


          const hasAlternative =
            tasks.some(
              t => {

                if (
                  t._blockedToday
                ) {
                  return false;
                }


                if (
                  t.remaining_hours <=
                  0.01
                ) {
                  return false;
                }


                if (
                  !taskFitsDay(
                    t,
                    currentDate,
                    now
                  )
                ) {
                  return false;
                }


                const subjectHours =
                  scheduledTodayBySubject.get(
                    t.subject_id
                  ) || 0;


                return (
                  subjectHours <
                  MAX_DAILY_SUBJECT_HOURS -
                  0.01
                );
              }
            );


          if (!hasAlternative) {
            break;
          }
        }
      }


      // ------------------------------------------------------
      // Reset day-specific blocked flags
      // ------------------------------------------------------

      tasks.forEach(
        task => {
          delete task._blockedToday;
        }
      );
    }


    // ========================================================
    // 11. INSERT ONLY THE NEWLY GENERATED SESSIONS
    // ========================================================

    if (
      generatedSlots.length
    ) {

      const values =
        generatedSlots.map(
          slot => [
            slot.user_id,
            slot.task_id,
            slot.date,
            slot.start_time,
            slot.end_time
          ]
        );


      await connection.query(
        `INSERT INTO study_slots
          (
            user_id,
            task_id,
            date,
            start_time,
            end_time
          )
         VALUES ?`,
        [values]
      );
    }


    // ========================================================
    // 12. WARNINGS
    // ========================================================

    for (
      const task of tasks
    ) {

      if (
        task.remaining_hours >
        0.01
      ) {

        warnings.push({

          taskId:
            task.id,

          subject:
            task.subject_name,

          title:
            task.title,

          remainingHours:
            Number(
              task.remaining_hours
                .toFixed(2)
            ),

          message:
            `${task.title} could not be fully scheduled before its deadline.`
        });
      }
    }


    // ========================================================
    // 13. COMMIT EVERYTHING
    // ========================================================

    await connection.commit();


    // ========================================================
    // 14. RETURN RESULT
    // ========================================================

    return {
      slots: generatedSlots,
      warnings
    };


  } catch (err) {

    // --------------------------------------------------------
    // Something went wrong.
    // Restore the database to its previous state.
    // --------------------------------------------------------

    await connection.rollback();

    throw err;


  } finally {

    connection.release();
  }
}


// ------------------------------------------------------------
// Export
// ------------------------------------------------------------

module.exports = {
  generateSchedule
};