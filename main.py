
from pathlib import Path
import json

from fastapi import FastAPI, HTTPException, Path as APIPath, Query
from fastapi.middleware.cors import CORSMiddleware
from pydantic import (
    BaseModel,
    EmailStr,
    Field,
    computed_field,
    field_validator,
)


# ============================================================
# 1. APPLICATION CONFIGURATION
# ============================================================

app = FastAPI(
    title="Student Management API",
    description="A beginner-friendly API to manage student records.",
    version="1.0.0",
)


# ============================================================
# 2. CORS CONFIGURATION
# ============================================================

# Allows the Streamlit and HTML frontends to communicate
# with this FastAPI backend during local development.
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ============================================================
# 3. JSON FILE CONFIGURATION
# ============================================================

# Locate students.json in the same directory as this file.
BASE_DIR = Path(__file__).resolve().parent
DATA_FILE = BASE_DIR / "students.json"


# ============================================================
# 4. HELPER FUNCTIONS
# ============================================================

def load_data():
    """Read student records from the JSON file."""

    if not DATA_FILE.exists():
        return {}

    with open(DATA_FILE, "r", encoding="utf-8") as file:
        return json.load(file)


def save_data(data):
    """Save student records to the JSON file."""

    with open(DATA_FILE, "w", encoding="utf-8") as file:
        json.dump(data, file, indent=4)


# ============================================================
# 5. BASIC GET ENDPOINTS
# ============================================================

@app.get("/")
def greet():
    """Welcome endpoint."""

    return {"message": "Hello and Welcome to My Learning"}


@app.get("/hello")
def hello():
    """Simple hello endpoint."""

    return {"message": "This is Hello Page"}


@app.get("/student")
def get_all_students():
    """Retrieve all student records."""

    return load_data()


# ============================================================
# 6. GET STUDENT BY ID
# ============================================================

@app.get("/students/{student_id}")
def get_student_by_id(
    student_id: str = APIPath(
        ...,
        description="The ID of the student",
        examples=["S001"],
    )
):
    """Retrieve a particular student using their ID."""

    data = load_data()

    if student_id not in data:
        raise HTTPException(
            status_code=404,
            detail=f"Student with ID '{student_id}' not found",
        )

    return data[student_id]


# ============================================================
# 7. FILTER STUDENTS BY COURSE
# ============================================================

@app.get("/filter")
def filter_students(
    course: str | None = Query(
        None,
        description="Filter students by course",
        examples=["Python"],
    )
):
    """Filter student records using the course name."""

    data = load_data()

    if course is None:
        return data

    filtered_students = {
        student_id: info
        for student_id, info in data.items()
        if info["course"].lower() == course.lower()
    }

    return filtered_students


# ============================================================
# 8. SORT STUDENTS
# ============================================================

SORT_FIELDS = ["marks", "age", "name"]
SORT_ORDER = ["asc", "desc"]


@app.get("/sort")
def sort_students(
    sort_by: str = Query(
        "marks",
        description="Sort by marks, age, or name",
        examples=["marks"],
    ),
    order: str = Query(
        "asc",
        description="Sorting order: asc or desc",
        examples=["asc", "desc"],
    ),
):
    """Sort students by marks, age, or name."""

    sort_by = sort_by.lower()
    order = order.lower()

    if sort_by not in SORT_FIELDS:
        raise HTTPException(
            status_code=400,
            detail=f"Invalid sort field. Choose from {SORT_FIELDS}",
        )

    if order not in SORT_ORDER:
        raise HTTPException(
            status_code=400,
            detail=f"Invalid order. Choose from {SORT_ORDER}",
        )

    data = load_data()

    students = []

    for student_id, info in data.items():
        student = info.copy()
        student["id"] = student_id
        students.append(student)

    # Sort names without considering uppercase/lowercase.
    reverse = order == "desc"

    if sort_by == "name":
        sorted_students = sorted(
            students,
            key=lambda student: student["name"].lower(),
            reverse=reverse,
        )
    else:
        sorted_students = sorted(
            students,
            key=lambda student: student[sort_by],
            reverse=reverse,
        )

    return sorted_students


# ============================================================
# 9. PAGINATION
# ============================================================

@app.get("/paginate")
def paginate_students(
    page: int = Query(
        1,
        ge=1,
        description="Page number (starts from 1)",
    ),
    limit: int = Query(
        2,
        ge=1,
        le=100,
        description="Number of students per page",
    ),
):
    """Return student records page by page."""

    data = load_data()

    students = []

    for student_id, info in data.items():
        student = info.copy()
        student["id"] = student_id
        students.append(student)

    # Calculate the starting and ending positions.
    start = (page - 1) * limit
    end = start + limit

    page_students = students[start:end]

    return {
        "page": page,
        "limit": limit,
        "total_students": len(students),
        "students": page_students,
    }


# ============================================================
# 10. STUDENT PYDANTIC MODEL
# ============================================================

class Student(BaseModel):

    # Student information and validation rules.
    id: str = Field(..., examples=["S001"])

    name: str = Field(
        ...,
        min_length=2,
        max_length=50,
    )

    age: int = Field(
        ...,
        gt=0,
        le=100,
    )

    course: str = Field(
        ...,
        max_length=50,
    )

    marks: int = Field(
        ...,
        ge=0,
        le=100,
    )

    email: EmailStr

    # Validate the student's name.
    @field_validator("name")
    @classmethod
    def validate_name(cls, value):

        if not value.replace(" ", "").isalpha():
            raise ValueError(
                "Name must contain only letters and spaces"
            )

        return value.title()

    # Automatically calculate the student's grade.
    @computed_field
    @property
    def grade(self) -> str:

        if self.marks >= 90:
            return "A+"

        elif self.marks >= 80:
            return "A"

        elif self.marks >= 70:
            return "B"

        elif self.marks >= 60:
            return "C"

        return "F"


# ============================================================
# 11. CREATE STUDENT
# ============================================================

@app.post("/create", status_code=201)
def create_student(student: Student):
    """Create a new student record."""

    data = load_data()

    # Check whether the student ID already exists.
    if student.id in data:
        raise HTTPException(
            status_code=409,
            detail=f"Student with ID '{student.id}' already exists",
        )

    # Store student information without duplicating the ID
    # or the automatically calculated grade.
    data[student.id] = student.model_dump(
        exclude={"id", "grade"}
    )

    save_data(data)

    return {
        "message": "Student created successfully",
        "student": student,
    }


# ============================================================
# 12. STUDENT UPDATE MODEL
# ============================================================

class StudentUpdate(BaseModel):

    # All fields are optional because the user may update
    # only one or a few student details.

    name: str | None = Field(
        None,
        min_length=2,
        max_length=50,
    )

    age: int | None = Field(
        None,
        gt=0,
        le=100,
    )

    course: str | None = Field(
        None,
        max_length=50,
    )

    marks: int | None = Field(
        None,
        ge=0,
        le=100,
    )

    email: EmailStr | None = None


# ============================================================
# 13. UPDATE STUDENT
# ============================================================

@app.put("/update/{student_id}")
def update_student(
    student_update: StudentUpdate,
    student_id: str = APIPath(
        ...,
        description="The ID of the student",
        examples=["S001"],
    ),
):
    """Update an existing student's information."""

    data = load_data()

    if student_id not in data:
        raise HTTPException(
            status_code=404,
            detail=f"Student with ID '{student_id}' not found",
        )

    # Create a copy of the existing student record.
    existing_student = data[student_id].copy()

    # Include only fields provided in the request.
    updates = student_update.model_dump(
        exclude_unset=True,
        exclude_none=True,
    )

    # Apply the requested changes.
    existing_student.update(updates)

    # Validate the complete updated student record.
    updated_student = Student(
        id=student_id,
        **existing_student,
    )

    # Save the updated record.
    data[student_id] = updated_student.model_dump(
        exclude={"id", "grade"}
    )

    save_data(data)

    return {
        "message": "Student updated successfully",
        "student": updated_student,
    }


# ============================================================
# 14. DELETE STUDENT
# ============================================================

@app.delete("/delete/{student_id}")
def delete_student(
    student_id: str = APIPath(
        ...,
        description="The ID of the student",
        examples=["S001"],
    )
):
    """Delete a student record using their ID."""

    data = load_data()

    if student_id not in data:
        raise HTTPException(
            status_code=404,
            detail=f"Student with ID '{student_id}' not found",
        )

    # Remove the student record.
    del data[student_id]

    save_data(data)

    return {
        "message": f"Student '{student_id}' deleted successfully"
    }
