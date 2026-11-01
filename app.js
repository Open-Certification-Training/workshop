
/* ========================================
   Question Authoring Tool
   Batch changes are staged in browser memory.
   Repository JSON files are not modified.
======================================== */

let projectFolder = null;
let questionFiles = [];
let allQuestions = [];
let folderList = [];
let selectedQuestion = null;
let editingQuestion = false;
let previousSelectedQuestion = null;

/* ---------- Start the app ---------- */

document.addEventListener("DOMContentLoaded", () => {
  document.getElementById("open-project-btn").addEventListener("click", openProject);
  document.getElementById("change-project-btn").addEventListener("click", resetProject);

  document.getElementById("question-search").addEventListener("input", displayQuestions);
  document.getElementById("status-filter").addEventListener("change", displayQuestions);
  document.getElementById("topic-file-select").addEventListener("change", displayQuestions);

  document.getElementById("new-question-btn").addEventListener("click", startNewQuestion);
  document.getElementById("edit-question-btn").addEventListener("click", editSelectedQuestion);
  document.getElementById("save-question-btn").addEventListener("click", editSelectedQuestion);
  document.getElementById("approve-question-btn").addEventListener("click", approveSelectedQuestion);
  document.getElementById("mark-removal-btn").addEventListener("click", markSelectedForRemoval);

  document.getElementById("question-form").addEventListener("submit", saveQuestion);
  document.getElementById("cancel-question-btn").addEventListener("click", cancelQuestionForm);
  document.getElementById("cancel-form-btn").addEventListener("click", cancelQuestionForm);
});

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
      const data = JSON.parse(await file.text());
      const questions = getQuestionsFromFile(data);

      if (!questions.length) continue;

      const questionFile = {
        name: entry.name,
        path,
        handle: entry,
        originalData: data,
        questions
      };

      questionFiles.push(questionFile);

      questions.forEach((question, index) => {
        allQuestions.push({
          question: structuredClone(question),
          originalQuestion: structuredClone(question),
          file: questionFile,
          index,
          status: "proposed",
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
  if (data && !Array.isArray(data) && data.questionId && data.questionText) {
    return [data];
  }

  if (data && Array.isArray(data.question)) return data.question;
  if (data && Array.isArray(data.questions)) return data.questions;

  if (Array.isArray(data)) {
    return data.filter(question => question && question.questionText);
  }

  return [];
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
      question.questionId || "",
      question.topic || "",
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
        item.question.topic ||
        item.question.questionId ||
        item.question.questionText ||
        "Untitled question";
        
        const status = document.createElement("span");
        status.className = "status-badge";
        
        const statusText = item.changeType === "removed"
            ? "removed"
            : item.status;
        
        status.textContent = statusText;
        status.dataset.status = statusText.toLowerCase();

      button.append(title, status);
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

  document.getElementById("detail-status").textContent =
    item.changeType === "removed" ? "Marked for removal" : item.status;

  document.getElementById("detail-question-title").textContent =
    question.topic || question.questionId || "Question details";

  document.getElementById("detail-question-id").textContent = question.questionId || "—";
  document.getElementById("detail-exam-id").textContent = question.examId || "—";
  document.getElementById("detail-domain-id").textContent = question.domainId || item.domain || "—";
  document.getElementById("detail-objective-id").textContent = question.objectiveId || item.objective || "—";
  document.getElementById("detail-topic").textContent = question.topic || "—";
  document.getElementById("detail-difficulty").textContent = question.difficulty || "—";
  document.getElementById("detail-question-text").textContent =
    question.questionText || question.text || "";

  displayAnswerOptions(question);

  const removalButton = document.getElementById("mark-removal-btn");
  const approveButton = document.getElementById("approve-question-btn");
  const editButton = document.getElementById("edit-question-btn");
  const saveButton = document.getElementById("save-question-btn");

  removalButton.textContent = item.changeType === "removed"
    ? "Undo Removal"
    : "Mark for Removal";

  const isRemoved = item.changeType === "removed";
  approveButton.disabled = isRemoved;
  editButton.disabled = isRemoved;
  saveButton.disabled = isRemoved;

  showSection("question-details");
  hideSection("details-placeholder");
  hideSection("question-form-section");
  displayQuestions();
}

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
  document.getElementById("question-id").value = question.questionId || "";
  document.getElementById("exam-id").value = question.examId || "N10-009";
  document.getElementById("domain-id").value = question.domainId || "";
  document.getElementById("objective-id").value = question.objectiveId || "";
  document.getElementById("topic").value = question.topic || "";
  document.getElementById("difficulty").value = question.difficulty || "medium";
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
    questionId: document.getElementById("question-id").value.trim(),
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
  if (!question.questionId || !question.examId || !question.domainId ||
      !question.objectiveId || !question.topic || !question.questionText) {
    return "Complete all required question fields.";
  }

  if (question.answerOptions.length < 2) {
    return "Enter at least two answer options.";
  }

  if (!question.correctAnswers.length) {
    return "Select at least one correct answer.";
  }

  const duplicate = allQuestions.some(item =>
    item.question.questionId === question.questionId &&
    item !== selectedQuestion &&
    item.changeType !== "removed"
  );

  if (duplicate) return "That question ID already exists in this project.";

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

    item.status = "proposed";
    selectedQuestion = item;
  } else {
    const item = {
      question,
      originalQuestion: null,
      file: null,
      index: -1,
      status: "proposed",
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

  // Confirm the draft was staged
  showMessage( "changeset-message",
    "Question saved as a proposed draft. Your repository JSON files have not been modified."
    );
}

function questionsEqual(first, second) {
  return JSON.stringify(first) === JSON.stringify(second);
}

/* ---------- Changeset panel ---------- */

function getChangeset() {
  return allQuestions.filter(item => item.changeType);
}

function renderChangeset() {
  const list = document.getElementById("changeset-list");
  const count = document.getElementById("changeset-count");
  const changes = getChangeset();

  list.innerHTML = "";
  count.textContent = `${changes.length} ${changes.length === 1 ? "change" : "changes"}`;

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
        approved: "Approved",
        removed: "Marked for removal"
    }[item.changeType] || item.changeType;

    const title = document.createElement("strong");
    title.textContent = item.question.topic || item.question.questionId || "Untitled question";

    const id = document.createElement("small");
    id.textContent = item.question.questionId || "";

    info.append(type, title, id);

    const undoButton = document.createElement("button");
    undoButton.type = "button";
    undoButton.className = "secondary-button changeset-undo";
    undoButton.textContent = item.changeType === "removed" ? "Undo removal" : "Discard change";
    undoButton.addEventListener("click", () => undoChange(item));

    row.append(info, undoButton);
    list.appendChild(row);
  }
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
    `Mark "${item.question.topic || item.question.questionId}" for removal in this batch? The repository file will not be changed.`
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
    item.status = "proposed";
  } else if (item.changeType === "modified") {
    item.question = structuredClone(item.originalQuestion);
    item.domain = findDomain(item.file.path, item.question);
    item.objective = findObjective(item.file.path, item.question);
    item.changeType = null;
    item.status = "proposed";
  }

  renderChangeset();
  fillDomainDropdown();
  displayQuestions();

  if (selectedQuestion && allQuestions.includes(selectedQuestion)) {
    showQuestion(selectedQuestion);
  }
}

/* ---------- Prototype approval ---------- */


/* ---------- Prototype approval ---------- */

function approveSelectedQuestion() {
  if (!selectedQuestion || selectedQuestion.changeType === "removed") return;

  const confirmed = window.confirm(
    "Mark this question as approved in the current prototype? This does not publish it or update the repository JSON."
  );

  if (!confirmed) return;

  const item = selectedQuestion;

  item.status = "approved";

  // Track approval in the changeset.
  // Preserve added/modified changes if they already exist.
  if (!item.changeType) {
    item.changeType = "approved";
  }

  renderChangeset();
  displayQuestions();
  showQuestion(item);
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
