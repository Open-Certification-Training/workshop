# Question Authoring Tool

A browser-based editor for browsing, adding, editing, and removing exam questions
stored as JSON files in a local folder.

There is no backend and no build step. The app reads your folder directly through
the browser's File System Access API, stages every change in memory, and writes
back to your files only when you explicitly ask it to.

## Requirements

- Chrome or Edge (the File System Access API is required; Firefox and Safari are not supported)
- A local folder of question JSON files

## Running locally

Serve the project over HTTP — opening `index.html` from the filesystem will not work:

```bash
python3 -m http.server 3000
```

Then open <http://localhost:3000>.

Any static server works; `localhost` counts as a secure context, which the
File System Access API requires.

## Opening a repository

Click **Open Project Folder** and pick the folder containing your questions. The app
scans it recursively for `.json` files (skipping `package.json` and `package-lock.json`).

Domain and objective are read from the folder path, so a layout like this works well:

```
N10-009/en/1.0-Networking-Concepts/1.1-OSI-Reference-Model/Layer1.json
             └── domain 1.0 ─────┘ └── objective 1.1 ──┘
```

Folder names may carry a descriptive suffix (`1.1-OSI-Reference-Model`); anything
before the dash is treated as the ID.

## Supported question files

Four shapes are accepted:

| Shape | Example |
| --- | --- |
| Single question object | `{ "questionText": "…" }` |
| Array of questions | `[ { … }, { … } ]` |
| Object with `question` array | `{ "question": [ … ] }` |
| Object with `questions` array | `{ "questions": [ … ] }` |

Questions are read with these fields:

```json
{
  "examId": "N10-009",
  "domainId": "1.0",
  "objectiveId": "1.1",
  "topic": "OSI Reference Model",
  "questionText": "Which layer handles…?",
  "answerOptions": [
    { "id": "a", "text": "Physical" },
    { "id": "b", "text": "Data Link" }
  ],
  "correctAnswers": ["a"],
  "difficulty": "easy"
}
```

Answer options may also be plain strings, and correct answers may be given as answer
text rather than IDs — both are normalized for display. `topic` and `difficulty` may
instead live under a `meta` block, which is also read.

Difficulty is one of `easy`, `medium`, or `hard`. Answer options are limited to four.

## Workflow

1. **Browse and search** the question library by text, topic, domain, or objective,
   and filter by status.
2. **Add, edit, or mark for removal.** Every change is staged in the Changeset panel;
   your files are untouched at this point.
3. **Review the changeset** and discard anything you don't want.
4. **Write Changes to Files.** The app asks for write permission, shows a summary of
   every file it will touch, and writes only after you confirm.

Question IDs are not used or managed by the app.

### Where new questions go

A newly added question is written to a file that can hold a list of questions, preferring
one in the matching domain and objective that already contains the same topic.

If no existing file can take it — for example, when every file in that objective holds a
single question — the app creates a new file there, named after the topic
(`Subnet Mask Purpose` → `SubnetMaskPurpose.json`). If a file of that name already exists,
a number is appended (`SubnetMaskPurpose2.json`).

### Where removed questions go

Removing a question from a file that holds a list rewrites that file without it.

If the question was the only one in a single-question file, the file has nothing left to
hold, so it is **deleted from disk**. The confirmation dialog labels these entries
`(delete file)` and warns that the deletion is permanent.

## Limitations

- **The objective folder must already exist.** The app will not invent folder names,
  since they carry a descriptive suffix it cannot derive.
- **Writes are all-or-nothing.** If any staged change cannot be resolved to a file, the
  whole batch is refused and nothing is written.
- **Deleting the last question in a file deletes the file.** This only applies to
  single-question files; list files are rewritten with an empty array instead.
- **Formatting is preserved, not enforced.** Existing indentation is detected and reused;
  new files are written with two-space indentation and a trailing newline.
- Changes live in browser memory only. Reloading the page discards them.

## Project files

| File | Purpose |
| --- | --- |
| `index.html` | Markup and layout |
| `app.js` | All application logic |
| `styles.css` | Styling |
| `.claude/launch.json` | Dev server config for the Claude Code preview pane |

`package.json`, `package-lock.json`, and `server.js` are not used by the app.
