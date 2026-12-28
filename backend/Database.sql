-- ============================================
-- AI Timetable & Study Planner - Database Schema
-- Design Thinking Project
-- ============================================

-- Create and select the database
CREATE DATABASE IF NOT EXISTS study_planner;
USE study_planner;

-- Drop tables if they already exist (useful when re-running during dev)
DROP TABLE IF EXISTS study_slots;
DROP TABLE IF EXISTS goals;
DROP TABLE IF EXISTS tasks;
DROP TABLE IF EXISTS class_schedule;
DROP TABLE IF EXISTS subjects;
DROP TABLE IF EXISTS users;

-- ============================================
-- USERS
-- ============================================
CREATE TABLE users (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    email VARCHAR(100) NOT NULL UNIQUE,
    password VARCHAR(255) NOT NULL,   -- store a hashed password, never plain text
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- ============================================
-- SUBJECTS
-- ============================================
CREATE TABLE subjects (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    name VARCHAR(100) NOT NULL,
    difficulty INT DEFAULT 3 CHECK (difficulty BETWEEN 1 AND 5),   -- how objectively hard the subject/syllabus is
    confidence INT DEFAULT 3 CHECK (confidence BETWEEN 1 AND 5),   -- how confident the student personally feels (1=low, 5=high)
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- ============================================
-- CLASS SCHEDULE (fixed lecture slots)
-- ============================================
CREATE TABLE class_schedule (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    subject_id INT NOT NULL,
    day_of_week ENUM('Mon','Tue','Wed','Thu','Fri','Sat','Sun') NOT NULL,
    start_time TIME NOT NULL,
    end_time TIME NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (subject_id) REFERENCES subjects(id) ON DELETE CASCADE
);

-- ============================================
-- TASKS (exams, assignments, daily topics)
-- ============================================
CREATE TABLE tasks (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    subject_id INT NOT NULL,
    title VARCHAR(150) NOT NULL,
    type ENUM('exam','assignment','topic') NOT NULL,
    deadline DATETIME NOT NULL,
    priority INT DEFAULT 3 CHECK (priority BETWEEN 1 AND 5),
    estimated_hours FLOAT DEFAULT 1,
    status ENUM('pending','in_progress','done') DEFAULT 'pending',
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (subject_id) REFERENCES subjects(id) ON DELETE CASCADE
);

-- ============================================
-- GOALS (daily / weekly targets, per subject)
-- ============================================
CREATE TABLE goals (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    subject_id INT NOT NULL,
    goal_type ENUM('daily','weekly') NOT NULL,
    target_hours FLOAT NOT NULL,          -- e.g. 5 hours/week for DBMS
    start_date DATE NOT NULL,             -- the day/week this goal period begins
    end_date DATE NOT NULL,               -- computed: start_date + 1 day (daily) or +7 days (weekly)
    hours_completed FLOAT DEFAULT 0,      -- updated as study_slots get marked completed
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (subject_id) REFERENCES subjects(id) ON DELETE CASCADE
);

-- ============================================
-- STUDY SLOTS (AI-generated timetable output)
-- ============================================
CREATE TABLE study_slots (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    task_id INT NOT NULL,
    date DATE NOT NULL,
    start_time TIME NOT NULL,
    end_time TIME NOT NULL,
    completed BOOLEAN DEFAULT FALSE,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE CASCADE
);

-- ============================================
-- SAMPLE DATA (optional, for testing the app before real signup)
-- ============================================
INSERT INTO users (name, email, password) VALUES
('Test Student', 'test@student.com', 'temporary_placeholder_hash');

INSERT INTO subjects (user_id, name, difficulty, confidence) VALUES
(1, 'Design Thinking', 2, 4),   -- easy subject, feels confident
(1, 'DBMS', 4, 2),              -- hard subject, low confidence -> needs more slots
(1, 'Data Structures', 5, 3);   -- hardest subject, medium confidence

INSERT INTO class_schedule (user_id, subject_id, day_of_week, start_time, end_time) VALUES
(1, 1, 'Mon', '09:00:00', '10:00:00'),
(1, 2, 'Mon', '10:00:00', '11:00:00'),
(1, 3, 'Tue', '09:00:00', '10:30:00');

INSERT INTO tasks (user_id, subject_id, title, type, deadline, priority, estimated_hours) VALUES
(1, 2, 'DBMS Assignment 2', 'assignment', '2026-08-05 23:59:00', 4, 3),
(1, 3, 'DSA Midterm', 'exam', '2026-08-10 09:00:00', 5, 8),
(1, 1, 'Empathize Phase Report', 'topic', '2026-08-01 23:59:00', 3, 2);

INSERT INTO goals (user_id, subject_id, goal_type, target_hours, start_date, end_date) VALUES
(1, 2, 'weekly', 6, '2026-07-27', '2026-08-03');  -- 6 hrs/week goal for DBMS