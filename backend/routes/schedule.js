const express = require('express');
const pool = require('../db');
const authenticateToken = require('../middleware/auth');
const { generateSchedule } = require('../utils/scheduler');

const router = express.Router();
router.use(authenticateToken);

// POST /api/schedule/generate - runs the V9 planner and rebuilds study_slots
router.post('/generate', async (req, res) => {
  try {
    const result = await generateSchedule(req.user.id);
    res.json({
      message: 'Schedule generated successfully.',
      slotCount: result.slots.length,
      slots: result.slots,
      warnings: result.warnings
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to generate schedule.' });
  }
});

// GET /api/schedule - fetch the current saved schedule, joined with task/subject info
router.get('/', async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT ss.id, ss.date, ss.start_time, ss.end_time, ss.completed,
              t.title, t.type, t.deadline,
              s.name AS subject_name
       FROM study_slots ss
       JOIN tasks t ON ss.task_id = t.id
       JOIN subjects s ON t.subject_id = s.id
       WHERE ss.user_id = ?
       ORDER BY ss.date, ss.start_time`,
      [req.user.id]
    );
    res.json(rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch schedule.' });
  }
});

// PUT /api/schedule/:id/complete
// Mark a study slot as completed and update goal progress exactly once.

router.put('/:id/complete', async (req, res) => {
  let connection;

  try {
    connection = await pool.getConnection();
    await connection.beginTransaction();

    const [slots] = await connection.query(
      `SELECT ss.id, ss.completed, t.subject_id,
              TIME_TO_SEC(
                TIMEDIFF(ss.end_time, ss.start_time)
              ) / 3600 AS duration_hours
       FROM study_slots ss
       JOIN tasks t ON ss.task_id = t.id
       WHERE ss.id = ? AND ss.user_id = ?
       FOR UPDATE`,
      [req.params.id, req.user.id]
    );

    if (slots.length === 0) {
      await connection.rollback();
      return res.status(404).json({
        error: 'Study slot not found.'
      });
    }

    const slot = slots[0];

    if (Boolean(slot.completed)) {
      await connection.commit();
      return res.json({
        message: 'Study slot was already completed.',
        alreadyCompleted: true
      });
    }

    const hours = Number(slot.duration_hours);

    if (!Number.isFinite(hours) || hours <= 0) {
      throw new Error('Invalid study slot duration.');
    }

    await connection.query(
      `UPDATE study_slots
       SET completed = TRUE
       WHERE id = ? AND user_id = ? AND completed = FALSE`,
      [slot.id, req.user.id]
    );

    await connection.query(
      `UPDATE goals
       SET hours_completed = hours_completed + ?
       WHERE user_id = ?
         AND subject_id = ?
         AND start_date <= CURDATE()
         AND end_date >= CURDATE()`,
      [hours, req.user.id, slot.subject_id]
    );

    await connection.commit();

    return res.json({
      message: 'Slot marked complete.',
      alreadyCompleted: false,
      hoursAdded: hours
    });

  } catch (err) {
    if (connection) {
      try {
        await connection.rollback();
      } catch (rollbackErr) {
        console.error('Transaction rollback error:', rollbackErr);
      }
    }

    console.error('Complete slot error:', err);

    return res.status(500).json({
      error: 'Failed to update slot.'
    });

  } finally {
    if (connection) {
      connection.release();
    }
  }
});

module.exports = router;
