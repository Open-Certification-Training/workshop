
/* ========================================
   Question Authoring Tool
   Batch changes are staged in browser memory.
   The repository is only written when the
   changeset's "Write Changes to Files" action
   is confirmed.
======================================== */

let projectFolder = null;
let questionFiles = [];
let allQuestions = [];
let folderList = [];
let selectedQuestion = null;
let editingQuestion = false;
let previousSelectedQuestion = null;
let credlyEntryCount = 1;

/* ---------- Start the app ---------- */

document.addEventListener("DOMContentLoaded", () => {
  document.querySelectorAll("[data-open-editor]").forEach(button => {
    button.addEventListener("click", showEditor);
  });
  document.querySelector("[data-show-landing]").addEventListener("click", showLanding);
  document.querySelectorAll(
    ".site-header a[href^='#']:not([data-account-route]), .site-footer a[href^='#']"
  )
    .forEach(link => link.addEventListener("click", showLanding));
  window.addEventListener("hashchange", handleAccountNavigation);

  document.getElementById("sign-in-form")
    .addEventListener("submit", handleSignInPreviewSubmit);
  document.getElementById("create-account-form")
    .addEventListener("submit", handleCreateAccountPreviewSubmit);
  document.getElementById("forgot-password-form")
    .addEventListener("submit", handleForgotPasswordPreviewSubmit);

  const createPassword = document.getElementById("create-password");
  const confirmPassword = document.getElementById("confirm-password");
  createPassword.addEventListener("input", validatePasswordConfirmation);
  confirmPassword.addEventListener("input", validatePasswordConfirmation);

  document.querySelectorAll(".credly-entry").forEach(bindCredlyEntry);
  document.getElementById("add-credly-entry")
    .addEventListener("click", addCredlyEntry);

  document.getElementById("open-project-btn").addEventListener("click", openProject);
  document.getElementById("change-project-btn").addEventListener("click", resetProject);

  document.getElementById("question-search").addEventListener("input", displayQuestions);
  document.getElementById("status-filter").addEventListener("change", displayQuestions);
  document.getElementById("topic-file-select").addEventListener("change", displayQuestions);

  document.getElementById("new-question-btn").addEventListener("click", startNewQuestion);
  document.getElementById("edit-question-btn").addEventListener("click", editSelectedQuestion);
  document.getElementById("save-question-btn").addEventListener("click", editSelectedQuestion);
  document.getElementById("mark-removal-btn").addEventListener("click", markSelectedForRemoval);
  document.getElementById("apply-changeset-btn").addEventListener("click", writeChanges);

  document.getElementById("question-form").addEventListener("submit", saveQuestion);
  document.getElementById("cancel-question-btn").addEventListener("click", cancelQuestionForm);
  document.getElementById("cancel-form-btn").addEventListener("click", cancelQuestionForm);

  handleAccountNavigation();
});

function showEditor() {
  clearAccountRouteHash();
  hideSection("landing-view");
  hideSection("account-view");
  showSection("editor-app");
  clearAccountForms();
  clearMessage("feature-notice");
  document.title = "Question Authoring Tool | Workshop";
  window.scrollTo(0, 0);
}

function showLanding() {
  clearAccountRouteHash();
  hideSection("editor-app");
  hideSection("account-view");
  showSection("landing-view");
  clearAccountForms();
  clearMessage("feature-notice");
  document.title = "Workshop | Open Certification Training";
}

function clearAccountRouteHash() {
  const accountPages = ["sign-in", "create-account", "forgot-password"];
  if (!accountPages.includes(window.location.hash.slice(1))) return;

  window.history.replaceState(
    null,
    "",
    `${window.location.pathname}${window.location.search}#home`
  );
}

function handleAccountNavigation() {
  const page = window.location.hash.slice(1);
  const accountPages = ["sign-in", "create-account", "forgot-password"];

  if (accountPages.includes(page)) {
    showAccountPage(page);
  } else if (!document.getElementById("account-view").hidden) {
    showLanding();
  }
}

function showAccountPage(page) {
  hideSection("landing-view");
  hideSection("editor-app");
  showSection("account-view");
  clearMessage("feature-notice");
  clearAccountForms();

  document.querySelectorAll("[data-account-page]").forEach(section => {
    section.hidden = section.dataset.accountPage !== page;
  });

  const pageTitles = {
    "sign-in": "Sign In",
    "create-account": "Create Account",
    "forgot-password": "Forgot Password"
  };
  document.title = `${pageTitles[page]} | Workshop`;
  window.scrollTo(0, 0);
}

function clearAccountForms() {
  const accountView = document.getElementById("account-view");
  if (!accountView) return;

  accountView.querySelectorAll("form").forEach(form => form.reset());
  accountView.querySelectorAll(".account-notice").forEach(notice => {
    notice.textContent = "";
    notice.hidden = true;
  });
  clearCredlyNotices();

  const confirmPassword = document.getElementById("confirm-password");
  if (confirmPassword) confirmPassword.setCustomValidity("");
}

function bindCredlyEntry(entry) {
  entry.querySelector(".credly-verify-button").addEventListener("click", () => {
    const certification = entry.querySelector('[data-credly-field="certification"]');
    const badgeUrl = entry.querySelector('[data-credly-field="badge-url"]');
    if (!certification.reportValidity() || !badgeUrl.reportValidity()) return;

    entry.querySelector(".credly-inline-notice").hidden = false;
  });
}

function addCredlyEntry() {
  const template = document.getElementById("credly-entry-template");
  const entry = template.content.firstElementChild.cloneNode(true);
  const index = ++credlyEntryCount;

  entry.querySelectorAll("[data-credly-field]").forEach(input => {
    const previousId = input.id;
    input.id = `credly-${input.dataset.credlyField}-${index}`;
    const label = entry.querySelector(`label[for="${previousId}"]`);
    if (label) label.htmlFor = input.id;
  });

  document.getElementById("credly-entries").appendChild(entry);
  bindCredlyEntry(entry);
}

function clearCredlyNotices() {
  document.querySelectorAll(".credly-inline-notice").forEach(notice => {
    notice.hidden = true;
  });
}

function validatePasswordConfirmation() {
  const password = document.getElementById("create-password").value;
  const confirmation = document.getElementById("confirm-password");
  confirmation.setCustomValidity(
    confirmation.value && confirmation.value !== password
      ? "Passwords do not match."
      : ""
  );
}

function handleSignInPreviewSubmit(event) {
  event.preventDefault();
  event.currentTarget.reset();
  showMessage(
    "sign-in-notice",
    "Sign-in is not available yet. Your credentials were not sent or saved."
  );
  showSection("sign-in-notice");
}

function handleCreateAccountPreviewSubmit(event) {
  event.preventDefault();
  validatePasswordConfirmation();

  const form = event.currentTarget;
  if (!form.reportValidity()) return;

  form.reset();
  document.getElementById("confirm-password").setCustomValidity("");
  clearCredlyNotices();
  showMessage(
    "create-account-notice",
    "Account creation is not available yet. Your information was not sent or saved."
  );
  showSection("create-account-notice");
}

function handleForgotPasswordPreviewSubmit(event) {
  event.preventDefault();
  event.currentTarget.reset();
  showMessage(
    "forgot-password-notice",
    "Password reset is not available yet. No reset email was sent."
  );
  showSection("forgot-password-notice");
}

/* ---------- Section and message helpers ---------- */

function showSection(id) {
  const element = document.getElementById(id);
  if (element) element.hidden = false;
}

function hideSection(id) {
  const element = document.getElementById(id);
  if (element) element.hidden = true;
}

function showMessage(id, message) {
  const element = document.getElementById(id);
  if (element) element.textContent = message;
}

function clearMessage(id) {
  showMessage(id, "");
}

/* ---------- Open and scan a project ---------- */

async function openProject() {
  if (!window.showDirectoryPicker) {
    showMessage(
      "project-message",
      "Please use a browser that supports selecting local folders, such as Chrome or Edge."
    );
    return;
  }

  try {
    projectFolder = await window.showDirectoryPicker();

    questionFiles = [];
    allQuestions = [];
    folderList = [];
    selectedQuestion = null;
    previousSelectedQuestion = null;
    editingQuestion = false;

    await scanFolder(projectFolder, "");

    document.getElementById("project-name").textContent = projectFolder.name;
    document.getElementById("project-path").textContent =
      "Local project folder · changes are staged in this browser session";

    hideSection("welcome-screen");
    showSection("workspace");
    hideSection("question-form-section");
    hideSection("question-details");
    showSection("details-placeholder");

    document.getElementById("question-search").value = "";
    document.getElementById("status-filter").value = "all";

    fillDomainDropdown();
    displayQuestions();
    renderChangeset();
    clearMessage("project-message");

    console.log("Project opened:", projectFolder.name);
    console.log("Question files:", questionFiles.length);
    console.log("Questions:", allQuestions.length);
  } catch (error) {
    if (error.name !== "AbortError") {
      console.error("Could not open project:", error);
      showMessage(
        "project-message",
        "Could not open the folder. Check the browser console for details."
      );
    }
  }
}

async function scanFolder(folder, parentPath) {
  folderList.push({
    path: parentPath,
    name: folder.name || projectFolder.name,
    handle: folder
  });

  for await (const entry of folder.values()) {
    const path = parentPath ? `${parentPath}/${entry.name}` : entry.name;

    if (entry.kind === "directory") {
      await scanFolder(entry, path);
      continue;
    }

    if (entry.kind !== "file" || !entry.name.toLowerCase().endsWith(".json")) {
      continue;
    }

    if (["package.json", "package-lock.json"].includes(entry.name)) {
      continue;
    }

    try {
      const file = await entry.getFile();
      const text = await file.text();
      const data = JSON.parse(text);
      const questions = getQuestionsFromFile(data);

      if (!questions.length) continue;

      const questionFile = {
        name: entry.name,
        path,
        handle: entry,
        originalData: data,
        originalText: text,
        questions
      };

      questionFiles.push(questionFile);

      questions.forEach((question, index) => {
        allQuestions.push({
          question: structuredClone(question),
          originalQuestion: structuredClone(question),
          file: questionFile,
          index,
          status: "active",
          changeType: null,
          domain: findDomain(path, question),
          objective: findObjective(path, question)
        });
      });
    } catch (error) {
      console.warn("Could not read JSON file:", path, error);
    }
  }
}

/* ---------- Read supported question formats ---------- */

function getQuestionsFromFile(data) {
  if (data && !Array.isArray(data) && data.questionText) {
    return [data];
  }

  if (data && Array.isArray(data.question)) return data.question;
  if (data && Array.isArray(data.questions)) return data.questions;

  if (Array.isArray(data)) {
    return data.filter(question => question && question.questionText);
  }

  return [];
}

/* Repository files keep topic and difficulty inside a meta block; the app's
   own form writes them at the top level. Read whichever is present. */
function getQuestionTopic(question) {
  return question.topic || (question.meta && question.meta.topic) || "";
}

function getQuestionDifficulty(question) {
  return question.difficulty || (question.meta && question.meta.difficulty) || "";
}

/* ---------- Detect domain and objective ---------- */

function findDomain(path, question) {
  if (question.domainId) return question.domainId;

  for (const part of path.split("/")) {
    const match = part.match(/^(\d+\.0)(?:-|$)/);
    if (match) return match[1];
  }

  return "Unknown";
}

function findObjective(path, question) {
  if (question.objectiveId) return question.objectiveId;

  for (const part of path.split("/")) {
    // Domain folders (5.0-...) also look numeric; skip them so the objective
    // folder underneath is the one that matches.
    if (/^\d+\.0(?:-|$)/.test(part)) continue;

    const match = part.match(/^(\d+\.\d+)(?:-|$)/);
    if (match) return match[1];
  }

  return "Other";
}

/* ---------- Domain filter ---------- */

function fillDomainDropdown() {
  const dropdown = document.getElementById("topic-file-select");
  const selectedValue = dropdown.value;

  dropdown.innerHTML = "";

  const allOption = document.createElement("option");
  allOption.value = "";
  allOption.textContent = "All domains";
  dropdown.appendChild(allOption);

  const domains = [...new Set(allQuestions.map(item => item.domain))]
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));

  for (const domain of domains) {
    const option = document.createElement("option");
    option.value = domain;
    option.textContent = `Domain ${domain}`;
    dropdown.appendChild(option);
  }

  dropdown.value = domains.includes(selectedValue) ? selectedValue : "";
}

/* ---------- Question library ---------- */

function displayQuestions() {
  const list = document.getElementById("question-list");
  const searchText = document.getElementById("question-search").value
    .trim().toLowerCase();
  const statusFilter = document.getElementById("status-filter").value;
  const selectedDomain = document.getElementById("topic-file-select").value;

  list.innerHTML = "";
  const groups = {};

  for (const item of allQuestions) {
    const question = item.question;
    const questionText = question.questionText || question.text || "";

    const searchableText = [
      questionText,
      getQuestionTopic(question),
      item.domain,
      item.objective
    ].join(" ").toLowerCase();

    if (searchText && !searchableText.includes(searchText)) continue;
    if (statusFilter !== "all" && statusFilter !== item.status) continue;
    if (selectedDomain && selectedDomain !== item.domain) continue;

    const groupName = `${item.domain} / ${item.objective}`;
    if (!groups[groupName]) groups[groupName] = [];
    groups[groupName].push(item);
  }

  const groupNames = Object.keys(groups).sort((a, b) =>
    a.localeCompare(b, undefined, { numeric: true })
  );

  let visibleCount = 0;

  for (const groupName of groupNames) {
    const heading = document.createElement("h3");
    heading.textContent = groupName;
    list.appendChild(heading);

    for (const item of groups[groupName]) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "question-item";

      if (selectedQuestion === item) button.classList.add("is-selected");
      if (item.changeType === "removed") button.classList.add("is-marked-removal");

      const title = document.createElement("span");
      title.className = "question-item-title";
      title.textContent =
        getQuestionTopic(item.question) ||
        item.question.questionText ||
        item.question.text ||
        "Untitled question";
        
      button.append(title);

      if (item.changeType === "removed") {
        const status = document.createElement("span");
        status.className = "status-badge";
        status.textContent = "removed";
        status.dataset.status = "removed";
        button.append(status);
      }

      button.addEventListener("click", () => showQuestion(item));
      list.appendChild(button);
      visibleCount++;
    }
  }

  document.getElementById("question-count").textContent =
    `${visibleCount} ${visibleCount === 1 ? "question" : "questions"}`;

  if (!visibleCount) {
    const empty = document.createElement("p");
    empty.className = "empty-state";
    empty.textContent = "No questions found. Try changing your search or filters.";
    list.appendChild(empty);
  }
}

/* ---------- Question details ---------- */

function showQuestion(item) {
  selectedQuestion = item;
  const question = item.question;

  const statusBadge = document.getElementById("detail-status");
  const removed = item.changeType === "removed";
  statusBadge.hidden = !removed;
  statusBadge.textContent = removed ? "Marked for removal" : "";
  statusBadge.dataset.status = removed ? "removed" : "";

  document.getElementById("detail-question-title").textContent =
    getQuestionTopic(question) || "Question details";

  document.getElementById("detail-exam-id").textContent = question.examId || "—";
  document.getElementById("detail-domain-id").textContent = question.domainId || item.domain || "—";
  document.getElementById("detail-objective-id").textContent = question.objectiveId || item.objective || "—";
  document.getElementById("detail-topic").textContent = getQuestionTopic(question) || "—";
  document.getElementById("detail-difficulty").textContent = getQuestionDifficulty(question) || "—";
  document.getElementById("detail-question-text").textContent =
    question.questionText || question.text || "";

  displayAnswerOptions(question);

  const removalButton = document.getElementById("mark-removal-btn");
  const editButton = document.getElementById("edit-question-btn");
  const saveButton = document.getElementById("save-question-btn");

  removalButton.textContent = item.changeType === "removed"
    ? "Undo Removal"
    : "Mark for Removal";

  const isRemoved = item.changeType === "removed";
  editButton.disabled = isRemoved;
  saveButton.disabled = isRemoved;

  showSection("question-details");
  hideSection("details-placeholder");
  hideSection("question-form-section");
  displayQuestions();
}

/* Question files store options either as { id, text } objects or as plain
   strings, with correctAnswers holding ids in the first case and answer text
   in the second. Reduce both to { id, text } plus matching ids. */
function normalizeOptions(question) {
  const rawOptions = question.answerOptions || question.options || [];

  const options = rawOptions.map((option, index) => {
    const fallbackId = String.fromCharCode(97 + index);
    if (typeof option === "string") return { id: fallbackId, text: option };
    return { id: option.id || fallbackId, text: option.text || "" };
  });

  const rawCorrect = question.correctAnswers ||
    (question.correctAnswer ? [question.correctAnswer] : []);

  const correctAnswers = rawCorrect.map(answer => {
    const value = typeof answer === "string"
      ? answer
      : (answer && (answer.id || answer.text));
    const match = options.find(option =>
      option.id === value || option.text === value
    );
    return match ? match.id : value;
  });

  return { options, correctAnswers };
}

function displayAnswerOptions(question) {
  const container = document.getElementById("detail-answer-options");
  const correctContainer = document.getElementById("detail-correct-answers");

  container.innerHTML = "";
  correctContainer.textContent = "";

  const { options, correctAnswers } = normalizeOptions(question);

  for (const option of options) {
    const row = document.createElement("div");
    row.className = "answer-option";

    const label = document.createElement("span");
    label.className = "option-label";
    label.textContent = option.id.toUpperCase();

    const text = document.createElement("span");
    text.className = "option-text";
    text.textContent = option.text;

    row.append(label, text);

    if (correctAnswers.includes(option.id)) row.classList.add("is-correct");
    container.appendChild(row);
  }

  const correctTexts = options
    .filter(option => correctAnswers.includes(option.id))
    .map(option => `${option.id}. ${option.text}`);

  correctContainer.textContent = correctTexts.length
    ? correctTexts.join(", ")
    : "No correct answer selected";
}

/* ---------- New question form ---------- */


function startNewQuestion() {
  console.log("Opening new question form");

  previousSelectedQuestion = selectedQuestion;
  selectedQuestion = null;
  editingQuestion = false;

  const form = document.getElementById("question-form");
  const formSection = document.getElementById("question-form-section");

  if (!form || !formSection) {
    console.error("Question form or form section was not found.");
    return;
  }

  form.reset();

  document.getElementById("question-form-title").textContent =
    "Create New Question";

  document.getElementById("exam-id").value = "N10-009";
  document.getElementById("form-message").textContent = "";

  const selectedDomain =
    document.getElementById("topic-file-select").value;

  if (selectedDomain) {
    document.getElementById("domain-id").value = selectedDomain;
  }

  // Hide the details view and reveal the entire form.
  document.getElementById("question-details").hidden = true;
  document.getElementById("details-placeholder").hidden = true;
  document.getElementById("workspace").hidden = true;

  formSection.hidden = false;
  formSection.style.display = "block";

  // Move the form into the visible part of the page.
  formSection.scrollIntoView({
    behavior: "auto",
    block: "start"
  });

  console.log("Question form visible:", !formSection.hidden);
  console.log("Form fields:", form.querySelectorAll("input, textarea, select").length);
}


/* ---------- Edit an existing question ---------- */

function editSelectedQuestion() {
  if (!selectedQuestion || selectedQuestion.changeType === "removed") return;

  editingQuestion = true;
  previousSelectedQuestion = selectedQuestion;

  const question = selectedQuestion.question;
  const { options, correctAnswers } = normalizeOptions(question);

  document.getElementById("question-form").reset();
  document.getElementById("question-form-title").textContent = "Edit Question";
  document.getElementById("exam-id").value = question.examId || "N10-009";
  document.getElementById("domain-id").value = question.domainId || "";
  document.getElementById("objective-id").value = question.objectiveId || "";
  document.getElementById("topic").value = getQuestionTopic(question);
  document.getElementById("difficulty").value = getQuestionDifficulty(question) || "medium";
  document.getElementById("question-text").value =
    question.questionText || question.text || "";
  document.getElementById("form-message").textContent = "";

  for (const id of ["a", "b", "c", "d"]) {
    document.getElementById(`option-${id}-text`).value = "";
    document.getElementById(`correct-${id}`).checked = false;
  }

  for (const option of options) {
    const input = document.getElementById(`option-${option.id}-text`);
    if (input) input.value = option.text || "";
  }

  for (const answerId of correctAnswers) {
    const checkbox = document.getElementById(`correct-${answerId}`);
    if (checkbox) checkbox.checked = true;
  }
  
  hideSection("question-details");
  hideSection("details-placeholder");
  
  // Hide the workspace while editing
  document.getElementById("workspace").hidden = true;
  
  // Show the complete edit form
  const formSection = document.getElementById("question-form-section");
  formSection.hidden = false;
  formSection.style.display = "block";
  
  formSection.scrollIntoView({
    behavior: "auto",
    block: "start"
});
}

/* ---------- Read and validate form ---------- */

function readQuestionForm() {
  const question = {
    examId: document.getElementById("exam-id").value.trim(),
    domainId: document.getElementById("domain-id").value.trim(),
    objectiveId: document.getElementById("objective-id").value.trim(),
    topic: document.getElementById("topic").value.trim(),
    questionText: document.getElementById("question-text").value.trim(),
    answerOptions: [],
    correctAnswers: [],
    difficulty: document.getElementById("difficulty").value
  };

  for (const id of ["a", "b", "c", "d"]) {
    const text = document.getElementById(`option-${id}-text`).value.trim();
    const correct = document.getElementById(`correct-${id}`).checked;

    if (text) question.answerOptions.push({ id, text });
    if (text && correct) question.correctAnswers.push(id);
  }

  return question;
}

function validateQuestion(question) {
  if (!question.examId || !question.domainId ||
      !question.objectiveId || !question.topic || !question.questionText) {
    return "Complete all required question fields.";
  }

  if (question.answerOptions.length < 2) {
    return "Enter at least two answer options.";
  }

  if (!question.correctAnswers.length) {
    return "Select at least one correct answer.";
  }

  const questionText = (question.questionText || "").trim();
  const duplicate = allQuestions.some(item =>
    item !== selectedQuestion &&
    item.changeType !== "removed" &&
    (item.question.questionText || item.question.text || "").trim() === questionText
  );

  if (duplicate) return "That question already exists in this project.";

  return "";
}

/* ---------- Save as a staged change ---------- */

function saveQuestion(event) {
  event.preventDefault();

  const question = readQuestionForm();
  const validationMessage = validateQuestion(question);

  if (validationMessage) {
    showMessage("form-message", validationMessage);
    return;
  }

  if (editingQuestion && selectedQuestion) {
    const item = selectedQuestion;
    item.question = question;
    item.domain = findDomain(item.file ? item.file.path : "", question);
    item.objective = findObjective(item.file ? item.file.path : "", question);

    if (item.changeType !== "added") {
      item.changeType = questionsEqual(item.originalQuestion, question)
        ? null
        : "modified";
    }

    item.status = "active";
    selectedQuestion = item;
  } else {
    const item = {
      question,
      originalQuestion: null,
      file: null,
      index: -1,
      status: "active",
      changeType: "added",
      domain: question.domainId || "Unknown",
      objective: question.objectiveId || "Other"
    };

    allQuestions.push(item);
    selectedQuestion = item;
  }

  editingQuestion = false;
  previousSelectedQuestion = null;
  
  // Hide the form and return to the main workspace
  hideSection("question-form-section");
  document.getElementById("question-form-section").style.display = "";
  showSection("workspace");

  // Refresh the library and changeset
  fillDomainDropdown();
  renderChangeset();
  displayQuestions();
  
  // Show the library placeholder until a question is selected
  document.getElementById("question-details").hidden = true;
  document.getElementById("details-placeholder").hidden = false;

  // Confirm the change was staged
  showMessage("changeset-message",
    "Question added to the changeset. Your repository files have not been written yet."
  );
}

function questionsEqual(first, second) {
  return JSON.stringify(first) === JSON.stringify(second);
}

/* ---------- Changeset panel ---------- */

function getChangeset() {
  return allQuestions.filter(item => item.changeType);
}

function questionLabel(item) {
  return getQuestionTopic(item.question) ||
    item.question.questionText ||
    item.question.text ||
    "Untitled question";
}

function renderChangeset() {
  const list = document.getElementById("changeset-list");
  const count = document.getElementById("changeset-count");
  const applyButton = document.getElementById("apply-changeset-btn");
  const changes = getChangeset();

  list.innerHTML = "";
  count.textContent = `${changes.length} ${changes.length === 1 ? "change" : "changes"}`;
  applyButton.disabled = !changes.length;
  showMessage("changeset-message", "");

  if (!changes.length) {
    const empty = document.createElement("p");
    empty.id = "changeset-empty";
    empty.className = "empty-state";
    empty.textContent = "No changes staged. Add or edit a question to start a batch.";
    list.appendChild(empty);
    return;
  }

  for (const item of changes) {
    const row = document.createElement("div");
    row.className = "changeset-item";

    const info = document.createElement("div");
    info.className = "changeset-item-info";

    const type = document.createElement("span");
    type.className = `changeset-type changeset-${item.changeType}`;
    type.textContent = {
        added: "Added",
        modified: "Modified",
        removed: "Marked for removal"
    }[item.changeType] || item.changeType;

    const title = document.createElement("strong");
    title.textContent = questionLabel(item);

    info.append(type, title);

    const undoButton = document.createElement("button");
    undoButton.type = "button";
    undoButton.className = "secondary-button changeset-undo";
    undoButton.textContent = item.changeType === "removed" ? "Undo removal" : "Discard change";
    undoButton.addEventListener("click", () => undoChange(item));

    row.append(info, undoButton);
    list.appendChild(row);
  }
}

/* ---------- Write staged changes back to the repository ---------- */

function rebuildFileData(file, questions) {
  const data = file.originalData;

  if (!data) return questions.length === 1 ? questions[0] : questions;
  if (Array.isArray(data)) return questions;
  if (Array.isArray(data.question)) return { ...data, question: questions };
  if (Array.isArray(data.questions)) return { ...data, questions: questions };

  // A file holding a single question object cannot carry a list.
  return questions.length === 1 ? questions[0] : data;
}

function fileSupportsQuestionList(file) {
  const data = file.originalData;
  if (!data) return false;
  return Array.isArray(data) ||
    Array.isArray(data.question) ||
    Array.isArray(data.questions);
}

function detectIndent(text) {
  // Files are rooted at either an object or an array; both put the indent on
  // the second line.
  const match = String(text || "").match(/^[\[{]\s*\n([ \t]+)/);
  return match ? match[1] : "  ";
}

/* New files follow the indentation the repository already uses. */
function preferredIndent() {
  const counts = new Map();

  for (const file of questionFiles) {
    if (!file.originalText) continue;
    const indent = detectIndent(file.originalText);
    counts.set(indent, (counts.get(indent) || 0) + 1);
  }

  let best = "  ";
  let bestCount = 0;

  for (const [indent, count] of counts) {
    if (count > bestCount) {
      best = indent;
      bestCount = count;
    }
  }

  return best;
}

function findAppendTarget(item) {
  const candidates = questionFiles.filter(file =>
    fileSupportsQuestionList(file) &&
    findDomain(file.path, {}) === item.domain &&
    findObjective(file.path, {}) === item.objective
  );

  if (!candidates.length) return null;

  // Prefer a file that already holds this topic, then fall back to a stable path order.
  const topic = getQuestionTopic(item.question);
  const sameTopic = candidates.find(file =>
    file.questions.some(question => getQuestionTopic(question) === topic)
  );

  if (sameTopic) return sameTopic;

  return candidates.sort((a, b) => a.path.localeCompare(b.path))[0];
}

/* Repository files hold one question each and are named after the topic, so a
   question with no file to join gets a new file in its objective folder. */
function toFileStem(text) {
  const words = String(text || "").split(/[^A-Za-z0-9]+/).filter(Boolean);
  if (!words.length) return "Question";
  return words
    .map(word => word.charAt(0).toUpperCase() + word.slice(1))
    .join("");
}

function findObjectiveFolder(domain, objective) {
  const matches = folderList.filter(folder => {
    const parts = folder.path ? folder.path.split("/") : [];
    if (!parts.length) return false;
    const domainMatch = parts.some(part => part === domain || part.startsWith(`${domain}-`));
    const last = parts[parts.length - 1];
    const objectiveMatch = last === objective || last.startsWith(`${objective}-`);
    return domainMatch && objectiveMatch;
  });

  if (!matches.length) return null;
  return matches.sort((a, b) => a.path.localeCompare(b.path))[0];
}

async function uniqueFileName(folder, stem, reserved) {
  for (let attempt = 1; attempt < 100; attempt += 1) {
    const name = attempt === 1 ? `${stem}.json` : `${stem}${attempt}.json`;
    if (reserved.has(`${folder.path}/${name}`)) continue;
    // A folder that does not exist yet cannot hold an existing file.
    if (!folder.handle) return name;
    try {
      await folder.handle.getFileHandle(name);
    } catch (error) {
      if (error.name === "NotFoundError") return name;
      throw error;
    }
  }
  throw new Error(`Could not find a free file name for "${stem}".`);
}

function toFolderSlug(text) {
  const words = String(text || "").split(/[^A-Za-z0-9]+/).filter(Boolean);
  return words.map(word => word.charAt(0).toUpperCase() + word.slice(1)).join("-");
}

function findDomainFolder(domain) {
  return folderList
    .filter(folder => {
      if (!folder.path) return false;
      const last = folder.path.split("/").pop();
      return last === domain || last.startsWith(`${domain}-`);
    })
    .sort((a, b) => a.path.localeCompare(b.path))[0] || null;
}

function parentFolderOf(path) {
  const parentPath = path.split("/").slice(0, -1).join("/");
  return folderList.find(folder => folder.path === parentPath) || null;
}

function askFolderName(kind, id, suggestion) {
  const answer = window.prompt(
    `This question needs a new ${kind} folder for ${id}.\n\nEnter the folder name:`,
    suggestion
  );

  if (answer === null) return null;

  // Folder names become path segments, so strip characters that are not portable.
  const name = answer.trim().replace(/[\\/:*?"<>|]/g, "-");
  return name || null;
}

/* Works out which folders must exist for a question's domain and objective.
   Folders are only created during the write itself, after permission is granted. */
async function planFolders(item) {
  const topicSlug = toFolderSlug(
    getQuestionTopic(item.question) || item.question.questionText || ""
  );

  let domainFolder = findDomainFolder(item.domain);
  // The folder the new folders are created inside; the domain folder when one
  // already exists, otherwise whatever holds the sibling domain folders.
  let baseFolder = domainFolder;
  const names = [];

  if (!domainFolder) {
    const name = askFolderName("domain", item.domain, `${item.domain}-${topicSlug}`);
    if (!name) {
      return {
        error: `Creating a folder for domain ${item.domain} was cancelled, so "${questionLabel(item)}" was not written.`
      };
    }

    const sibling = folderList
      .filter(folder => folder.path && /^\d+\.0(?:-|$)/.test(folder.path.split("/").pop()))
      .sort((a, b) => a.path.localeCompare(b.path))[0];

    const siblingParent = sibling ? parentFolderOf(sibling.path) : null;
    baseFolder = siblingParent || { path: "", handle: projectFolder };
    names.push(name);

    domainFolder = {
      path: baseFolder.path ? `${baseFolder.path}/${name}` : name,
      handle: null
    };
  }

  const name = askFolderName("objective", item.objective, `${item.objective}-${topicSlug}`);
  if (!name) {
    return {
      error: `Creating a folder for objective ${item.objective} was cancelled, so "${questionLabel(item)}" was not written.`
    };
  }

  names.push(name);

  const objectivePath = domainFolder.path
    ? `${domainFolder.path}/${name}`
    : name;

  // Register the planned folder now so further questions in the same batch
  // target it instead of prompting for it again.
  const record = {
    path: objectivePath,
    name,
    handle: null,
    parent: baseFolder,
    namesToCreate: names
  };

  folderList.push(record);

  return { folder: record };
}

async function planNewFile(item, reserved) {
  let folder = findObjectiveFolder(item.domain, item.objective);

  if (!folder) {
    const planned = await planFolders(item);
    if (planned.error) return planned;
    folder = planned.folder;
  }

  const stem = toFileStem(getQuestionTopic(item.question) || item.question.questionText || "");
  const fileName = await uniqueFileName(folder, stem, reserved);
  const path = `${folder.path}/${fileName}`;
  reserved.add(path);

  return {
    file: {
      name: fileName,
      path,
      handle: null,
      folderHandle: folder.handle,
      folderParent: folder.parent || null,
      folderNames: folder.namesToCreate || null,
      originalData: null,
      originalText: "",
      questions: [],
      isNew: true
    }
  };
}

async function buildWritePlan(changes) {
  const buckets = new Map();
  const errors = [];
  const reservedNames = new Set();

  const bucketFor = file => {
    if (!buckets.has(file)) {
      buckets.set(file, { file, removed: new Set(), replaced: new Map(), added: [] });
    }
    return buckets.get(file);
  };

  for (const item of changes) {
    if (item.changeType === "added") {
      const target = findAppendTarget(item);
      if (target) {
        bucketFor(target).added.push(item);
        continue;
      }

      const created = await planNewFile(item, reservedNames);
      if (created.error) {
        errors.push(created.error);
        continue;
      }

      bucketFor(created.file).added.push(item);
      continue;
    }

    if (!item.file) {
      errors.push(`"${questionLabel(item)}" is not linked to a repository file.`);
      continue;
    }

    const bucket = bucketFor(item.file);
    if (item.changeType === "removed") bucket.removed.add(item.index);
    if (item.changeType === "modified") bucket.replaced.set(item.index, item);
  }

  const steps = [];

  for (const bucket of buckets.values()) {
    const questions = [];
    const indexMap = new Map();
    const addedPositions = new Map();

    bucket.file.questions.forEach((question, index) => {
      if (bucket.removed.has(index)) return;
      const item = bucket.replaced.get(index);
      indexMap.set(index, questions.length);
      questions.push(item ? item.question : question);
    });

    for (const item of bucket.added) {
      addedPositions.set(item, questions.length);
      questions.push(item.question);
    }

    if (!fileSupportsQuestionList(bucket.file) && questions.length === 0) {
      // The file held one question and it is being removed, so the file itself
      // has nothing left to store.
      const parentPath = bucket.file.path.split("/").slice(0, -1).join("/");
      const parent = folderList.find(folder => folder.path === parentPath);

      if (!parent) {
        errors.push(`Could not find the folder holding "${bucket.file.path}".`);
        continue;
      }

      steps.push({
        bucket,
        questions,
        indexMap,
        addedPositions,
        folder: parent.handle,
        delete: true
      });
      continue;
    }

    if (!fileSupportsQuestionList(bucket.file) && questions.length !== 1) {
      errors.push(`"${bucket.file.path}" holds a single question and cannot store a list.`);
      continue;
    }

    const data = rebuildFileData(bucket.file, questions);
    const indent = bucket.file.isNew
      ? preferredIndent()
      : detectIndent(bucket.file.originalText);

    steps.push({
      bucket,
      questions,
      indexMap,
      addedPositions,
      data,
      text: `${JSON.stringify(data, null, indent)}\n`
    });
  }

  return { steps, errors };
}

function applyWriteResults(steps) {
  const removedItems = [];

  for (const step of steps) {
    const { bucket, questions, indexMap, addedPositions, data, text } = step;

    for (const item of allQuestions) {
      if (item.file === bucket.file && bucket.removed.has(item.index)) {
        removedItems.push(item);
      }
    }

    if (step.delete) {
      questionFiles = questionFiles.filter(file => file !== bucket.file);
      continue;
    }

    bucket.file.questions = questions;
    bucket.file.originalData = data;
    bucket.file.originalText = text;

    if (bucket.file.isNew) {
      delete bucket.file.isNew;
      delete bucket.file.folderHandle;
      questionFiles.push(bucket.file);
    }

    for (const item of allQuestions) {
      if (item.file !== bucket.file || bucket.removed.has(item.index)) continue;

      if (indexMap.has(item.index)) item.index = indexMap.get(item.index);

      if (item.changeType === "modified") {
        item.originalQuestion = structuredClone(item.question);
        item.changeType = null;
      }
    }

    for (const [item, newIndex] of addedPositions) {
      item.file = bucket.file;
      item.index = newIndex;
      item.originalQuestion = structuredClone(item.question);
      item.changeType = null;
    }
  }

  allQuestions = allQuestions.filter(item => !removedItems.includes(item));

  if (selectedQuestion && !allQuestions.includes(selectedQuestion)) {
    selectedQuestion = null;
    hideSection("question-details");
    showSection("details-placeholder");
  }

  fillDomainDropdown();
  displayQuestions();
  renderChangeset();

  if (selectedQuestion && allQuestions.includes(selectedQuestion)) {
    showQuestion(selectedQuestion);
  }
}

async function writeChanges() {
  const changes = getChangeset();
  if (!changes.length) return;

  if (!projectFolder) {
    showMessage("changeset-message", "Open a project folder first.");
    return;
  }

  const { steps, errors } = await buildWritePlan(changes);

  if (errors.length) {
    showMessage("changeset-message", errors[0]);
    return;
  }

  try {
    if (typeof projectFolder.requestPermission === "function") {
      const permission = await projectFolder.requestPermission({ mode: "readwrite" });
      if (permission !== "granted") {
        showMessage("changeset-message", "Write access to the folder was not granted.");
        return;
      }
    }
  } catch (error) {
    showMessage("changeset-message", "This browser could not grant write access to the folder.");
    return;
  }

  const summary = steps.map(({ bucket, delete: isDelete }) => {
    if (isDelete) return `${bucket.file.path} (delete file)`;
    if (bucket.file.isNew) return `${bucket.file.path} (new file)`;
    const parts = [];
    if (bucket.replaced.size) parts.push(`${bucket.replaced.size} edited`);
    if (bucket.added.length) parts.push(`${bucket.added.length} added`);
    if (bucket.removed.size) parts.push(`${bucket.removed.size} removed`);
    return `${bucket.file.path} (${parts.join(", ")})`;
  }).join("\n");

  const newCount = steps.filter(({ bucket }) => bucket.file.isNew).length;
  const deleteCount = steps.filter(step => step.delete).length;
  const counts = [];
  if (newCount) counts.push(`${newCount} new`);
  if (deleteCount) counts.push(`${deleteCount} deleted`);
  const countNote = counts.length ? ` (${counts.join(", ")})` : "";
  const deleteWarning = deleteCount
    ? "\nDeleted files are removed from disk permanently."
    : "";

  const confirmed = window.confirm(
    `Update ${steps.length} file${steps.length === 1 ? "" : "s"}${countNote} in the repository?${deleteWarning}\n\n${summary}`
  );

  if (!confirmed) return;

  try {
    for (const step of steps) {
      const file = step.bucket.file;

      if (step.delete) {
        await step.folder.removeEntry(file.name);
        continue;
      }

      let folderHandle = file.folderHandle;

      if (file.isNew && !folderHandle) {
        folderHandle = file.folderParent ? file.folderParent.handle : projectFolder;
        let path = file.folderParent ? file.folderParent.path : "";

        for (const name of file.folderNames || []) {
          folderHandle = await folderHandle.getDirectoryHandle(name, { create: true });
          path = path ? `${path}/${name}` : name;
          if (!folderList.some(folder => folder.path === path)) {
            folderList.push({ path, name, handle: folderHandle });
          }
        }

        file.folderHandle = folderHandle;
      }

      const handle = file.isNew
        ? await folderHandle.getFileHandle(file.name, { create: true })
        : file.handle;

      const writable = await handle.createWritable();
      await writable.write(step.text);
      await writable.close();

      if (file.isNew) file.handle = handle;
    }
  } catch (error) {
    console.error("Could not write changes:", error);
    showMessage("changeset-message", `Could not write to the folder: ${error.message}`);
    return;
  }

  applyWriteResults(steps);
  showMessage(
    "changeset-message",
    `Updated ${steps.length} file${steps.length === 1 ? "" : "s"} in the repository.`
  );
}

/* ---------- Mark a question for removal ---------- */


/* ---------- Mark a question for removal ---------- */

function markSelectedForRemoval() {
  if (!selectedQuestion) return;

  const item = selectedQuestion;

  // If already marked for removal, undo the removal.
  if (item.changeType === "removed") {
    undoChange(item);
    return;
  }

  const confirmed = window.confirm(
    `Mark "${questionLabel(item)}" for removal in this batch? It will be removed from the repository file when you write the changeset.`
  );

  if (!confirmed) return;

  if (item.changeType === "added") {
    // A newly added question can be discarded instead.
    allQuestions = allQuestions.filter(candidate => candidate !== item);
    selectedQuestion = null;
    hideSection("question-details");
    showSection("details-placeholder");
  } else {
    // Keep existing questions in the list and stage their removal.
    item.changeType = "removed";
    item.status = "removed";
  }

  // Refresh the changeset and question library.
  renderChangeset();
  displayQuestions();

  // Keep the removal visible in the question details.
  if (selectedQuestion && selectedQuestion.changeType === "removed") {
    showQuestion(selectedQuestion);
  }
}


/* ---------- Undo/discard a staged change ---------- */

function undoChange(item) {
  if (item.changeType === "added") {
    allQuestions = allQuestions.filter(candidate => candidate !== item);

    if (selectedQuestion === item) {
      selectedQuestion = null;
      hideSection("question-details");
      showSection("details-placeholder");
    }
  } else if (item.changeType === "removed") {
    item.changeType = null;
    item.status = "active";
  } else if (item.changeType === "modified") {
    item.question = structuredClone(item.originalQuestion);
    item.domain = findDomain(item.file.path, item.question);
    item.objective = findObjective(item.file.path, item.question);
    item.changeType = null;
    item.status = "active";
  }

  renderChangeset();
  fillDomainDropdown();
  displayQuestions();

  if (selectedQuestion && allQuestions.includes(selectedQuestion)) {
    showQuestion(selectedQuestion);
  }
}

/* ---------- Cancel form ---------- */


function cancelQuestionForm() {
  document.getElementById("question-form-section").hidden = true;
  document.getElementById("question-form-section").style.display = "";

  document.getElementById("workspace").hidden = false;

  editingQuestion = false;

  if (
    previousSelectedQuestion &&
    allQuestions.includes(previousSelectedQuestion)
  ) {
    selectedQuestion = previousSelectedQuestion;
    showQuestion(selectedQuestion);
  } else {
    selectedQuestion = null;
    document.getElementById("question-details").hidden = true;
    document.getElementById("details-placeholder").hidden = false;
  }

  previousSelectedQuestion = null;
}


/* ---------- Change project ---------- */

function resetProject() {
  const hasChanges = getChangeset().length > 0;

  if (hasChanges && !window.confirm(
    "You have staged changes. Changing projects will discard this in-memory batch. Continue?"
  )) {
    return;
  }

  projectFolder = null;
  questionFiles = [];
  allQuestions = [];
  folderList = [];
  selectedQuestion = null;
  previousSelectedQuestion = null;
  editingQuestion = false;

  document.getElementById("question-list").innerHTML = "";
  document.getElementById("question-count").textContent = "0 questions";
  document.getElementById("question-search").value = "";
  document.getElementById("status-filter").value = "all";
  document.getElementById("topic-file-select").innerHTML =
    '<option value="">All domains</option>';

  hideSection("workspace");
  hideSection("question-details");
  hideSection("question-form-section");

  showSection("welcome-screen");

  showMessage("project-message", "");
}

/* ---------- End of prototype ---------- */
