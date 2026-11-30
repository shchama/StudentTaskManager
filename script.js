// 1. Select HTML elements
const taskForm = document.getElementById("task-form");
const taskInput = document.getElementById("new-task");
const taskList = document.getElementById("tasks");

// Disable default browser popup so our custom validation message is shown instead
taskForm.noValidate = true;

// Key name used to save and load tasks in localStorage
const STORAGE_KEY = "studentTasks";

// 2. Create a validation message element right below the form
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

// 3. Create one interactive task <li> element (checkbox + text + Delete button)
function createTaskElement(text, completed = false) {
  const li = document.createElement("li");
  li.dataset.task = "true";

  // Label wraps checkbox and text so clicking either toggles completion
  const label = document.createElement("label");
  label.style.display = "flex";
  label.style.alignItems = "center";
  label.style.gap = "0.75rem";
  label.style.flex = "1";
  label.style.cursor = "pointer";

  const checkbox = document.createElement("input");
  checkbox.type = "checkbox";
  checkbox.checked = completed;
  checkbox.style.width = "18px";
  checkbox.style.height = "18px";
  checkbox.style.accentColor = "#4f46e5";
  checkbox.style.cursor = "pointer";
  checkbox.style.flexShrink = "0";

  const span = document.createElement("span");
  span.textContent = text;
  span.style.wordBreak = "break-word";

  function applyCompletedStyle(isCompleted) {
    span.style.textDecoration = isCompleted ? "line-through" : "none";
    span.style.color = isCompleted ? "#64748b" : "";
  }

  applyCompletedStyle(completed);

  // Toggle complete state when checkbox changes
  checkbox.addEventListener("change", () => {
    applyCompletedStyle(checkbox.checked);
    saveTasks();
  });

  label.append(checkbox, span);

  // Delete button to remove the task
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
    li.remove();
    saveTasks();
    updateEmptyState();
  });

  li.append(label, deleteBtn);
  return li;
}

// 4. Show a helpful message if there are no tasks in the list
function updateEmptyState() {
  const existingEmpty = taskList.querySelector("[data-empty='true']");
  const hasTasks = taskList.querySelectorAll("li[data-task='true']").length > 0;

  if (!hasTasks && !existingEmpty) {
    const emptyItem = document.createElement("li");
    emptyItem.dataset.empty = "true";
    emptyItem.textContent = "No tasks yet. Add one above to get started!";
    emptyItem.style.justifyContent = "center";
    emptyItem.style.color = "#64748b";
    emptyItem.style.fontStyle = "italic";
    taskList.appendChild(emptyItem);
  } else if (hasTasks && existingEmpty) {
    existingEmpty.remove();
  }
}

// 5. Save all tasks currently on the page into localStorage
function saveTasks() {
  const tasks = [];
  const taskItems = taskList.querySelectorAll("li[data-task='true']");

  taskItems.forEach((item) => {
    const text = item.querySelector("span").textContent;
    const completed = item.querySelector("input[type='checkbox']").checked;
    tasks.push({ text, completed });
  });

  localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks));
}

// 6. Load tasks from localStorage (or use the starter HTML tasks on first visit)
function loadTasks() {
  const savedData = localStorage.getItem(STORAGE_KEY);

  if (savedData !== null) {
    let tasks = [];
    try {
      const parsed = JSON.parse(savedData);
      if (Array.isArray(parsed)) {
        tasks = parsed;
      }
    } catch {
      tasks = [];
    }

    taskList.innerHTML = "";
    tasks.forEach((task) => {
      if (task && typeof task.text === "string") {
        taskList.appendChild(createTaskElement(task.text, Boolean(task.completed)));
      }
    });
  } else {
    // On first visit, turn the example <li> items in index.html into interactive tasks
    const starterTexts = Array.from(taskList.querySelectorAll("li")).map((li) =>
      li.textContent.trim()
    );

    taskList.innerHTML = "";
    starterTexts.forEach((text) => {
      if (text) {
        taskList.appendChild(createTaskElement(text, false));
      }
    });
    saveTasks();
  }

  updateEmptyState();
}

// 7. Handle form submission (Add Task button or pressing Enter)
taskForm.addEventListener("submit", (event) => {
  event.preventDefault(); // Stop the page from refreshing

  const taskText = taskInput.value.trim();

  // Empty input validation
  if (taskText === "") {
    showError("Please enter a task before clicking Add Task.");
    taskInput.focus();
    return;
  }

  clearError();

  // Add the new task to the webpage and save to localStorage
  const newTask = createTaskElement(taskText, false);
  taskList.appendChild(newTask);

  updateEmptyState();
  saveTasks();

  // Clear the input field for the next task
  taskInput.value = "";
  taskInput.focus();
});

// Clear the validation message as soon as the user starts typing
taskInput.addEventListener("input", () => {
  if (taskInput.value.trim() !== "") {
    clearError();
  }
});

// Load tasks as soon as the page opens
loadTasks();
