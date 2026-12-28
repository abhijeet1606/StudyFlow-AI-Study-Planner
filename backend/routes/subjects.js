const express = require('express');
const pool = require('../db');
const authenticateToken = require('../middleware/auth');

const router = express.Router();
router.use(authenticateToken); // all routes below require login

// GET all subjects for logged-in user
router.get('/', async (req, res) => {
  try {
    const [subjects] = await pool.query(
      'SELECT * FROM subjects WHERE user_id = ?',
      [req.user.id]
    );
    res.json(subjects);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch subjects.' });
  }
});

// POST new subject
router.post('/', async (req, res) => {
  try {
    const { name, difficulty = 3, confidence = 3 } = req.body;

if (typeof name !== 'string' || !name.trim()) {
  return res.status(400).json({
    error: 'Subject name is required.'
  });
}

if (!Number.isInteger(Number(difficulty)) ||
    Number(difficulty) < 1 || Number(difficulty) > 5 ||
    !Number.isInteger(Number(confidence)) ||
    Number(confidence) < 1 || Number(confidence) > 5) {
  return res.status(400).json({
    error: 'Difficulty and confidence must be integers from 1 to 5.'
  });
}

    const [result] = await pool.query(
  'INSERT INTO subjects (user_id, name, difficulty, confidence) VALUES (?, ?, ?, ?)',
  [req.user.id, name.trim(), Number(difficulty), Number(confidence)]
);

    res.status(201).json({ id: result.insertId, name, difficulty, confidence });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to create subject.' });
  }
});

// PUT update subject (e.g. change confidence over time)
router.put('/:id', async (req, res) => {
  try {
    const { name, difficulty, confidence } = req.body;
    const [result] = await pool.query(
      'UPDATE subjects SET name = ?, difficulty = ?, confidence = ? WHERE id = ? AND user_id = ?',
      [name, difficulty, confidence, req.params.id, req.user.id]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ error: 'Subject not found.' });
    }
    res.json({ message: 'Subject updated.' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to update subject.' });
  }
});

// DELETE subject
router.delete('/:id', async (req, res) => {
  try {
    const [result] = await pool.query(
      'DELETE FROM subjects WHERE id = ? AND user_id = ?',
      [req.params.id, req.user.id]
    );
    if (result.affectedRows === 0) {
      return res.status(404).json({ error: 'Subject not found.' });
    }
    res.json({ message: 'Subject deleted.' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to delete subject.' });
  }
});

module.exports = router;