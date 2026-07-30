const express = require('express');
const pool = require('../db');
const authenticateToken = require('../middleware/auth');

const router = express.Router();
router.use(authenticateToken);

// GET all tasks
router.get('/', async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT t.*, s.name AS subject_name, s.difficulty, s.confidence 
       FROM tasks t 
       JOIN subjects s ON t.subject_id = s.id 
       WHERE t.user_id = ? 
       ORDER BY t.deadline ASC`,
      [req.user.id]
    );
    res.json(rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch tasks.' });
  }
});

// POST new task
router.post('/', async (req, res) => {
  try {
    const { subject_id, title, type, deadline, priority, estimated_hours } = req.body;
    if (!subject_id || !title || !type || !deadline) {
      return res.status(400).json({ error: 'subject_id, title, type, and deadline are required.' });
    }

    const [result] = await pool.query(
      `INSERT INTO tasks (user_id, subject_id, title, type, deadline, priority, estimated_hours) 
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [req.user.id, subject_id, title, type, deadline, priority || 3, estimated_hours || 1]
    );

    res.status(201).json({ id: result.insertId });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to create task.' });
  }
});

// PUT update task (e.g. mark as done, edit hours)
router.put('/:id', async (req, res) => {
  try {
    const { title, type, deadline, priority, estimated_hours, status } = req.body;
    const [result] = await pool.query(
      `UPDATE tasks SET title = ?, type = ?, deadline = ?, priority = ?, estimated_hours = ?, status = ? 
       WHERE id = ? AND user_id = ?`,
      [title, type, deadline, priority, estimated_hours, status, req.params.id, req.user.id]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ error: 'Task not found.' });
    }
    res.json({ message: 'Task updated.' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to update task.' });
  }
});

// DELETE task
router.delete('/:id', async (req, res) => {
  try {
    const [result] = await pool.query(
      'DELETE FROM tasks WHERE id = ? AND user_id = ?',
      [req.params.id, req.user.id]
    );
    if (result.affectedRows === 0) {
      return res.status(404).json({ error: 'Task not found.' });
    }
    res.json({ message: 'Task deleted.' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to delete task.' });
  }
});

module.exports = router;