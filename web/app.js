/* Student Registry — vanilla JS frontend for the FastAPI student API.
 *
 * Endpoints used:
 *   GET    /student                 → all students (stats + course list)
 *   GET    /paginate?page=&limit=   → default table view
 *   GET    /filter?course=          → when a course is selected
 *   GET    /sort?sort_by=&order=    → when a sort field is selected
 *   GET    /students/{id}           → "Find" box / opening a row
 *   POST   /create                  → new student
 *   PUT    /update/{id}             → edit (sends only changed fields)
 *   DELETE /delete/{id}             → delete
 */

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

/* ───────────── Storage (safe wrappers) ───────────── */
const store = {
  get(k, fallback) {
    try { return localStorage.getItem(k) ?? fallback; }
    catch { return fallback; }
  },
  set(k, v) {
    try { localStorage.setItem(k, v); }
    catch { /* Storage may be unavailable; continue without persistence. */ }
  },
};

/* ───────────── State ───────────── */
const state = {
  base: store.get("registry.api", "http://127.0.0.1:8000"),
  all: {},
  course: "",
  sortBy: "",
  order: "asc",
  page: 1,
  limit: Number(store.get("registry.limit", 10)),
  total: 0,
  connected: false,
  drawer: { mode: null, id: null, student: null },
};

/* Keep the page size within the options offered by the HTML. */
if (![5, 10, 20, 50].includes(state.limit)) state.limit = 10;

/* ───────────── Helpers ───────────── */
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
}[c]));

function gradeOf(marks) {
  if (marks >= 90) return "A+";
  if (marks >= 80) return "A";
  if (marks >= 70) return "B";
  if (marks >= 60) return "C";
  return "F";
}

const GRADE_VAR = {
  "A+": "--g-aplus",
  A: "--g-a",
  B: "--g-b",
  C: "--g-c",
  F: "--g-f",
};

const gradeChip = (g) =>
  `<span class="grade" style="--gc:var(${GRADE_VAR[g]})">${esc(g)}</span>`;

const COURSE_HUES = [
  "#2d5a4c", "#3a7bbf", "#b8862b", "#8a5fb0",
  "#c0563f", "#4f8a8b", "#7a8b3a", "#b0587f",
];

function courseColor(name) {
  const normalized = String(name ?? "").toLowerCase();
  const courses = [...new Set(
    Object.values(state.all).map((s) => String(s.course ?? "").toLowerCase())
  )].sort();

  let i = courses.indexOf(normalized);
  if (i < 0) {
    i = 0;
    for (const ch of normalized) i = (i * 31 + ch.charCodeAt(0)) >>> 0;
  }
  return COURSE_HUES[i % COURSE_HUES.length];
}

const toList = (dict) =>
  Object.entries(dict || {}).map(([id, s]) => ({ ...s, id }));

const apiUrl = (path) => state.base.replace(/\/+$/, "") + path;

/* ───────────── API layer ───────────── */
class ApiError extends Error {
  constructor(status, detail) {
    const message = typeof detail === "string"
      ? detail
      : Array.isArray(detail)
        ? "Please check the highlighted fields."
        : "The request could not be completed.";
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.detail = detail;
  }
}

async function api(method, path, body) {
  const started = performance.now();
  showRequest(method, path, "…");

  let res;
  try {
    res = await fetch(apiUrl(path), {
      method,
      headers: body ? { "Content-Type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    showRequest(method, path, "network error", true);
    setConnected(false);
    throw new ApiError(
      0,
      "Can't reach the API. Is uvicorn running, and is CORS enabled?"
    );
  }

  const ms = Math.round(performance.now() - started);
  showRequest(method, path, `${res.status} · ${ms} ms`, !res.ok);
  setConnected(true);

  let data = null;
  try {
    data = await res.json();
  } catch {
    /* Some successful responses may have an empty body. */
  }

  if (!res.ok) {
    throw new ApiError(res.status, data?.detail ?? res.statusText);
  }

  return data;
}

function showRequest(method, path, code, isErr = false) {
  $("#reqline").innerHTML = `
    <span class="method ${method.toLowerCase()}">${esc(method)}</span>
    <span>${esc(path)}</span>
    <span class="code ${isErr ? "err" : ""}">${esc(code)}</span>`;
}

function setConnected(ok) {
  state.connected = ok;
  $("#connDot").className = "dot " + (ok ? "ok" : "bad");
  $("#connStatus").textContent = ok ? "Connected" : "Offline";
}

/* Turn FastAPI 422 detail into { field: message }. */
function fieldErrors(detail) {
  const out = {};
  if (!Array.isArray(detail)) return out;

  for (const item of detail) {
    const field = Array.isArray(item.loc)
      ? item.loc[item.loc.length - 1]
      : "form";
    out[field] = String(item.msg || "Invalid value")
      .replace(/^Value error,\s*/i, "");
  }
  return out;
}

/* ───────────── Toasts ───────────── */
function toast(msg, { error = false, code = "" } = {}) {
  const el = document.createElement("div");
  el.className = "toast" + (error ? " err" : "");
  el.innerHTML = `
    <div>
      ${esc(msg)}
      ${code ? `<div class="t-code">${esc(code)}</div>` : ""}
    </div>`;

  $("#toasts").appendChild(el);

  setTimeout(() => {
    el.style.transition = "opacity .2s";
    el.style.opacity = "0";
    setTimeout(() => el.remove(), 220);
  }, 3600);
}

function toastError(err) {
  const msg = Array.isArray(err.detail)
    ? Object.values(fieldErrors(err.detail)).join(" · ")
    : err.message;

  toast(msg || "Something went wrong.", {
    error: true,
    code: err.status ? `HTTP ${err.status}` : "",
  });
}

/* ───────────── Data loading ───────────── */
async function loadAll() {
  try {
    const data = await api("GET", "/student");
    state.all = data && typeof data === "object" ? data : {};
  } catch (err) {
    state.all = {};
    renderStats();
    renderCourseOptions();
    renderEmpty(err);
    return false;
  }

  renderStats();
  renderCourseOptions();
  return true;
}

async function loadTable() {
  renderSkeleton();

  try {
    let rows;
    let total;
    let serverPaged = false;

    if (state.course) {
      const dict = await api(
        "GET",
        `/filter?course=${encodeURIComponent(state.course)}`
      );
      rows = toList(dict);

      if (state.sortBy) {
        rows = localSort(rows, state.sortBy, state.order);
      }
    } else if (state.sortBy) {
      rows = await api(
        "GET",
        `/sort?sort_by=${encodeURIComponent(state.sortBy)}&order=${state.order}`
      );
      if (!Array.isArray(rows)) {
        throw new ApiError(500, "The /sort endpoint did not return a list.");
      }
    } else {
      const data = await api(
        "GET",
        `/paginate?page=${state.page}&limit=${state.limit}`
      );
      rows = data.students;
      total = data.total_students;
      serverPaged = true;

      if (!Array.isArray(rows)) {
        throw new ApiError(500, "The /paginate endpoint did not return a students list.");
      }
    }

    if (!serverPaged) {
      total = rows.length;
      const start = (state.page - 1) * state.limit;
      rows = rows.slice(start, start + state.limit);
    }

    state.total = Number(total) || 0;

    /* If a delete/filter leaves the current page empty, move back. */
    if (rows.length === 0 && state.page > 1) {
      state.page = Math.max(1, Math.ceil(state.total / state.limit));
      return loadTable();
    }

    renderRows(rows);
    renderPager();
  } catch (err) {
    renderEmpty(err);
  }
}

function localSort(rows, key, order) {
  const dir = order === "desc" ? -1 : 1;

  return [...rows].sort((a, b) => {
    const x = a[key];
    const y = b[key];

    if (typeof x === "string" || typeof y === "string") {
      return String(x ?? "").localeCompare(String(y ?? "")) * dir;
    }

    return ((Number(x) || 0) - (Number(y) || 0)) * dir;
  });
}

async function refresh() {
  if (await loadAll()) {
    await loadTable();
  }
}
/* ───────────── Rendering ───────────── */
function renderStats() {
  const list = toList(state.all);
  const n = list.length;

  $("#statTotal").textContent = n || "—";

  const courses = new Set(list.map((s) => s.course));
  $("#statCourses").textContent = n
    ? `across ${courses.size} course${courses.size === 1 ? "" : "s"}`
    : " ";

  if (!n) {
    $("#statAvg").textContent = "—";
    $("#statAge").innerHTML = "&nbsp;";
    $("#statTop").textContent = "—";
    $("#statTopSub").innerHTML = "&nbsp;";
    $("#spread").innerHTML = "";
    $("#spreadLegend").innerHTML = "";
    return;
  }

  const avg = list.reduce((sum, s) => sum + Number(s.marks || 0), 0) / n;
  const avgAge = list.reduce((sum, s) => sum + Number(s.age || 0), 0) / n;

  $("#statAvg").textContent = avg.toFixed(1);
  $("#statAge").textContent = `average age ${avgAge.toFixed(1)}`;

  const top = list.reduce((a, b) =>
    Number(b.marks) > Number(a.marks) ? b : a
  );

  $("#statTop").textContent = top.marks;
  $("#statTopSub").textContent = `${top.name} · ${top.course}`;

  const counts = { "A+": 0, A: 0, B: 0, C: 0, F: 0 };
  list.forEach((s) => counts[gradeOf(Number(s.marks) || 0)]++);

  $("#spread").innerHTML = Object.entries(counts)
    .filter(([, count]) => count)
    .map(([grade, count]) => `
      <span
        title="${grade}: ${count}"
        style="width:${(count / n) * 100}%;background:var(${GRADE_VAR[grade]})"
      ></span>`)
    .join("");

  $("#spreadLegend").innerHTML = Object.entries(counts)
    .map(([grade, count]) => `
      <span>
        <i style="background:var(${GRADE_VAR[grade]})"></i>
        ${grade} ${count}
      </span>`)
    .join("");
}

function renderCourseOptions() {
  const select = $("#courseFilter");
  const courses = [
    ...new Set(toList(state.all).map((s) => s.course).filter(Boolean)),
  ].sort((a, b) => a.localeCompare(b));

  if (
    state.course &&
    !courses.some((course) => course.toLowerCase() === state.course.toLowerCase())
  ) {
    state.course = "";
  }

  select.innerHTML =
    `<option value="">All courses</option>` +
    courses.map((course) =>
      `<option value="${esc(course)}" ${
        course === state.course ? "selected" : ""
      }>${esc(course)}</option>`
    ).join("");
}

const ICON_EDIT = `
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"
       stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
    <path d="M12 20h9"/>
    <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/>
  </svg>`;

const ICON_DEL = `
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"
       stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
    <path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6"/>
  </svg>`;

function renderRows(rows) {
  const tbody = $("#rows");

  if (!rows.length) {
    tbody.innerHTML = `
      <tr>
        <td colspan="8">
          <div class="empty">
            <h3>No students here</h3>
            <p>
              ${
                state.course
                  ? `Nobody is enrolled in ${esc(state.course)} yet.`
                  : "The registry is empty. Add your first student to get started."
              }
            </p>
          </div>
        </td>
      </tr>`;
    renderPager();
    return;
  }

  tbody.innerHTML = rows.map((student) => {
    const grade = gradeOf(Number(student.marks) || 0);

    return `
      <tr data-id="${esc(student.id)}" tabindex="0">
        <td class="id mono">${esc(student.id)}</td>
        <td class="name">${esc(student.name)}</td>
        <td>
          <span class="course-tag" style="--cc:${courseColor(student.course)}">
            ${esc(student.course)}
          </span>
        </td>
        <td class="num">${esc(student.age)}</td>
        <td class="num">
          <div class="marks">
            <div class="bar">
              <span
                style="width:${Math.max(0, Math.min(100, Number(student.marks) || 0))}%;background:var(${GRADE_VAR[grade]})"
              ></span>
            </div>
            <b>${esc(student.marks)}</b>
          </div>
        </td>
        <td>${gradeChip(grade)}</td>
        <td class="email">${esc(student.email)}</td>
        <td>
          <div class="row-actions">
            <button
              type="button"
              data-act="edit"
              aria-label="Edit ${esc(student.name)}"
              title="Edit"
            >${ICON_EDIT}</button>
            <button
              type="button"
              data-act="delete"
              class="del"
              aria-label="Delete ${esc(student.name)}"
              title="Delete"
            >${ICON_DEL}</button>
          </div>
        </td>
      </tr>`;
  }).join("");
}

function renderSkeleton() {
  const widths = [40, 120, 90, 24, 80, 30, 150, 0];

  $("#rows").innerHTML = Array.from(
    { length: Math.min(state.limit, 6) },
    () => `
      <tr class="skeleton">
        ${widths.map((width) =>
          `<td>${width ? `<span style="width:${width}px"></span>` : ""}</td>`
        ).join("")}
      </tr>`
  ).join("");
}

function renderEmpty(err) {
  const offline = err.status === 0;

  $("#rows").innerHTML = `
    <tr>
      <td colspan="8">
        <div class="empty">
          <h3>${offline ? "Can't reach the API" : "Something went wrong"}</h3>
          <p>
            ${
              offline
                ? `Start the server with <code>uvicorn main:app --reload</code>, check the URL above, and make sure CORS is enabled in <code>main.py</code>.`
                : esc(err.message)
            }
          </p>
        </div>
      </td>
    </tr>`;

  $("#pageInfo").textContent = "";
  $("#prevPage").disabled = true;
  $("#nextPage").disabled = true;
}

function renderPager() {
  const pages = Math.max(1, Math.ceil(state.total / state.limit));
  const from = state.total ? (state.page - 1) * state.limit + 1 : 0;
  const to = Math.min(state.total, state.page * state.limit);

  $("#pageInfo").textContent = state.total
    ? `${from}–${to} of ${state.total} · page ${state.page} of ${pages}`
    : "0 results";

  $("#prevPage").disabled = state.page <= 1;
  $("#nextPage").disabled = state.page >= pages;
}

/* ───────────── Drawer ───────────── */
function openDrawer() {
  $("#drawer").classList.add("open");
  $("#drawer").setAttribute("aria-hidden", "false");
  $("#scrim").classList.add("open");
}

function closeDrawer() {
  $("#drawer").classList.remove("open");
  $("#drawer").setAttribute("aria-hidden", "true");
  $("#scrim").classList.remove("open");
  state.drawer = { mode: null, id: null, student: null };
}

async function showStudent(id) {
  try {
    const student = await api(
      "GET",
      `/students/${encodeURIComponent(id)}`
    );
    renderView(id, student);
    openDrawer();
  } catch (err) {
    toastError(err);
  }
}

function renderView(id, student) {
  state.drawer = { mode: "view", id, student };

  const grade = gradeOf(Number(student.marks) || 0);

  $("#drawerEyebrow").innerHTML =
    `<span class="mono">${esc(id)}</span>`;
  $("#drawerTitle").textContent = student.name;

  $("#drawerBody").innerHTML = `
    <div class="profile-score">
      <div
        class="ring"
        style="--p:${Number(student.marks) || 0};--gc:var(${GRADE_VAR[grade]})"
      >
        <div>${esc(student.marks)}</div>
      </div>
      <div>

             <div style="font-size:13px;color:var(--muted);margin-bottom:6px">
          Marks out of 100
        </div>
        ${gradeChip(grade)}
      </div>
    </div>

    <dl class="facts">
      <dt>Course</dt>
      <dd>
        <span class="course-tag" style="--cc:${courseColor(student.course)}">
          ${esc(student.course)}
        </span>
      </dd>
      <dt>Age</dt>
      <dd>${esc(student.age)}</dd>
      <dt>Email</dt>
      <dd>
        <a href="mailto:${esc(student.email)}" style="color:inherit">
          ${esc(student.email)}
        </a>
      </dd>
    </dl>`;

  $("#drawerFoot").innerHTML = `
    <button class="btn ghost-danger left" data-act="delete" type="button">
      Delete
    </button>
    <button class="btn primary" data-act="edit" type="button">
      Edit
    </button>`;
}

function renderForm(mode, id = "", student = {}) {
  state.drawer = { mode, id, student };

  const isEdit = mode === "edit";
  $("#drawerEyebrow").innerHTML = isEdit
    ? `Editing <span class="mono">${esc(id)}</span>`
    : "New record";

  $("#drawerTitle").textContent = isEdit
    ? student.name
    : "Add a student";

  const value = (key) => esc(student[key] ?? "");

  $("#drawerBody").innerHTML = `
    <form id="studentForm" novalidate>
      ${
        isEdit
          ? `<p class="form-note">
               Only the fields you change are sent to
               <span class="mono">PUT /update/${esc(id)}</span>.
             </p>`
          : ""
      }

      <div class="field" data-field="id">
        <label for="f-id">
          Student ID <small>e.g. S011</small>
        </label>
        <input
          id="f-id"
          name="id"
          value="${esc(id)}"
          ${isEdit ? "disabled" : ""}
          autocomplete="off"
          spellcheck="false"
          class="mono"
        />
        <div class="err"></div>
      </div>

      <div class="field" data-field="name">
        <label for="f-name">
          Full name <small>letters &amp; spaces</small>
        </label>
        <input
          id="f-name"
          name="name"
          value="${value("name")}"
          autocomplete="off"
        />
        <div class="err"></div>
      </div>

      <div class="field" data-field="email">
        <label for="f-email">Email</label>
        <input
          id="f-email"
          name="email"
          type="email"
          value="${value("email")}"
          autocomplete="off"
        />
        <div class="err"></div>
      </div>

      <div class="field" data-field="course">
        <label for="f-course">Course</label>
        <input
          id="f-course"
          name="course"
          value="${value("course")}"
          list="courseList"
          autocomplete="off"
        />
        <datalist id="courseList">
          ${
            [...new Set(toList(state.all).map((item) => item.course))]
              .filter(Boolean)
              .map((course) => `<option value="${esc(course)}">`)
              .join("")
          }
        </datalist>
        <div class="err"></div>
      </div>

      <div class="field-row">
        <div class="field" data-field="age">
          <label for="f-age">Age</label>
          <input
            id="f-age"
            name="age"
            type="number"
            inputmode="numeric"
            min="1"
            max="100"
            value="${value("age")}"
          />
          <div class="err"></div>
        </div>

        <div class="field" data-field="marks">
          <label for="f-marks">
            Marks <small>0–100</small>
          </label>
          <input
            id="f-marks"
            name="marks"
            type="number"
            inputmode="numeric"
            min="0"
            max="100"
            value="${value("marks")}"
          />
          <div class="err"></div>
        </div>
      </div>

      <div class="grade-preview" id="gradePreview"></div>
      <button type="submit" hidden></button>
    </form>`;

  $("#drawerFoot").innerHTML = `
    <button class="btn" data-act="${isEdit ? "cancel-edit" : "close"}" type="button">
      Cancel
    </button>
    <button class="btn primary" data-act="save" type="button">
      ${isEdit ? "Save changes" : "Create student"}
    </button>`;

  const form = $("#studentForm");

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    submitForm();
  });

  form.addEventListener("input", (event) => {
    if (event.target.name) clearFieldError(event.target.name);
    if (event.target.name === "marks") updateGradePreview();
  });

  updateGradePreview();

  setTimeout(() => {
    (isEdit ? $("#f-name") : $("#f-id")).focus();
  }, 260);
}

function updateGradePreview() {
  const raw = $("#f-marks")?.value;
  const marks = Number(raw);

  $("#gradePreview").innerHTML =
    raw !== "" && Number.isFinite(marks) && marks >= 0 && marks <= 100
      ? `Grade will be ${gradeChip(gradeOf(marks))}`
      : "";
}

function setFieldError(name, message) {
  const field = $(`.field[data-field="${name}"]`);
  if (!field) return false;

  field.classList.add("invalid");
  $(".err", field).textContent = message;
  return true;
}

function clearFieldError(name) {
  const field = $(`.field[data-field="${name}"]`);
  if (!field) return;

  field.classList.remove("invalid");
  $(".err", field).textContent = "";
}

/* Client-side checks mirror the Pydantic Student model. */
function validate(values) {
  const errors = {};

  if (!values.id.trim()) {
    errors.id = "ID is required.";
  }

  const name = values.name.trim();
  if (name.length < 2 || name.length > 50) {
    errors.name = "Name must be 2–50 characters.";
  } else if (!/^[\p{L} ]+$/u.test(name)) {
    errors.name = "Name must contain only letters and spaces.";
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email.trim())) {
    errors.email = "Enter a valid email address.";
  }

  if (!values.course.trim()) {
    errors.course = "Course is required.";
  } else if (values.course.trim().length > 50) {
    errors.course = "Course must be 50 characters or fewer.";
  }

  const age = Number(values.age);
  if (
    values.age === "" ||
    !Number.isInteger(age) ||
    age < 1 ||
    age > 100
  ) {
    errors.age = "Age must be 1–100.";
  }

  const marks = Number(values.marks);
  if (
    values.marks === "" ||
    !Number.isInteger(marks) ||
    marks < 0 ||
    marks > 100
  ) {
    errors.marks = "Marks must be 0–100.";
  }

  return errors;
}

async function submitForm() {
  const { mode, id, student } = state.drawer;
  const isEdit = mode === "edit";
  const form = $("#studentForm");

  const values = Object.fromEntries(
    ["id", "name", "email", "course", "age", "marks"].map((key) => [
      key,
      form.elements[key].value,
    ])
  );

  if (isEdit) values.id = id;

  $$(".field", form).forEach((field) => {
    clearFieldError(field.dataset.field);
  });

  const errors = validate(values);

  if (Object.keys(errors).length) {
    Object.entries(errors).forEach(([key, message]) => {
      setFieldError(key, message);
    });
    form.querySelector(".field.invalid input")?.focus();
    return;
  }

  const payload = {
    id: values.id.trim(),
    name: values.name.trim(),
    email: values.email.trim(),
    course: values.course.trim(),
    age: Number(values.age),
    marks: Number(values.marks),
  };
    const saveButton = $('[data-act="save"]');
  saveButton.disabled = true;

  try {
    if (isEdit) {
      const changes = {};

      for (const key of ["name", "email", "course", "age", "marks"]) {
        if (payload[key] !== student[key]) {
          changes[key] = payload[key];
        }
      }

      if (!Object.keys(changes).length) {
        toast("Nothing changed.");
        renderView(id, student);
        return;
      }

      const result = await api(
        "PUT",
        `/update/${encodeURIComponent(id)}`,
        changes
      );

      toast(`Updated ${result.student?.name ?? id}.`);
      await refresh();
      renderView(id, result.student ?? { ...student, ...changes });
    } else {
      const result = await api("POST", "/create", payload);

      toast(
        `Created ${result.student?.name ?? payload.name} · grade ${
          result.student?.grade ?? gradeOf(payload.marks)
        }.`
      );

      closeDrawer();
      state.page = 1;
      await refresh();
    }
  } catch (err) {
    if (err.status === 422) {
      const errorsFromApi = fieldErrors(err.detail);
      let displayed = false;

      for (const [key, message] of Object.entries(errorsFromApi)) {
        displayed = setFieldError(key, message) || displayed;
      }

      if (!displayed) toastError(err);
    } else if (err.status === 400 && !isEdit) {
      setFieldError("id", err.message);
    } else {
      toastError(err);
    }
  } finally {
    if (document.body.contains(saveButton)) {
      saveButton.disabled = false;
    }
  }
}

/* ───────────── Delete ───────────── */
function confirmDelete(id, name) {
  const dialog = $("#confirmDialog");

  $("#confirmText").innerHTML = `
    This permanently removes
    <strong>${esc(name || id)}</strong>
    (<span class="mono">${esc(id)}</span>)
    from <span class="mono">students.json</span>.`;

  dialog.showModal();

  $("#confirmOk").onclick = async () => {
    const deleteButton = $("#confirmOk");
    deleteButton.disabled = true;

    try {
      const result = await api(
        "DELETE",
        `/delete/${encodeURIComponent(id)}`
      );

      toast(result?.message ?? `Deleted ${id}.`);
      dialog.close();

      if (state.drawer.id === id) closeDrawer();

      await refresh();
    } catch (err) {
      dialog.close();
      toastError(err);
    } finally {
      deleteButton.disabled = false;
    }
  };
}

$("#confirmCancel").addEventListener("click", () => {
  $("#confirmDialog").close();
});

/* ───────────── Events ───────────── */
$("#rows").addEventListener("click", (event) => {
  const row = event.target.closest("tr[data-id]");
  if (!row) return;

  const id = row.dataset.id;
  const action = event.target.closest("button")?.dataset.act;
  const student = { ...state.all[id], id };

  if (action === "edit") {
    renderForm("edit", id, state.all[id] ?? {});
    openDrawer();
  } else if (action === "delete") {
    confirmDelete(id, student.name);
  } else {
    showStudent(id);
  }
});

$("#rows").addEventListener("keydown", (event) => {
  if (
    (event.key === "Enter" || event.key === " ") &&
    event.target.matches("tr[data-id]")
  ) {
    event.preventDefault();
    showStudent(event.target.dataset.id);
  }
});

$("#drawerFoot").addEventListener("click", (event) => {
  const action = event.target.closest("button")?.dataset.act;
  const { id, student } = state.drawer;

  if (action === "edit") {
    renderForm("edit", id, student);
  } else if (action === "delete") {
    confirmDelete(id, student?.name);
  } else if (action === "save") {
    submitForm();
  } else if (action === "cancel-edit") {
    renderView(id, student);
  } else if (action === "close") {
    closeDrawer();
  }
});

$("#closeDrawer").addEventListener("click", closeDrawer);
$("#scrim").addEventListener("click", closeDrawer);

document.addEventListener("keydown", (event) => {
  if (
    event.key === "Escape" &&
    $("#drawer").classList.contains("open") &&
    !$("#confirmDialog").open
  ) {
    closeDrawer();
  }
});

$("#newBtn").addEventListener("click", () => {
  renderForm("create");
  openDrawer();
});

$("#lookupForm").addEventListener("submit", (event) => {
  event.preventDefault();

  const id = $("#lookupId").value.trim();
  if (id) showStudent(id);
});

$("#courseFilter").addEventListener("change", (event) => {
  state.course = event.target.value;
  state.page = 1;
  loadTable();
});

$("#sortBy").addEventListener("change", (event) => {
  state.sortBy = event.target.value;
  state.page = 1;
  syncOrder();
  loadTable();
});

$$(".seg button").forEach((button) => {
  button.addEventListener("click", () => {
    state.order = button.dataset.order;
    syncOrder();

    if (state.sortBy) {
      state.page = 1;
      loadTable();
    }
  });
});

function syncOrder() {
  $$(".seg button").forEach((button) => {
    button.setAttribute(
      "aria-pressed",
      String(button.dataset.order === state.order)
    );
    button.disabled = !state.sortBy;
  });
}

/* Pagination */
$("#pageSize").value = String(state.limit);

$("#pageSize").addEventListener("change", (event) => {
  state.limit = Number(event.target.value);
  store.set("registry.limit", state.limit);
  state.page = 1;
  loadTable();
});

$("#prevPage").addEventListener("click", () => {
  if (state.page > 1) {
    state.page--;
    loadTable();
  }
});

$("#nextPage").addEventListener("click", () => {
  const maxPages = Math.max(1, Math.ceil(state.total / state.limit));
  if (state.page < maxPages) {
    state.page++;
    loadTable();
  }
});

/* API connection */
const apiInput = $("#apiBase");
apiInput.value = state.base;

function reconnect() {
  state.base = apiInput.value.trim() || "http://127.0.0.1:8000";
  apiInput.value = state.base;
  store.set("registry.api", state.base);

  $("#connStatus").textContent = "Connecting…";
  state.page = 1;
  refresh();
}

apiInput.addEventListener("keydown", (event) => {
  if (event.key === "Enter") reconnect();
});

$("#reconnect").addEventListener("click", reconnect);

/* ───────────── Theme ───────────── */
const savedTheme = store.get("registry.theme", "");

if (savedTheme === "dark" || savedTheme === "light") {
  document.documentElement.dataset.theme = savedTheme;
}

$("#themeToggle").addEventListener("click", () => {
  const current =
    document.documentElement.dataset.theme ||
    (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");

  const next = current === "dark" ? "light" : "dark";

  document.documentElement.dataset.theme = next;
  store.set("registry.theme", next);
});

/* ───────────── Boot ───────────── */
syncOrder();
refresh();