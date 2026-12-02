// 1. Match current hostname (127.0.0.1 or localhost) so Flask session cookies work
const BACKEND_ORIGIN =
  window.location.port === "5000"
    ? ""
    : `http://${window.location.hostname || "127.0.0.1"}:5000`;

const API_BASE = `${BACKEND_ORIGIN}/api`;
const TASKS_URL = `${API_BASE}/tasks`;

// 2. Select HTML elements from index.html
const dashboardMain = document.getElementById("dashboard-main");
const welcomeHeading = document.getElementById("welcome-heading");
const logoutBtn = document.getElementById("logout-btn");
const taskForm = document.getElementById("task-form");
const taskInput = document.getElementById("new-task");
const addTaskBtn = document.getElementById("add-task-btn");
const taskList = document.getElementById("tasks");

// Disable default browser popup so our custom validation message is shown
taskForm.noValidate = true;

// 3. Create an error/status message element right below the form
const errorMessage = document.createElement("p");
errorMessage.setAttribute("role", "alert");
errorMessage.style.color = "#dc2626";
errorMessage.style.fontSize = "0.9rem";
errorMessage.style.fontWeight = "500";
errorMessage.style.marginTop = "0.6rem";
errorMessage.style.display = "none";
taskForm.insertAdjacentElement("afterend", errorMessage);

function showError(message) {
  errorMessage.textContent = message;
  errorMessage.style.display = "block";
}

function clearError() {
  errorMessage.textContent = "";
  errorMessage.style.display = "none";
}

// 4. Shared helper to call Flask APIs with session cookies and handle errors
async function apiRequest(url, options = {}) {
  let response;

  try {
    response = await fetch(url, {
      credentials: "include",
      ...options,
    });
  } catch {
    throw new Error(
      `Unable to connect to the server. Make sure Flask is running on ${BACKEND_ORIGIN || window.location.origin}.`
    );
  }

  const data = await response.json().catch(() => null);

  if (response.status === 401) {
    window.location.replace("login.html");
    throw new Error("Please log in to continue.");
  }

  if (!response.ok) {
    const message =
      (data && data.error) || `Request failed with status ${response.status}.`;
    throw new Error(message);
  }

  return data;
}

// 5. Switch a task item into inline edit mode so the user can rename it
function enterEditMode(li, task) {
  li.innerHTML = "";

  const editInput = document.createElement("input");
  editInput.type = "text";
  editInput.className = "edit-input";
  editInput.value = task.name;

  const actions = document.createElement("div");
  actions.className = "task-actions";

  const saveBtn = document.createElement("button");
  saveBtn.type = "button";
  saveBtn.className = "task-action-btn save-btn";
  saveBtn.textContent = "Save";

  const cancelBtn = document.createElement("button");
  cancelBtn.type = "button";
  cancelBtn.className = "task-action-btn cancel-btn";
  cancelBtn.textContent = "Cancel";

  function saveEdit() {
    const updatedName = editInput.value.trim();
    if (!updatedName) {
      showError("Task name cannot be empty.");
      editInput.focus();
      return;
    }
    clearError();
    updateTaskName(task.id, updatedName);
  }

  saveBtn.addEventListener("click", saveEdit);
  cancelBtn.addEventListener("click", () => {
    clearError();
    fetchAndDisplayTasks();
  });

  editInput.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      saveEdit();
    } else if (event.key === "Escape") {
      clearError();
      fetchAndDisplayTasks();
    }
  });

  actions.append(saveBtn, cancelBtn);
  li.append(editInput, actions);
  editInput.focus();
  editInput.select();
}

// 6. Create one interactive task <li> item (complete checkbox + text + edit + delete)
function createTaskElement(task) {
  const li = document.createElement("li");
  li.dataset.taskId = task.id;

  const label = document.createElement("label");
  label.style.display = "flex";
  label.style.alignItems = "center";
  label.style.gap = "0.75rem";
  label.style.flex = "1";
  label.style.cursor = "pointer";

  const checkbox = document.createElement("input");
  checkbox.type = "checkbox";
  checkbox.checked = Boolean(task.completed);
  checkbox.style.width = "18px";
  checkbox.style.height = "18px";
  checkbox.style.accentColor = "#4f46e5";
  checkbox.style.cursor = "pointer";
  checkbox.style.flexShrink = "0";

  const span = document.createElement("span");
  span.textContent = task.name;
  span.style.wordBreak = "break-word";

  if (task.completed) {
    span.style.textDecoration = "line-through";
    span.style.color = "#64748b";
  }

  checkbox.addEventListener("change", () => {
    toggleTaskCompleted(task.id, checkbox.checked, checkbox);
  });

  label.append(checkbox, span);

  const actions = document.createElement("div");
  actions.className = "task-actions";

  const editBtn = document.createElement("button");
  editBtn.type = "button";
  editBtn.className = "task-action-btn edit-btn";
  editBtn.textContent = "Edit";
  editBtn.addEventListener("click", () => {
    enterEditMode(li, task);
  });

  const deleteBtn = document.createElement("button");
  deleteBtn.type = "button";
  deleteBtn.textContent = "Delete";
  deleteBtn.style.padding = "0.4rem 0.75rem";
  deleteBtn.style.fontSize = "0.85rem";
  deleteBtn.style.fontWeight = "600";
  deleteBtn.style.color = "#dc2626";
  deleteBtn.style.backgroundColor = "#fee2e2";
  deleteBtn.style.border = "none";
  deleteBtn.style.borderRadius = "8px";
  deleteBtn.style.cursor = "pointer";
  deleteBtn.style.flexShrink = "0";

  deleteBtn.addEventListener("click", () => {
    deleteTask(task.id);
  });

  actions.append(editBtn, deleteBtn);
  li.append(label, actions);
  return li;
}

// 7. Render a list of tasks (or an empty-state message) into #tasks
function renderTasks(tasks) {
  taskList.innerHTML = "";

  if (!Array.isArray(tasks) || tasks.length === 0) {
    const emptyItem = document.createElement("li");
    emptyItem.textContent = "No tasks yet. Add one above to get started!";
    emptyItem.style.justifyContent = "center";
    emptyItem.style.color = "#64748b";
    emptyItem.style.fontStyle = "italic";
    taskList.appendChild(emptyItem);
    return;
  }

  tasks.forEach((task) => {
    taskList.appendChild(createTaskElement(task));
  });
}

// 8. GET /api/tasks - Fetch and display only the logged-in user's tasks
async function fetchAndDisplayTasks() {
  try {
    const tasks = await apiRequest(TASKS_URL);
    clearError();
    renderTasks(tasks);
  } catch (error) {
    taskList.innerHTML = "";
    showError(error.message);
  }
}

// 9. POST /api/tasks - Send a new task to Flask and refresh the list
async function addTask(taskName) {
  addTaskBtn.disabled = true;
  try {
    await apiRequest(TASKS_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: taskName }),
    });

    taskInput.value = "";
    taskInput.focus();
    await fetchAndDisplayTasks();
  } catch (error) {
    showError(error.message);
  } finally {
    addTaskBtn.disabled = false;
  }
}

// 10. PUT /api/tasks/<id> - Update completed status in Flask and refresh
async function toggleTaskCompleted(taskId, isCompleted, checkbox) {
  try {
    await apiRequest(`${TASKS_URL}/${taskId}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ completed: isCompleted }),
    });

    await fetchAndDisplayTasks();
  } catch (error) {
    checkbox.checked = !isCompleted;
    showError(error.message);
  }
}

// 11. PUT /api/tasks/<id> - Rename a task in Flask and refresh
async function updateTaskName(taskId, updatedName) {
  try {
    await apiRequest(`${TASKS_URL}/${taskId}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: updatedName }),
    });

    await fetchAndDisplayTasks();
  } catch (error) {
    showError(error.message);
  }
}

// 12. DELETE /api/tasks/<id> - Delete a task in Flask and refresh
async function deleteTask(taskId) {
  try {
    await apiRequest(`${TASKS_URL}/${taskId}`, {
      method: "DELETE",
    });

    await fetchAndDisplayTasks();
  } catch (error) {
    showError(error.message);
  }
}

// 13. Verify login session before showing the dashboard
async function initDashboard() {
  try {
    const sessionData = await apiRequest(`${API_BASE}/me`);
    if (welcomeHeading && sessionData && sessionData.user) {
      welcomeHeading.textContent = `Welcome, ${sessionData.user.name}!`;
    }
    dashboardMain.hidden = false;
    await fetchAndDisplayTasks();
  } catch (error) {
    // If not 401 (e.g. Flask server is offline), reveal main to show connection error
    if (error.message !== "Please log in to continue.") {
      dashboardMain.hidden = false;
      taskList.innerHTML = "";
      showError(error.message);
    }
  }
}

// 14. Handle logout button click
if (logoutBtn) {
  logoutBtn.addEventListener("click", async () => {
    try {
      await apiRequest(`${API_BASE}/logout`, { method: "POST" });
    } catch {
      // Redirect even if the session already expired
    }
    window.location.replace("login.html?logged_out=1");
  });
}

// 15. Handle form submission (Add Task button or pressing Enter)
taskForm.addEventListener("submit", (event) => {
  event.preventDefault();

  const taskText = taskInput.value.trim();

  if (taskText === "") {
    showError("Please enter a task before clicking Add Task.");
    taskInput.focus();
    return;
  }

  clearError();
  addTask(taskText);
});

// Clear the validation message as the user types
taskInput.addEventListener("input", () => {
  if (taskInput.value.trim() !== "") {
    clearError();
  }
});

// Check login session and load tasks when the dashboard opens
initDashboard();
