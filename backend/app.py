from functools import wraps
import os
import re
import sqlite3

from flask import Flask, jsonify, request, session
from werkzeug.security import check_password_hash, generate_password_hash

app = Flask(__name__)
app.secret_key = os.environ.get("SECRET_KEY", "student-task-manager-dev-secret-key")
app.config["SESSION_COOKIE_HTTPONLY"] = True
app.config["SESSION_COOKIE_SAMESITE"] = "Lax"

# Allowed frontend origins (port 5500 for Live Server, port 5000 for Flask)
ALLOWED_ORIGINS = {
    "http://127.0.0.1:5500",
    "http://localhost:5500",
    "http://127.0.0.1:5000",
    "http://localhost:5000",
}

DB_PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), "tasks.db")
EMAIL_REGEX = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


def get_db():
    """Open a connection to the SQLite database with row dict access."""
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    return conn


def init_db():
    """Create the users and tasks tables if they do not exist yet."""
    with get_db() as conn:
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL,
                email TEXT NOT NULL UNIQUE,
                password_hash TEXT NOT NULL,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
            """
        )
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS tasks (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER NOT NULL,
                name TEXT NOT NULL,
                completed INTEGER NOT NULL DEFAULT 0,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
            )
            """
        )
        conn.commit()


def login_required(view_func):
    """Protect API routes so only logged-in users can access them."""
    @wraps(view_func)
    def wrapped(*args, **kwargs):
        if "user_id" not in session:
            return jsonify({"error": "Authentication required. Please log in."}), 401
        return view_func(*args, **kwargs)

    return wrapped


def row_to_task(row):
    """Convert a SQLite task row into a JSON-serializable dictionary."""
    return {
        "id": row["id"],
        "name": row["name"],
        "completed": bool(row["completed"]),
    }


@app.before_request
def handle_preflight():
    """Respond to browser CORS preflight (OPTIONS) requests."""
    if request.method == "OPTIONS":
        return "", 204


@app.after_request
def add_cors_headers(response):
    """Allow the frontend on port 5500 to send requests and session cookies."""
    origin = request.headers.get("Origin")
    if origin in ALLOWED_ORIGINS:
        response.headers["Access-Control-Allow-Origin"] = origin
        response.headers["Vary"] = "Origin"
    response.headers["Access-Control-Allow-Credentials"] = "true"
    response.headers["Access-Control-Allow-Methods"] = "GET, POST, PUT, DELETE, OPTIONS"
    response.headers["Access-Control-Allow-Headers"] = "Content-Type"
    return response


@app.route("/")
def home():
    return "Welcome to Student Task Manager Backend!"


# =========================
# Authentication APIs
# =========================
@app.route("/api/register", methods=["POST"])
def register():
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return jsonify({"error": "Invalid or missing JSON data."}), 400

    name = data.get("name", "")
    email = data.get("email", "")
    password = data.get("password", "")
    confirm_password = data.get("confirm_password", "")

    if not isinstance(name, str) or not name.strip():
        return jsonify({"error": "Full name is required."}), 400

    if not isinstance(email, str) or not EMAIL_REGEX.match(email.strip()):
        return jsonify({"error": "Please enter a valid email address."}), 400

    if not isinstance(password, str) or len(password) < 6:
        return jsonify({"error": "Password must be at least 6 characters long."}), 400

    if password != confirm_password:
        return jsonify({"error": "Passwords do not match."}), 400

    clean_name = name.strip()
    clean_email = email.strip().lower()
    password_hash = generate_password_hash(password)

    with get_db() as conn:
        existing_user = conn.execute(
            "SELECT id FROM users WHERE email = ?", (clean_email,)
        ).fetchone()
        if existing_user is not None:
            return jsonify({"error": "An account with this email already exists."}), 409

        cursor = conn.execute(
            "INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?)",
            (clean_name, clean_email, password_hash),
        )
        conn.commit()
        user_id = cursor.lastrowid

    return jsonify(
        {
            "message": "Registration successful! Please log in.",
            "user": {"id": user_id, "name": clean_name, "email": clean_email},
        }
    ), 201


@app.route("/api/login", methods=["POST"])
def login():
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return jsonify({"error": "Invalid or missing JSON data."}), 400

    email = data.get("email", "")
    password = data.get("password", "")

    if not isinstance(email, str) or not email.strip() or not isinstance(password, str) or not password:
        return jsonify({"error": "Email and password are required."}), 400

    clean_email = email.strip().lower()

    with get_db() as conn:
        user = conn.execute(
            "SELECT id, name, email, password_hash FROM users WHERE email = ?",
            (clean_email,),
        ).fetchone()

    if user is None or not check_password_hash(user["password_hash"], password):
        return jsonify({"error": "Invalid email or password."}), 401

    session.clear()
    session["user_id"] = user["id"]
    session["user_name"] = user["name"]
    session["user_email"] = user["email"]

    return jsonify(
        {
            "message": "Login successful.",
            "user": {
                "id": user["id"],
                "name": user["name"],
                "email": user["email"],
            },
        }
    ), 200


@app.route("/api/logout", methods=["POST"])
def logout():
    session.clear()
    return jsonify({"message": "Logged out successfully."}), 200


@app.route("/api/me", methods=["GET"])
def get_current_user():
    user_id = session.get("user_id")
    if not user_id:
        return jsonify({"error": "Not logged in."}), 401

    with get_db() as conn:
        user = conn.execute(
            "SELECT id, name, email FROM users WHERE id = ?", (user_id,)
        ).fetchone()

    if user is None:
        session.clear()
        return jsonify({"error": "Session is invalid. Please log in again."}), 401

    return jsonify(
        {
            "authenticated": True,
            "user": {
                "id": user["id"],
                "name": user["name"],
                "email": user["email"],
            },
        }
    ), 200


# =========================
# Protected Task APIs
# =========================
@app.route("/api/tasks", methods=["GET"])
@login_required
def get_tasks():
    user_id = session["user_id"]
    with get_db() as conn:
        rows = conn.execute(
            "SELECT id, name, completed FROM tasks WHERE user_id = ? ORDER BY id ASC",
            (user_id,),
        ).fetchall()

    return jsonify([row_to_task(row) for row in rows]), 200


@app.route("/api/tasks", methods=["POST"])
@login_required
def add_task():
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return jsonify({"error": "Invalid or missing JSON data."}), 400

    raw_name = data.get("name")
    if not isinstance(raw_name, str) or not raw_name.strip():
        return jsonify({"error": "Task name is required and cannot be empty."}), 400

    clean_name = raw_name.strip()
    user_id = session["user_id"]

    with get_db() as conn:
        cursor = conn.execute(
            "INSERT INTO tasks (user_id, name, completed) VALUES (?, ?, 0)",
            (user_id, clean_name),
        )
        conn.commit()
        task_id = cursor.lastrowid

    return jsonify({"id": task_id, "name": clean_name, "completed": False}), 201


@app.route("/api/tasks/<int:task_id>", methods=["PUT"])
@login_required
def update_task(task_id):
    user_id = session["user_id"]
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return jsonify({"error": "Invalid or missing JSON data."}), 400

    has_completed = "completed" in data
    has_name = "name" in data

    if not has_completed and not has_name:
        return jsonify({"error": "Provide 'completed' or 'name' to update."}), 400

    with get_db() as conn:
        existing = conn.execute(
            "SELECT id, name, completed FROM tasks WHERE id = ? AND user_id = ?",
            (task_id, user_id),
        ).fetchone()

        if existing is None:
            return jsonify({"error": f"Task with ID {task_id} not found."}), 404

        new_completed = bool(existing["completed"])
        new_name = existing["name"]

        if has_completed:
            if not isinstance(data["completed"], bool):
                return jsonify({"error": "'completed' must be true or false."}), 400
            new_completed = data["completed"]

        if has_name:
            if not isinstance(data["name"], str) or not data["name"].strip():
                return jsonify({"error": "Task name cannot be empty."}), 400
            new_name = data["name"].strip()

        conn.execute(
            "UPDATE tasks SET name = ?, completed = ? WHERE id = ? AND user_id = ?",
            (new_name, int(new_completed), task_id, user_id),
        )
        conn.commit()

    return jsonify({"id": task_id, "name": new_name, "completed": new_completed}), 200


@app.route("/api/tasks/<int:task_id>", methods=["DELETE"])
@login_required
def delete_task(task_id):
    user_id = session["user_id"]
    with get_db() as conn:
        cursor = conn.execute(
            "DELETE FROM tasks WHERE id = ? AND user_id = ?",
            (task_id, user_id),
        )
        conn.commit()

    if cursor.rowcount == 0:
        return jsonify({"error": f"Task with ID {task_id} not found."}), 404

    return jsonify({"message": f"Task with ID {task_id} deleted successfully."}), 200


# JSON error handlers for common HTTP errors
@app.errorhandler(404)
def not_found(error):
    return jsonify({"error": "Endpoint or resource not found."}), 404


@app.errorhandler(405)
def method_not_allowed(error):
    return jsonify({"error": "HTTP method not allowed on this endpoint."}), 405


@app.errorhandler(500)
def internal_error(error):
    return jsonify({"error": "An internal server error occurred."}), 500


# Ensure SQLite tables exist on startup
init_db()

if __name__ == "__main__":
    app.run(debug=True)
