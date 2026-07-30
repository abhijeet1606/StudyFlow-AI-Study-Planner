const express = require('express');
const pool = require('../db');
const authenticateToken = require('../middleware/auth');

const router = express.Router();
router.use(authenticateToken);

// GET all goals
router.get('/', async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT g.*, s.name AS subject_name 
       FROM goals g 
       JOIN subjects s ON g.subject_id = s.id 
       WHERE g.user_id = ?`,
      [req.user.id]
    );
    res.json(rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch goals.' });
  }
});

// POST new goal
router.post('/', async (req, res) => {
  try {
    const { subject_id, goal_type, target_hours, start_date, end_date } = req.body;
    if (!subject_id || !goal_type || !target_hours || !start_date || !end_date) {
      return res.status(400).json({ error: 'All fields are required.' });
    }

    const [result] = await pool.query(
      `INSERT INTO goals (user_id, subject_id, goal_type, target_hours, start_date, end_date) 
       VALUES (?, ?, ?, ?, ?, ?)`,
      [req.user.id, subject_id, goal_type, target_hours, start_date, end_date]
    );

    res.status(201).json({ id: result.insertId });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to create goal.' });
  }
});

// DELETE goal
router.delete('/:id', async (req, res) => {
  try {
    const [result] = await pool.query(
      'DELETE FROM goals WHERE id = ? AND user_id = ?',
      [req.params.id, req.user.id]
    );
    if (result.affectedRows === 0) {
      return res.status(404).json({ error: 'Goal not found.' });
    }
    res.json({ message: 'Goal deleted.' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to delete goal.' });
  }
});

module.exports = router;