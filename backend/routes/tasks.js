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
     AND t.deadline >= NOW()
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

 // POST new task
router.post('/', async (req, res) => {
  try {
    const {
      subject_id,
      title,
      type,
      deadline,
      priority = 3,
      estimated_hours = 1
    } = req.body;

    // Validate required fields
    if (
      !Number.isInteger(Number(subject_id)) ||
      Number(subject_id) <= 0 ||
      typeof title !== 'string' ||
      !title.trim() ||
      typeof type !== 'string' ||
      !type.trim() ||
      !deadline
    ) {
      return res.status(400).json({
        error: 'A valid subject, title, type, and deadline are required.'
      });
    }

    // Validate priority and estimated study hours
    const taskPriority = Number(priority);
    const taskHours = Number(estimated_hours);

    if (
      !Number.isInteger(taskPriority) ||
      taskPriority < 1 ||
      taskPriority > 5 ||
      !Number.isFinite(taskHours) ||
      taskHours <= 0
    ) {
      return res.status(400).json({
        error: 'Priority must be 1–5 and estimated hours must be positive.'
      });
    }

    // Verify that this subject belongs to the logged-in user
    const [subjects] = await pool.query(
      'SELECT id FROM subjects WHERE id = ? AND user_id = ?',
      [Number(subject_id), req.user.id]
    );

    if (subjects.length === 0) {
      return res.status(404).json({
        error: 'Subject not found.'
      });
    }

    // Validate deadline
    if (
      typeof deadline !== 'string' ||
      Number.isNaN(Date.parse(deadline))
    ) {
      return res.status(400).json({
        error: 'Please provide a valid deadline.'
      });
    }

    const [result] = await pool.query(
      `INSERT INTO tasks
       (user_id, subject_id, title, type, deadline, priority, estimated_hours)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        req.user.id,
        Number(subject_id),
        title.trim(),
        type.trim(),
        deadline,
        taskPriority,
        taskHours
      ]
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