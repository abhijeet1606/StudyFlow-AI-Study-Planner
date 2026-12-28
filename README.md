# 📚 StudyFlow – AI Study Planner

**Plan smarter. Study better. Achieve more.**

StudyFlow is a web-based study planning application developed to help students organize their academic activities, manage assignments, track goals, and generate personalized study timetables.

The application uses scheduling logic to create study plans based on task deadlines, available time, fixed class schedules, and daily activities.

## 🚀 Features

- **User Authentication:** Secure registration and login using JWT authentication.
- **Subject Management:** Add, manage, and organize academic subjects.
- **Task Management:** Create assignments and track their deadlines.
- **Goal Tracking:** Set academic goals and monitor progress.
- **Class Scheduling:** Manage fixed class schedules.
- **Daily Activities:** Add personal activities to avoid timetable conflicts.
- **Automatic Timetable Generation:** Generate personalized study schedules.
- **Progress Tracking:** Track completed study sessions and academic progress.
- **Interactive Dashboard:** View subjects, tasks, goals, and study schedules in one place.

## 🛠️ Tech Stack

| Technology | Purpose |
|---|---|
| HTML5 | Webpage structure |
| CSS3 | Styling and responsive design |
| JavaScript | Frontend functionality |
| Node.js | Backend runtime |
| Express.js | Backend framework and REST APIs |
| MySQL | Database management |
| JWT | Authentication |
| bcrypt | Password hashing |

## 📂 Project Structure

```text
study-planner/
│
├── backend/
│   ├── middleware/
│   │   └── auth.js
│   │
│   ├── public/
│   │   ├── index.html
│   │   ├── dashboard.html
│   │   ├── styles.css
│   │   └── JavaScript files
│   │
│   ├── routes/
│   │   ├── auth.js
│   │   ├── subjects.js
│   │   ├── tasks.js
│   │   ├── goals.js
│   │   ├── schedule.js
│   │   ├── classSchedule.js
│   │   └── dailyActivities.js
│   │
│   ├── utils/
│   │   └── scheduler.js
│   │
│   ├── Database.sql
│   ├── db.js
│   ├── server.js
│   ├── package.json
│   ├── package-lock.json
│   ├── .env.example
│   └── .gitignore
│
└── README.md
```

## ⚙️ Installation and Setup

Follow these steps to run StudyFlow locally.

### 1. Clone the Repository

```bash
git clone https://github.com/abhijeet1606/StudyFlow-AI-Study-Planner.git
```

### 2. Navigate to the Backend

```bash
cd study-planner/backend
```

### 3. Install Dependencies

```bash
npm install
```

### 4. Set Up the MySQL Database

- Open MySQL Workbench.
- Create the database named `study_planner`.
- Import and execute the `Database.sql` file.
- Ensure the required database tables are available.

### 5. Configure Environment Variables

Create a `.env` file in the backend directory using `.env.example` as a reference.

Add your own database credentials and JWT secret.

**Note:** Never upload your actual `.env` file or database credentials to GitHub.

### 6. Start the Server

```bash
node server.js
```

### 7. Open the Application

Visit the following address in your browser:

```text
http://localhost:5000
```

## 🧠 How StudyFlow Works

1. Users register or log in to their accounts.
2. They add their academic subjects, assignments, deadlines, goals, and fixed activities.
3. The scheduling system analyzes available study time and scheduling constraints.
4. A personalized study timetable is generated.
5. Users complete study sessions and monitor their progress through the dashboard.

**Note:** The current timetable generation system uses rule-based scheduling logic. It is not a trained machine learning model.

## 💡 Skills & Learning Outcomes

Building StudyFlow independently provided practical experience in full-stack web development and software engineering.

Through this project, I gained experience in:

- Developing frontend interfaces using HTML, CSS, and JavaScript.
- Building backend applications using Node.js and Express.js.
- Designing and integrating REST APIs.
- Working with MySQL databases and SQL queries.
- Implementing user authentication using JWT.
- Securing passwords using bcrypt hashing.
- Connecting frontend applications with backend APIs.
- Implementing scheduling logic and handling time constraints.
- Debugging, testing, and integrating different application components.
- Managing project files and version control using Git.

## 👨‍💻 Developer

**Developed by:** Abhijeet Thakur

This project was independently designed and developed as part of the Design Thinking subject in the B.Tech program at Centurion University of Technology and Management (CUTM), Bhubaneswar.

## 🔮 Future Enhancements

- Machine learning-based personalized study recommendations.
- Adaptive timetable generation based on learning patterns.
- Study reminders and notifications.
- Advanced academic performance analytics.
- Mobile application support.

## 🎓 Project Information

**Project:** StudyFlow – AI Study Planner  
**Subject:** Design Thinking  
**Institution:** Centurion University of Technology and Management (CUTM), Bhubaneswar  
**Degree:** Bachelor of Technology (B.Tech)

---

⭐ If you find this project interesting, consider giving the repository a star!

**Developed independently with a focus on learning and practical implementation.**