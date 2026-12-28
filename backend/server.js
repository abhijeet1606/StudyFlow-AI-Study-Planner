const express = require('express');
const cors = require('cors');
const path = require('path');
require('dotenv').config();

const authRoutes = require('./routes/auth');
const subjectsRoutes = require('./routes/subjects');
const classScheduleRoutes = require('./routes/classSchedule');
const tasksRoutes = require('./routes/tasks');
const goalsRoutes = require('./routes/goals');
const scheduleRoutes = require('./routes/schedule');
const dailyActivitiesRouter = require('./routes/dailyActivities');

const app = express();

app.use(cors());
app.use(express.json());

app.use('/api/auth', authRoutes);
app.use('/api/subjects', subjectsRoutes);
app.use('/api/class-schedule', classScheduleRoutes);
app.use('/api/tasks', tasksRoutes);
app.use('/api/goals', goalsRoutes);
app.use('/api/schedule', scheduleRoutes);
app.use('/api/daily-activities', dailyActivitiesRouter);

// THIS LINE IS THE KEY ONE:
app.use(express.static(path.join(__dirname, 'public')));

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});