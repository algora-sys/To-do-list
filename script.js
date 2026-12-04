const STORAGE_KEY = "daylight-todo-tasks-v1";
const THEME_STORAGE_KEY = "daylight-theme-v1";
const TIMER_MODES = {
  focus: { label: "Focus session", startLabel: "Start focus", durationSeconds: 25 * 60 },
  shortBreak: { label: "Short break", startLabel: "Start short break", durationSeconds: 5 * 60 },
  longBreak: { label: "Long break", startLabel: "Start long break", durationSeconds: 15 * 60 }
};
const TODAY_DATE = new Date();
const TODAY_KEY = localDateKey(TODAY_DATE);

const form = document.querySelector("#task-form");
const input = document.querySelector("#task-input");
const taskList = document.querySelector("#task-list");
const taskCount = document.querySelector("#task-count");
const emptyState = document.querySelector("#empty-state");
const liveMessage = document.querySelector("#live-message");
const clearCompletedButton = document.querySelector("#clear-completed");
const footerMessage = document.querySelector("#footer-message");
const filterButtons = [...document.querySelectorAll(".filter-button")];
const themeToggle = document.querySelector("#theme-toggle");
const themeIcon = document.querySelector("#theme-icon");
const themeLabel = document.querySelector("#theme-label");
const weekDaysElement = document.querySelector("#week-days");
const weekRange = document.querySelector("#week-range");
const planningFor = document.querySelector("#planning-for");
const previousWeekButton = document.querySelector("#previous-week");
const nextWeekButton = document.querySelector("#next-week");
const timerRing = document.querySelector("#timer-ring");
const timerDigits = document.querySelector("#timer-digits");
const timerModeName = document.querySelector("#timer-mode-name");
const timerMessageElement = document.querySelector("#timer-message");
const timerStartButton = document.querySelector("#timer-start");
const timerResetButton = document.querySelector("#timer-reset");
const sessionCount = document.querySelector("#session-count");
const timerModeButtons = [...document.querySelectorAll(".timer-mode")];

let selectedDate = TODAY_KEY;
let tasks = loadTasks();
let activeFilter = "all";
let editingTaskId = null;
let currentTheme = loadTheme();
let timerMode = "focus";
let timerDurationSeconds = TIMER_MODES.focus.durationSeconds;
let timerRemainingSeconds = timerDurationSeconds;
let timerIntervalId = null;
let timerDeadline = null;
let timerRunning = false;
let completedFocusSessions = 0;
let timerFeedback = "Ready when you are.";

function localDateKey(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return year + "-" + month + "-" + day;
}

function dateFromKey(key) {
  const parts = key.split("-").map(Number);
  return new Date(parts[0], parts[1] - 1, parts[2], 12);
}

function isValidDateKey(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  return localDateKey(dateFromKey(value)) === value;
}

function addDays(date, amount) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + amount, 12);
}

function getWeekStart(date) {
  const daysSinceMonday = (date.getDay() + 6) % 7;
  return addDays(date, -daysSinceMonday);
}

function formatLongDate(date) {
  return new Intl.DateTimeFormat(undefined, {
    weekday: "long",
    month: "long",
    day: "numeric"
  }).format(date);
}

function formatWeekRange(start, end) {
  const startMonth = new Intl.DateTimeFormat(undefined, { month: "short" }).format(start);
  const endMonth = new Intl.DateTimeFormat(undefined, { month: "short" }).format(end);
  const startDay = start.getDate();
  const endDay = end.getDate();

  if (start.getMonth() === end.getMonth() && start.getFullYear() === end.getFullYear()) {
    return startMonth + " " + startDay + "–" + endDay;
  }

  const endYear = start.getFullYear() === end.getFullYear() ? "" : ", " + end.getFullYear();
  return startMonth + " " + startDay + "–" + endMonth + " " + endDay + endYear;
}

function loadTasks() {
  try {
    const savedTasks = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
    if (!Array.isArray(savedTasks)) return [];

    let migrated = false;
    const normalizedTasks = savedTasks
      .filter((task) =>
        task &&
        typeof task.id === "string" &&
        typeof task.text === "string" &&
        typeof task.completed === "boolean"
      )
      .map((task) => {
        const dueDate = isValidDateKey(task.dueDate) ? task.dueDate : TODAY_KEY;
        if (dueDate !== task.dueDate) migrated = true;
        return { ...task, dueDate };
      });

    if (migrated) {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(normalizedTasks));
      } catch {
        // Keep the tasks in memory if browser storage is unavailable.
      }
    }

    return normalizedTasks;
  } catch {
    return [];
  }
}

function loadTheme() {
  try {
    return localStorage.getItem(THEME_STORAGE_KEY) === "dark" ? "dark" : "light";
  } catch {
    return "light";
  }
}

function applyTheme(theme) {
  currentTheme = theme;
  document.documentElement.dataset.theme = theme;
  const isDark = theme === "dark";
  themeToggle.setAttribute("aria-pressed", String(isDark));
  themeToggle.setAttribute("aria-label", "Switch to " + (isDark ? "light" : "dark") + " mode");
  themeIcon.textContent = isDark ? "☀" : "☾";
  themeLabel.textContent = isDark ? "Light mode" : "Dark mode";
  document.querySelector('meta[name="theme-color"]').content = isDark ? "#091822" : "#f3f8fb";
  try {
    localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // The theme still changes for this page view if browser storage is unavailable.
  }
}

function saveTasks() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks));
  } catch {
    announce("Your browser could not save this change.");
  }
}

function announce(message) {
  liveMessage.textContent = "";
  window.requestAnimationFrame(() => { liveMessage.textContent = message; });
}

function makeTaskId() {
  return typeof crypto.randomUUID === "function"
    ? crypto.randomUUID()
    : Date.now() + "-" + Math.random().toString(16).slice(2);
}

function renderWeek() {
  const selected = dateFromKey(selectedDate);
  const start = getWeekStart(selected);
  const thisWeekStart = getWeekStart(TODAY_DATE);
  const isThisWeek = localDateKey(start) === localDateKey(thisWeekStart);
  const end = addDays(start, 6);

  weekRange.textContent = (isThisWeek ? "This week · " : "") + formatWeekRange(start, end);
  planningFor.textContent = "New tasks will be added to " + formatLongDate(selected) + ".";
  weekDaysElement.replaceChildren();

  const weekdayFormatter = new Intl.DateTimeFormat(undefined, { weekday: "short" });
  for (let index = 0; index < 7; index += 1) {
    const date = addDays(start, index);
    const dateKey = localDateKey(date);
    const dayTasks = tasks.filter((task) => task.dueDate === dateKey);
    const button = document.createElement("button");
    button.className = "week-day";
    button.type = "button";
    button.setAttribute("aria-pressed", String(dateKey === selectedDate));
    button.setAttribute(
      "aria-label",
      formatLongDate(date) + ", " + dayTasks.length + (dayTasks.length === 1 ? " task" : " tasks")
    );
    if (dateKey === selectedDate) button.classList.add("is-selected");
    if (dayTasks.length > 0) button.classList.add("has-tasks");
    if (dateKey === TODAY_KEY) button.setAttribute("aria-current", "date");

    const dayName = document.createElement("span");
    dayName.className = "week-day-name";
    dayName.textContent = weekdayFormatter.format(date);

    const dayNumber = document.createElement("span");
    dayNumber.className = "week-day-number";
    dayNumber.textContent = String(date.getDate());

    const count = document.createElement("span");
    count.className = "week-day-count";
    count.textContent = dayTasks.length === 0 ? "·" : String(dayTasks.length);

    button.append(dayName, dayNumber, count);
    button.addEventListener("click", () => {
      selectedDate = dateKey;
      editingTaskId = null;
      renderWeek();
      renderTasks();
      announce("Selected " + formatLongDate(date) + ".");
    });
    weekDaysElement.append(button);
  }
}

function renderTasks() {
  const dayTasks = tasks.filter((task) => task.dueDate === selectedDate);
  const visibleTasks = dayTasks.filter((task) => {
    if (activeFilter === "active") return !task.completed;
    if (activeFilter === "completed") return task.completed;
    return true;
  });
  const remaining = dayTasks.filter((task) => !task.completed).length;
  const completed = dayTasks.length - remaining;

  taskList.replaceChildren();
  for (const task of visibleTasks) taskList.append(createTaskRow(task));

  taskCount.textContent = remaining + " left";
  emptyState.hidden = visibleTasks.length > 0;
  clearCompletedButton.hidden = completed === 0;

  if (dayTasks.length === 0) {
    footerMessage.textContent = "Small plans make good days.";
  } else if (remaining === 0) {
    footerMessage.textContent = "You’ve finished this day’s plan.";
  } else {
    footerMessage.textContent = completed + " " + (completed === 1 ? "task" : "tasks") + " completed so far.";
  }

  const emptyTitle = emptyState.querySelector(".empty-title");
  const emptyCopy = emptyState.querySelector(".empty-copy");
  if (dayTasks.length === 0) {
    emptyTitle.textContent = "A little room to breathe.";
    emptyCopy.textContent = "Nothing planned for " + new Intl.DateTimeFormat(undefined, { weekday: "long" }).format(dateFromKey(selectedDate)) + " yet. Add a task above.";
  } else if (activeFilter === "completed") {
    emptyTitle.textContent = "Nothing checked off yet.";
    emptyCopy.textContent = "Finished tasks will gather here as you go.";
  } else {
    emptyTitle.textContent = "All caught up.";
    emptyCopy.textContent = "You’ve finished every task planned for this day.";
  }
}

function createTaskRow(task) {
  if (editingTaskId === task.id) return createTaskEditor(task);

  const row = document.createElement("li");
  row.className = "task-row" + (task.completed ? " is-complete" : "");

  const checkButton = document.createElement("button");
  checkButton.className = "task-check";
  checkButton.type = "button";
  checkButton.setAttribute("aria-pressed", String(task.completed));
  checkButton.setAttribute("aria-label", (task.completed ? "Mark as not done: " : "Mark as done: ") + task.text);
  checkButton.addEventListener("click", () => toggleTask(task.id));

  const text = document.createElement("span");
  text.className = "task-text";
  text.textContent = task.text;

  const actions = document.createElement("div");
  actions.className = "task-actions";

  const editButton = document.createElement("button");
  editButton.className = "edit-button";
  editButton.type = "button";
  editButton.textContent = "✎";
  editButton.setAttribute("aria-label", "Edit task: " + task.text);
  editButton.addEventListener("click", () => startEditingTask(task.id));

  const deleteButton = document.createElement("button");
  deleteButton.className = "delete-button";
  deleteButton.type = "button";
  deleteButton.textContent = "×";
  deleteButton.setAttribute("aria-label", "Delete task: " + task.text);
  deleteButton.addEventListener("click", () => deleteTask(task.id));

  actions.append(editButton, deleteButton);
  row.append(checkButton, text, actions);
  return row;
}

function createTaskEditor(task) {
  const row = document.createElement("li");
  row.className = "task-row is-editing";

  const editForm = document.createElement("form");
  editForm.className = "task-edit-form";

  const textInput = document.createElement("input");
  textInput.className = "task-edit-input";
  textInput.type = "text";
  textInput.maxLength = 160;
  textInput.value = task.text;
  textInput.required = true;
  textInput.setAttribute("aria-label", "Task text");

  const dateInput = document.createElement("input");
  dateInput.className = "task-edit-date";
  dateInput.type = "date";
  dateInput.value = task.dueDate;
  dateInput.required = true;
  dateInput.setAttribute("aria-label", "Planned day");

  const saveButton = document.createElement("button");
  saveButton.className = "edit-save";
  saveButton.type = "submit";
  saveButton.textContent = "Save";

  const cancelButton = document.createElement("button");
  cancelButton.className = "edit-cancel";
  cancelButton.type = "button";
  cancelButton.textContent = "Cancel";
  cancelButton.addEventListener("click", () => {
    editingTaskId = null;
    renderTasks();
  });

  editForm.append(textInput, dateInput, saveButton, cancelButton);
  editForm.addEventListener("submit", (event) => {
    event.preventDefault();
    const nextText = textInput.value.trim();
    const nextDate = dateInput.value;
    if (!nextText) {
      textInput.focus();
      return;
    }
    if (!isValidDateKey(nextDate)) {
      dateInput.focus();
      return;
    }

    const taskToUpdate = tasks.find((item) => item.id === task.id);
    if (!taskToUpdate) return;
    taskToUpdate.text = nextText;
    taskToUpdate.dueDate = nextDate;
    selectedDate = nextDate;
    editingTaskId = null;
    saveTasks();
    renderWeek();
    renderTasks();
    announce("Updated task: " + nextText);
  });

  row.append(editForm);
  return row;
}

function startEditingTask(id) {
  editingTaskId = id;
  renderTasks();
  const textInput = taskList.querySelector(".task-edit-input");
  if (textInput) {
    textInput.focus();
    textInput.select();
  }
}

function addTask(text) {
  tasks.unshift({ id: makeTaskId(), text, completed: false, dueDate: selectedDate });
  activeFilter = "all";
  updateFilterButtons();
  saveTasks();
  renderWeek();
  renderTasks();
  announce("Added task for " + formatLongDate(dateFromKey(selectedDate)) + ": " + text);
}

function toggleTask(id) {
  const task = tasks.find((item) => item.id === id);
  if (!task) return;
  task.completed = !task.completed;
  saveTasks();
  renderWeek();
  renderTasks();
  announce((task.completed ? "Completed: " : "Reopened: ") + task.text);
}

function deleteTask(id) {
  const task = tasks.find((item) => item.id === id);
  if (!task) return;
  tasks = tasks.filter((item) => item.id !== id);
  saveTasks();
  renderWeek();
  renderTasks();
  announce("Deleted: " + task.text);
}

function updateFilterButtons() {
  for (const button of filterButtons) {
    const isActive = button.dataset.filter === activeFilter;
    button.classList.toggle("is-active", isActive);
    button.setAttribute("aria-pressed", String(isActive));
  }
}

function renderTimer() {
  const minutes = Math.floor(timerRemainingSeconds / 60);
  const seconds = timerRemainingSeconds % 60;
  const elapsedFraction = (timerDurationSeconds - timerRemainingSeconds) / timerDurationSeconds;
  timerDigits.textContent = String(minutes).padStart(2, "0") + ":" + String(seconds).padStart(2, "0");
  timerRing.style.setProperty("--timer-progress", Math.max(0, Math.min(1, elapsedFraction)) * 360 + "deg");
  timerRing.setAttribute(
    "aria-label",
    TIMER_MODES[timerMode].label + ", " + minutes + " minutes and " + seconds + " seconds remaining"
  );
  timerModeName.textContent = TIMER_MODES[timerMode].label;
  timerMessageElement.textContent = timerFeedback;
  timerStartButton.textContent = timerRunning ? "Pause" : TIMER_MODES[timerMode].startLabel;
  sessionCount.textContent = completedFocusSessions + " / 4 focus sessions";

  for (const button of timerModeButtons) {
    const isActive = button.dataset.timerMode === timerMode;
    button.classList.toggle("is-active", isActive);
    button.setAttribute("aria-pressed", String(isActive));
  }
}

function stopTimerInterval() {
  if (timerIntervalId !== null) {
    window.clearInterval(timerIntervalId);
    timerIntervalId = null;
  }
}

function chooseTimerMode(mode) {
  if (!TIMER_MODES[mode]) return;
  stopTimerInterval();
  timerMode = mode;
  timerDurationSeconds = TIMER_MODES[mode].durationSeconds;
  timerRemainingSeconds = timerDurationSeconds;
  timerDeadline = null;
  timerRunning = false;
  timerFeedback = "Ready when you are.";
  renderTimer();
}

function updateTimer() {
  if (!timerRunning || timerDeadline === null) return;
  const millisecondsLeft = timerDeadline - Date.now();
  if (millisecondsLeft <= 0) {
    finishTimer();
    return;
  }
  timerRemainingSeconds = Math.ceil(millisecondsLeft / 1000);
  renderTimer();
}

function finishTimer() {
  const finishedMode = timerMode;
  stopTimerInterval();
  timerRunning = false;
  timerDeadline = null;
  timerRemainingSeconds = 0;

  if (finishedMode === "focus") {
    completedFocusSessions += 1;
    const nextMode = completedFocusSessions % 4 === 0 ? "longBreak" : "shortBreak";
    chooseTimerMode(nextMode);
    timerFeedback = nextMode === "longBreak"
      ? "Four focus sessions done. Take a longer break."
      : "Focus finished. Take a short break.";
  } else {
    chooseTimerMode("focus");
    timerFeedback = "Break finished. Ready to focus again?";
  }

  renderTimer();
  announce(timerFeedback);
}

function toggleTimer() {
  if (timerRunning) {
    if (timerDeadline <= Date.now()) {
      finishTimer();
      return;
    }
    timerRemainingSeconds = Math.max(0, Math.ceil((timerDeadline - Date.now()) / 1000));
    timerRunning = false;
    timerDeadline = null;
    stopTimerInterval();
    timerFeedback = "Paused. Resume when you’re ready.";
    renderTimer();
    announce("Timer paused.");
    return;
  }

  if (timerRemainingSeconds <= 0) timerRemainingSeconds = timerDurationSeconds;
  timerRunning = true;
  timerDeadline = Date.now() + timerRemainingSeconds * 1000;
  timerFeedback = "Timer is running.";
  timerIntervalId = window.setInterval(updateTimer, 250);
  renderTimer();
  announce(TIMER_MODES[timerMode].label + " started.");
}

function resetTimer() {
  stopTimerInterval();
  timerRunning = false;
  timerDeadline = null;
  timerRemainingSeconds = timerDurationSeconds;
  timerFeedback = "Timer reset. Ready when you are.";
  renderTimer();
  announce("Timer reset.");
}

function moveSelectedWeek(amount) {
  selectedDate = localDateKey(addDays(dateFromKey(selectedDate), amount * 7));
  editingTaskId = null;
  renderWeek();
  renderTasks();
  announce("Showing the week of " + formatLongDate(getWeekStart(dateFromKey(selectedDate))) + ".");
}

form.addEventListener("submit", (event) => {
  event.preventDefault();
  const text = input.value.trim();
  if (!text) {
    input.focus();
    return;
  }
  addTask(text);
  input.value = "";
  input.focus();
});

for (const button of filterButtons) {
  button.addEventListener("click", () => {
    activeFilter = button.dataset.filter;
    editingTaskId = null;
    updateFilterButtons();
    renderTasks();
  });
}

previousWeekButton.addEventListener("click", () => moveSelectedWeek(-1));
nextWeekButton.addEventListener("click", () => moveSelectedWeek(1));

clearCompletedButton.addEventListener("click", () => {
  const completedCount = tasks.filter((task) => task.dueDate === selectedDate && task.completed).length;
  tasks = tasks.filter((task) => !(task.dueDate === selectedDate && task.completed));
  saveTasks();
  renderWeek();
  renderTasks();
  announce("Cleared " + completedCount + " completed " + (completedCount === 1 ? "task" : "tasks") + ".");
});

themeToggle.addEventListener("click", () => {
  const nextTheme = currentTheme === "dark" ? "light" : "dark";
  applyTheme(nextTheme);
  announce("Switched to " + nextTheme + " mode.");
});

for (const button of timerModeButtons) {
  button.addEventListener("click", () => {
    const mode = button.dataset.timerMode;
    chooseTimerMode(mode);
    announce(TIMER_MODES[mode].label + " selected.");
  });
}

timerStartButton.addEventListener("click", toggleTimer);
timerResetButton.addEventListener("click", resetTimer);
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) updateTimer();
});

const dateLabel = new Intl.DateTimeFormat(undefined, { weekday: "long", month: "long", day: "numeric" });
document.querySelector("#today-date").textContent = dateLabel.format(TODAY_DATE).toUpperCase();
applyTheme(currentTheme);
renderWeek();
renderTasks();
renderTimer();


