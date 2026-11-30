// ===============================
// Event Planner - main JavaScript
// ===============================

// All events are kept in this array.
// Each event is an object like:
// { id, name, category, date, venue, guests, budget, spent, status, tasks: [ { title, done } ] }
let events = loadEvents();

// id of the event being edited (null means we are adding a new one)
let editingId = null;

let messageTimer;

// Names of the form fields (same as their ids in index.html)
const fields = [
  "name",
  "category",
  "date",
  "venue",
  "guests",
  "budget",
  "spent",
  "status",
];

// ---------- Saving and loading ----------

// localStorage can only store text, so we convert the array to JSON
function saveEvents() {
  localStorage.setItem("events", JSON.stringify(events));
}

function loadEvents() {
  const data = localStorage.getItem("events");
  if (data === null) {
    return [];
  }

  const savedEvents = JSON.parse(data);
  // Events saved before "amount spent" was added start at 0
  for (const event of savedEvents) {
    event.spent = event.spent || 0;
  }
  return savedEvents;
}

// ---------- Helper functions ----------

// Returns today's date as "YYYY-MM-DD" (the same format as a date input)
function getToday() {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return now.getFullYear() + "-" + month + "-" + day;
}

// Stops text typed by the user from being treated as HTML
function escapeHtml(text) {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function findEvent(id) {
  return events.find(function (event) {
    return event.id === id;
  });
}

// type is "success" or "failure"
function showMessage(text, type) {
  const box = document.getElementById("message");
  box.textContent = text;
  box.className = type;

  // Hide the message after 3 seconds
  clearTimeout(messageTimer);
  messageTimer = setTimeout(function () {
    box.className = "";
  }, 3000);
}

// ---------- Navigation ----------

function showPage(pageName) {
  const pages = ["dashboard", "events", "form"];

  for (const page of pages) {
    const isCurrent = page === pageName;
    document
      .getElementById("page-" + page)
      .classList.toggle("visible", isCurrent);
    document
      .getElementById("nav-" + page)
      .classList.toggle("active", isCurrent);
  }

  if (pageName === "dashboard") {
    showDashboard();
  } else if (pageName === "events") {
    showEvents();
  }
}

// ---------- Dashboard ----------

function showDashboard() {
  let planned = 0;
  let ongoing = 0;
  let completed = 0;
  let cancelled = 0;
  let totalBudget = 0;
  let totalSpent = 0;
  const categoryCount = {};

  for (const event of events) {
    if (event.status === "Planned") planned++;
    if (event.status === "Ongoing") ongoing++;
    if (event.status === "Completed") completed++;
    if (event.status === "Cancelled") cancelled++;

    // Money already spent counts even if the event was cancelled
    totalSpent += event.spent;

    // Budget of a cancelled event is no longer needed
    if (event.status !== "Cancelled") {
      totalBudget += event.budget;
    }

    categoryCount[event.category] = (categoryCount[event.category] || 0) + 1;
  }

  const stats = [
    ["Total Events", events.length],
    ["Planned", planned],
    ["Ongoing", ongoing],
    ["Completed", completed],
    ["Cancelled", cancelled],
    ["Total Budget", "₹" + totalBudget.toLocaleString("en-IN")],
    ["Total Spent", "₹" + totalSpent.toLocaleString("en-IN")],
  ];

  let statsHtml = "";
  for (const stat of stats) {
    statsHtml += `<div class="stat">${stat[0]}<strong>${stat[1]}</strong></div>`;
  }
  document.getElementById("stats").innerHTML = statsHtml;

  // Upcoming = not finished or cancelled, dated today or later
  const upcoming = events
    .filter(function (event) {
      return (
        event.date >= getToday() &&
        (event.status === "Planned" || event.status === "Ongoing")
      );
    })
    .sort(function (a, b) {
      return a.date.localeCompare(b.date);
    })
    .slice(0, 5);

  let upcomingHtml = "";
  for (const event of upcoming) {
    upcomingHtml += `<li><b>${escapeHtml(event.name)}</b> - ${event.date}</li>`;
  }
  document.getElementById("upcoming-list").innerHTML =
    upcomingHtml || "<li>No upcoming events.</li>";

  let categoryHtml = "";
  for (const category in categoryCount) {
    categoryHtml += `<li>${category}: ${categoryCount[category]}</li>`;
  }
  document.getElementById("category-list").innerHTML =
    categoryHtml || "<li>No events yet.</li>";
}

// ---------- Event list (search and filter) ----------

function showEvents() {
  const searchText = document
    .getElementById("search")
    .value.trim()
    .toLowerCase();
  const category = document.getElementById("filter-category").value;
  const status = document.getElementById("filter-status").value;

  const matching = events.filter(function (event) {
    const matchesSearch =
      event.name.toLowerCase().includes(searchText) ||
      event.venue.toLowerCase().includes(searchText);
    const matchesCategory = category === "All" || event.category === category;
    const matchesStatus = status === "All" || event.status === status;
    return matchesSearch && matchesCategory && matchesStatus;
  });

  // Earliest date first
  matching.sort(function (a, b) {
    return a.date.localeCompare(b.date);
  });

  const list = document.getElementById("event-list");

  if (matching.length === 0) {
    list.innerHTML =
      events.length === 0
        ? "<p>No events yet. Click <b>Add Event</b> to create one.</p>"
        : "<p>No events match your search or filters.</p>";
    return;
  }

  let html = "";
  for (const event of matching) {
    html += createCard(event);
  }
  list.innerHTML = html;
}

// Builds the HTML for one event card
function createCard(event) {
  let doneCount = 0;
  let tasksHtml = "";

  for (let i = 0; i < event.tasks.length; i++) {
    const task = event.tasks[i];
    if (task.done) doneCount++;

    tasksHtml += `
      <li>
        <input type="checkbox" ${task.done ? "checked" : ""}
               onchange="toggleTask(${event.id}, ${i})" aria-label="Mark task done">
        <span class="${task.done ? "done" : ""}">${escapeHtml(task.title)}</span>
        <button type="button" onclick="deleteTask(${event.id}, ${i})" aria-label="Remove task">×</button>
      </li>`;
  }

  // A negative value means more was spent than planned
  const remaining = event.budget - event.spent;
  const remainingHtml =
    remaining >= 0
      ? `<p><b>Remaining:</b> ₹${remaining.toLocaleString("en-IN")}</p>`
      : `<p class="over-budget"><b>Over budget by:</b> ₹${(-remaining).toLocaleString("en-IN")}</p>`;

  const total = event.tasks.length;
  const percent = total === 0 ? 0 : Math.round((doneCount / total) * 100);

  return `
    <div class="card">
      <h3>${escapeHtml(event.name)}</h3>
      <span class="badge ${event.status}">${event.status}</span>
      <p><b>Category:</b> ${event.category}</p>
      <p><b>Date:</b> ${event.date}</p>
      <p><b>Venue:</b> ${escapeHtml(event.venue)}</p>
      <p><b>Guests:</b> ${event.guests}</p>
      <p><b>Budget:</b> ₹${event.budget.toLocaleString("en-IN")}</p>
      <p><b>Spent:</b> ₹${event.spent.toLocaleString("en-IN")}</p>
      ${remainingHtml}

      <p><b>Progress:</b> ${doneCount} of ${total} tasks done (${percent}%)</p>
      <progress value="${percent}" max="100"></progress>
      <ul class="tasks">${tasksHtml}</ul>

      <form class="add-task" onsubmit="addTask(event, ${event.id})">
        <input type="text" name="title" placeholder="New task" maxlength="60" aria-label="New task">
        <button type="submit">Add</button>
      </form>

      <div class="card-buttons">
        <button type="button" onclick="openEditForm(${event.id})">Edit</button>
        <button type="button" class="danger" onclick="deleteEvent(${event.id})">Delete</button>
      </div>
    </div>`;
}

// ---------- Tasks (progress tracking) ----------

function addTask(submitEvent, id) {
  submitEvent.preventDefault(); // stop the page from reloading

  const title = submitEvent.target.elements.title.value.trim();
  if (title === "") {
    showMessage("Please type a task before adding it.", "failure");
    return;
  }

  findEvent(id).tasks.push({ title: title, done: false });
  saveEvents();
  showEvents();
  showMessage("Task added.", "success");
}

function toggleTask(id, index) {
  const task = findEvent(id).tasks[index];
  task.done = !task.done;
  saveEvents();
  showEvents();
  showMessage("Progress updated.", "success");
}

function deleteTask(id, index) {
  findEvent(id).tasks.splice(index, 1);
  saveEvents();
  showEvents();
  showMessage("Task removed.", "success");
}

// ---------- Add, edit and delete events ----------

function openAddForm() {
  editingId = null;
  document.getElementById("event-form").reset();
  clearErrors();
  document.getElementById("form-title").textContent = "Add Event";
  document.getElementById("save-button").textContent = "Save Event";
  showPage("form");
}

function openEditForm(id) {
  openAddForm();
  editingId = id;

  // Fill the form with the existing values
  const event = findEvent(id);
  for (const field of fields) {
    document.getElementById(field).value = event[field];
  }

  document.getElementById("form-title").textContent = "Edit Event";
  document.getElementById("save-button").textContent = "Update Event";
}

function deleteEvent(id) {
  const event = findEvent(id);
  if (!confirm('Delete "' + event.name + '"? This cannot be undone.')) {
    return;
  }

  events = events.filter(function (item) {
    return item.id !== id;
  });
  saveEvents();
  showEvents();
  showMessage("Event deleted.", "success");
}

// ---------- Validation and form submit ----------

function showError(field, text) {
  document.getElementById(field + "-error").textContent = text;
  document.getElementById(field).classList.add("invalid");
}

function clearErrors() {
  for (const field of fields) {
    const errorBox = document.getElementById(field + "-error");
    if (errorBox) {
      errorBox.textContent = "";
      document.getElementById(field).classList.remove("invalid");
    }
  }
}

// Returns true only if every field is correct
function validateForm(data) {
  clearErrors();
  let isValid = true;

  if (data.name.length < 3) {
    showError("name", "Name must have at least 3 characters.");
    isValid = false;
  }

  if (data.category === "") {
    showError("category", "Please select a category.");
    isValid = false;
  }

  if (data.date === "") {
    showError("date", "Please choose a date.");
    isValid = false;
  } else if (data.status === "Planned" && data.date < getToday()) {
    showError("date", "A planned event cannot be in the past.");
    isValid = false;
  } else if (data.status === "Completed" && data.date > getToday()) {
    showError("date", "A completed event cannot be in the future.");
    isValid = false;
  }

  if (data.venue === "") {
    showError("venue", "Please enter a venue.");
    isValid = false;
  }

  const guests = Number(data.guests);
  if (!Number.isInteger(guests) || guests < 1) {
    showError("guests", "Enter a whole number, 1 or more.");
    isValid = false;
  }

  if (data.budget === "" || Number(data.budget) < 0) {
    showError("budget", "Enter a budget of 0 or more.");
    isValid = false;
  }

  if (data.spent === "" || Number(data.spent) < 0) {
    showError("spent", "Enter an amount of 0 or more.");
    isValid = false;
  }

  return isValid;
}

function handleSubmit(submitEvent) {
  submitEvent.preventDefault(); // stop the page from reloading

  // Read all values from the form
  const data = {};
  for (const field of fields) {
    data[field] = document.getElementById(field).value.trim();
  }

  if (!validateForm(data)) {
    showMessage("Please correct the errors in the form.", "failure");
    return;
  }

  data.guests = Number(data.guests);
  data.budget = Number(data.budget);
  data.spent = Number(data.spent);

  if (editingId === null) {
    data.id = Date.now(); // current time in milliseconds is a simple unique id
    data.tasks = [];
    events.push(data);
  } else {
    // Copy the new values into the old event (id and tasks stay the same)
    Object.assign(findEvent(editingId), data);
  }

  saveEvents();
  showMessage(
    editingId === null
      ? "Event added successfully."
      : "Event updated successfully.",
    "success",
  );
  showPage("events");
}

// ---------- Start the app ----------

document.getElementById("event-form").addEventListener("submit", handleSubmit);
document.getElementById("search").addEventListener("input", showEvents);
document
  .getElementById("filter-category")
  .addEventListener("change", showEvents);
document.getElementById("filter-status").addEventListener("change", showEvents);

showPage("dashboard");
