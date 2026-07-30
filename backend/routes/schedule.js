const express = require('express');
const pool = require('../db');
const authenticateToken = require('../middleware/auth');
const { generateSchedule } = require('../utils/scheduler');

const router = express.Router();
router.use(authenticateToken);

// POST /api/schedule/generate - runs the algorithm and rebuilds study_slots
router.post('/generate', async (req, res) => {
  try {
    const slots = await generateSchedule(req.user.id);
    res.json({
      message: 'Schedule generated successfully.',
      slotCount: slots.length,
      slots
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

// PUT /api/schedule/:id/complete - mark a slot as completed, update goal progress
router.put('/:id/complete', async (req, res) => {
  try {
    const [slots] = await pool.query(
      `SELECT ss.*, t.subject_id, 
              TIME_TO_SEC(TIMEDIFF(ss.end_time, ss.start_time)) / 3600 AS duration_hours
       FROM study_slots ss
       JOIN tasks t ON ss.task_id = t.id
       WHERE ss.id = ? AND ss.user_id = ?`,
      [req.params.id, req.user.id]
    );

    if (slots.length === 0) {
      return res.status(404).json({ error: 'Study slot not found.' });
    }

    const slot = slots[0];

    await pool.query('UPDATE study_slots SET completed = TRUE WHERE id = ?', [slot.id]);

    // Update matching active goal's hours_completed
    await pool.query(
      `UPDATE goals 
       SET hours_completed = hours_completed + ?
       WHERE user_id = ? AND subject_id = ? AND end_date >= CURDATE()`,
      [slot.duration_hours, req.user.id, slot.subject_id]
    );

    res.json({ message: 'Slot marked complete.' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to update slot.' });
  }
});

module.exports = router;