
# Student Management System

A beginner-friendly Student Management System built using **FastAPI, Python, Pydantic, Streamlit, HTML, CSS, and JavaScript**.

This project demonstrates REST API development, data validation, CRUD operations, pagination, sorting, filtering, and frontend integration.

## Features

### Backend — FastAPI
- Create new student records.
- View all student records.
- Search students by ID.
- Update existing student details.
- Delete student records.
- Filter students by course.
- Sort student records.
- Paginate student records.
- Validate input using Pydantic.
- Automatically calculate student grades.
- Store student data in a JSON file.

### Frontend — Streamlit
- Student dashboard.
- Student statistics.
- Student management interface.
- Create, update, and delete records.
- Search and filter functionality.
- Sorting and pagination.
- CSV export.
- Activity tracking.

### Frontend — HTML, CSS and JavaScript
- Responsive student dashboard.
- Student statistics.
- Student records table.
- Search and filtering.
- Sorting and pagination.
- Create, update, and delete operations.
- Light and dark themes.
- FastAPI integration.

## Technology Stack

| Technology | Purpose |
|---|---|
| Python | Backend programming |
| FastAPI | REST API development |
| Pydantic | Data validation |
| JSON | Data storage |
| Streamlit | Python frontend |
| HTML | Web page structure |
| CSS | Styling and responsive design |
| JavaScript | Frontend functionality |
| Pandas | Data handling |
| Altair | Data visualization |
| Git & GitHub | Version control |

## Project Structure

```text
FastAPI/
│
├── main.py
├── app.py
├── pydantic_basic.py
├── students.json
├── requirements.txt
├── .gitignore
├── README.md
│
└── web/
    ├── index.html
    ├── styles.css
    └── app.js
```

## Installation and Setup

### 1. Clone the repository

```bash
git clone YOUR_GITHUB_REPOSITORY_URL
```

### 2. Navigate to the project folder

```bash
cd FastAPI
```

### 3. Create a virtual environment

```bash
python -m venv venv
```

### 4. Activate the virtual environment

Windows PowerShell:

```powershell
.\venv\Scripts\Activate.ps1
```

### 5. Install dependencies

```bash
python -m pip install -r requirements.txt
```

## Running the Project

### Option 1: FastAPI Backend

Run:

```bash
python -m uvicorn main:app --reload
```

Open the API documentation:

http://127.0.0.1:8000/docs

### Option 2: Streamlit Frontend

Open another terminal, activate the virtual environment, and run:

```bash
streamlit run app.py
```

### Option 3: HTML, CSS and JavaScript Frontend

1. Keep the FastAPI backend running.
2. Open the `web` folder in VS Code.
3. Run `index.html` using the Live Server extension.
4. Set the API URL to:

```text
http://127.0.0.1:8000
```

5. Connect to the API using the frontend.

## API Endpoints

| Method | Endpoint | Description |
|---|---|---|
| GET | `/` | Welcome message |
| GET | `/hello` | Hello endpoint |
| GET | `/student` | Get all students |
| GET | `/students/{student_id}` | Get student by ID |
| GET | `/filter` | Filter by course |
| GET | `/sort` | Sort student records |
| GET | `/paginate` | Paginate student records |
| POST | `/create` | Create a student |
| PUT | `/update/{student_id}` | Update a student |
| DELETE | `/delete/{student_id}` | Delete a student |

## Data Validation

Pydantic validates student information, including:

- Student ID
- Student name
- Age
- Course
- Marks
- Email address

Grades are calculated automatically based on marks.

## Data Storage

Student records are stored in `students.json`.

This project uses JSON-based storage for learning purposes. It does not currently use a database.

## Learning Outcomes

Through this project, I practised:

- Building REST APIs using FastAPI.
- Working with Pydantic models and validators.
- Implementing CRUD operations.
- Handling HTTP exceptions.
- Working with JSON files.
- Implementing pagination, sorting, and filtering.
- Connecting frontend applications to REST APIs.
- Building interactive interfaces using Streamlit.
- Integrating HTML, CSS, and JavaScript with FastAPI.
- Managing projects using Git and GitHub.

## Future Improvements

- PostgreSQL database integration.
- SQLAlchemy ORM.
- User authentication and authorization.
- Role-based access control.
- Deployment to a cloud platform.

## Author

**Pritesh Kumar**
