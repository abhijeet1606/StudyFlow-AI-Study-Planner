const express = require('express');
const router = express.Router();

const pool = require('../db');
const auth = require('../middleware/auth');

// ============================================================
// GET all daily activities for logged-in user
// ============================================================
router.get('/', auth, async (req, res) => {
    try {
        const [rows] = await pool.query(
            `SELECT id, name, day_of_week, start_time, end_time
             FROM daily_activities
             WHERE user_id = ?
             ORDER BY
                FIELD(day_of_week,
                    'Mon',
                    'Tue',
                    'Wed',
                    'Thu',
                    'Fri',
                    'Sat',
                    'Sun',
                    'Every Day'
                ),
                start_time`,
            [req.user.id]
        );

        res.json(rows);
    } catch (err) {
        console.error('GET daily activities error:', err);
        res.status(500).json({
            error: 'Failed to load daily activities'
        });
    }
});


// ============================================================
// ADD a daily activity
// ============================================================
router.post('/', auth, async (req, res) => {
    try {
        const {
            name,
            day_of_week,
            start_time,
            end_time
        } = req.body;

        if (!name || !day_of_week || !start_time || !end_time) {
            return res.status(400).json({
                error: 'All activity fields are required'
            });
        }

        if (start_time >= end_time) {
            return res.status(400).json({
                error: 'End time must be after start time'
            });
        }

        const [result] = await pool.query(
            `INSERT INTO daily_activities
                (user_id, name, day_of_week, start_time, end_time)
             VALUES (?, ?, ?, ?, ?)`,
            [
                req.user.id,
                name.trim(),
                day_of_week,
                start_time,
                end_time
            ]
        );

        res.status(201).json({
            id: result.insertId,
            message: 'Activity added successfully'
        });

    } catch (err) {
        console.error('POST daily activity error:', err);

        res.status(500).json({
            error: 'Failed to add daily activity'
        });
    }
});


// ============================================================
// DELETE a daily activity
// ============================================================
router.delete('/:id', auth, async (req, res) => {
    try {
        const [result] = await pool.query(
            `DELETE FROM daily_activities
             WHERE id = ? AND user_id = ?`,
            [
                req.params.id,
                req.user.id
            ]
        );

        if (result.affectedRows === 0) {
            return res.status(404).json({
                error: 'Activity not found'
            });
        }

        res.json({
            message: 'Activity deleted successfully'
        });

    } catch (err) {
        console.error('DELETE daily activity error:', err);

        res.status(500).json({
            error: 'Failed to delete daily activity'
        });
    }
});


module.exports = router;