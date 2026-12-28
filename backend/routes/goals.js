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
       WHERE g.user_id = ?
  AND g.end_date >= CURDATE()`,
[req.user.id]
    );
    res.json(rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch goals.' });
  }
});

// POST new goal

 // POST new goal
router.post('/', async (req, res) => {
  try {
    const {
      subject_id,
      goal_type,
      target_hours,
      start_date,
      end_date
    } = req.body;

    // Validate required fields
    if (
      !Number.isInteger(Number(subject_id)) ||
      Number(subject_id) <= 0 ||
      typeof goal_type !== 'string' ||
      !goal_type.trim() ||
      !start_date ||
      !end_date ||
      target_hours === undefined ||
      target_hours === null ||
      target_hours === ''
    ) {
      return res.status(400).json({
        error: 'All fields are required and must be valid.'
      });
    }

    // Validate target hours
    const hours = Number(target_hours);

    if (!Number.isFinite(hours) || hours <= 0) {
      return res.status(400).json({
        error: 'Target hours must be a positive number.'
      });
    }

    // Validate YYYY-MM-DD dates
    const isValidDate = value => {
      if (typeof value !== 'string' ||
          !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
        return false;
      }

      const date = new Date(`${value}T00:00:00Z`);

      return !Number.isNaN(date.getTime()) &&
        date.toISOString().slice(0, 10) === value;
    };

    if (
      !isValidDate(start_date) ||
      !isValidDate(end_date) ||
      end_date < start_date
    ) {
      return res.status(400).json({
        error: 'Provide valid dates; the end date must not precede the start date.'
      });
    }

    // Verify subject ownership
    const [subjects] = await pool.query(
      'SELECT id FROM subjects WHERE id = ? AND user_id = ?',
      [Number(subject_id), req.user.id]
    );

    if (subjects.length === 0) {
      return res.status(404).json({
        error: 'Subject not found.'
      });
    }

    const [result] = await pool.query(
      `INSERT INTO goals
       (user_id, subject_id, goal_type, target_hours, start_date, end_date)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        req.user.id,
        Number(subject_id),
        goal_type.trim(),
        hours,
        start_date,
        end_date
      ]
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