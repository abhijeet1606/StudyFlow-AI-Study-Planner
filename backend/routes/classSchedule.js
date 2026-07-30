const express = require('express');
const pool = require('../db');
const authenticateToken = require('../middleware/auth');

const router = express.Router();
router.use(authenticateToken);

// GET full weekly class schedule
router.get('/', async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT cs.*, s.name AS subject_name 
       FROM class_schedule cs 
       JOIN subjects s ON cs.subject_id = s.id 
       WHERE cs.user_id = ?
       ORDER BY FIELD(day_of_week,'Mon','Tue','Wed','Thu','Fri','Sat','Sun'), start_time`,
      [req.user.id]
    );
    res.json(rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch class schedule.' });
  }
});

// POST new fixed class slot
router.post('/', async (req, res) => {
  try {
    const { subject_id, day_of_week, start_time, end_time } = req.body;
    if (!subject_id || !day_of_week || !start_time || !end_time) {
      return res.status(400).json({ error: 'All fields are required.' });
    }

    const [result] = await pool.query(
      'INSERT INTO class_schedule (user_id, subject_id, day_of_week, start_time, end_time) VALUES (?, ?, ?, ?, ?)',
      [req.user.id, subject_id, day_of_week, start_time, end_time]
    );

    res.status(201).json({ id: result.insertId });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to add class slot.' });
  }
});

// DELETE class slot
router.delete('/:id', async (req, res) => {
  try {
    const [result] = await pool.query(
      'DELETE FROM class_schedule WHERE id = ? AND user_id = ?',
      [req.params.id, req.user.id]
    );
    if (result.affectedRows === 0) {
      return res.status(404).json({ error: 'Class slot not found.' });
    }
    res.json({ message: 'Class slot deleted.' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to delete class slot.' });
  }
});

module.exports = router;