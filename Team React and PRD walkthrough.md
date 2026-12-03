# Team walkthrough: React refactor, round-robin changes, and features from a PRD

You do this as a team, on your team's app repo. By the end, your app's frontend is React, every member has it running on their own laptop, everyone has pushed at least one change, and everyone has built a feature from a PRD and resolved the conflicts that come with a team working at the same time.

Today everyone works directly on `main`. On a larger team you would work on branches and merge through pull requests. Here the loop is: **pull, change, run, commit, pull again, push.**

**You need:** both team repos already on your laptop, your `.env` for the app, Cursor, Python, and Node/npm (from the pre-class setup). Check Node with `node -v`.

**Do the React refactor only after your V1 is submitted.** V1 is graded from `main` as plain HTML and JavaScript.

**Every push to `main` deploys to Railway.** Run the app locally and check it before you push. If you push something broken, the live app breaks for everyone.

**Most common issues**

1. `git push` is rejected with "Updates were rejected because the remote contains work that you do not have locally". A teammate pushed first. Run `git pull`, then `git push` again. If the pull reports a conflict, see Stage 7.
2. `git pull` refuses with "Your local changes would be overwritten". You have uncommitted edits. Commit them first (`git add .` and `git commit -m "..."`), then pull.
3. `npm: command not found`, or `node -v` shows a version below 18. Install the current LTS version of Node from nodejs.org, then close and reopen the terminal.
4. The React page loads but the model's output never appears, and the browser console shows a failed request to `/api/...`. The backend is not running, or Vite is sending requests to the wrong port. Both terminals must be running (Stage 4). Tell the agent: "the Vite proxy must point at the port the Flask app runs on."
5. `ModuleNotFoundError` in the backend after a pull. A teammate added a Python package. Activate your venv and run `pip install -r requirements.txt` again. Same rule for the frontend: after any pull that changes `package.json`, run `npm install` in `frontend/`.
6. Your terminal opens a screen of text with a line like "Merge branch 'main' of ..." and you can't type a command. That's a text editor waiting for a merge message. Type `:wq` and press Enter.
7. `git status` lists `node_modules/` or `.env`. Stop. Both must be in `.gitignore` before you commit.
8. If you get stuck, copy the last few lines of the terminal into your AI (Cursor's chat) and describe what you are trying to do.

**Notation**

`>>` indicates that you should enter the following text in your terminal window
`()` after a command below indicates a note. You should not include this in your command in the terminal.
`[]` indicates that this is a swappable value. For example `[feature]` means the short name of your feature.

---

## Stage 1: pull together (everyone)

One-time setting, so `git pull` knows how to combine your work with a teammate's:

```
>> git config --global pull.rebase false
```

Then in each repo, the model repo and the app repo:

```
>> cd [repo folder]
>> git checkout main
>> git pull
>> git status (should say "On branch main" and "nothing to commit, working tree clean")
```

---

## Stage 2: run the app locally (everyone)

In the app repo:

```
>> source .venv/bin/activate (Windows: .venv\Scripts\activate. If there is no .venv yet: python3 -m venv .venv first)
>> pip install -r requirements.txt
>> python app.py (or the command in your README)
```

Open the address it prints. Enter an input and get the model's output.

**Checkpoint 2**

Every teammate has the app running on their laptop and it matches the public Railway URL. Stop the app with Ctrl+C.

---

## Stage 3: the React refactor (one person per team)

Pick one teammate to do the refactor. Everyone else sits with them and reads along, and does not change any code until Stage 4. The refactor touches nearly every frontend file, so only one person does it.

The refactor person prompts the agent:

> Refactor this app's frontend from plain HTML and JavaScript to React with Vite, in a new `frontend/` folder. Keep the page looking and working the same, and keep the backend API unchanged. In development, the Vite dev server should proxy `/api` requests to the Flask app's port. Add `node_modules/` and `frontend/dist/` to `.gitignore`. Update the Dockerfile so Railway builds the React app and the Flask app serves it (a two-stage build: Node builds the frontend, then the Python image copies in the build). Remove the old HTML/JS frontend files once the React version works. Update the README's "Run locally" section with both terminals: the backend command and `cd frontend && npm install && npm run dev`. Do not commit or push. Tell me how to test it locally first.

Read the plan the agent describes before it starts. Then test it in two terminals:

```
(terminal 1, app repo)
>> python app.py

(terminal 2)
>> cd frontend
>> npm install
>> npm run dev (open the address it prints, usually http://localhost:5173)
```

Use the model on the page. It should behave exactly as it did in Stage 2.

```
>> git status (node_modules/ and .env must NOT appear)
>> git add .
>> git commit -m "refactor frontend to React"
>> git push
```

Open Railway and watch the build. If it fails: Deploy Logs, last 20 lines, paste to the agent, fix, test locally, commit, and push again.

**Checkpoint 3**

The public URL shows the React version, working the same as before.

---

## Stage 4: everyone pulls and installs React (everyone)

The refactor is on GitHub, but your laptop does not have React's packages. `node_modules/` is never committed, so each person installs it.

```
>> git pull
>> pip install -r requirements.txt (in case the backend changed)
>> cd frontend
>> npm install (reads package.json and downloads React, Vite, and the rest into node_modules/)
>> cd ..
```

From now on, running the app locally takes two terminals:

```
(terminal 1, app repo)
>> python app.py

(terminal 2)
>> cd frontend
>> npm run dev
```

Open the Vite address (usually `http://localhost:5173`). That's the page you work on. Vite reloads it every time you save a file.

**Checkpoint 4**

Every teammate has the React version running on their laptop, with the model working.

---

## Stage 5: round robin, one small change each (everyone, in turn)

One person at a time. The next person starts only after the previous person has pushed and everyone has pulled.

**The person whose turn it is:**

```
>> git pull (start from everyone's latest work)
```

Change the color of one button (or one other very small thing). Find it yourself: open the React component in `frontend/src/` that draws the button, or its CSS file, and change the color. Save. The page updates in the browser by itself.

```
>> git status (only the file you changed)
>> git diff (read your change)
>> git add [file]
>> git commit -m "change [which] button color"
>> git push
```

Tell your team you pushed.

**Everyone else:**

```
>> git pull
```

Check the page: the new color is there. Next person's turn.

**Checkpoint 5**

Every member has pushed one change, and the repo's history on GitHub (**Commits**) shows a commit from each of you. There were no conflicts, because each person pulled everyone else's change before starting. Stage 6 is different.

---

## Stage 6: a feature from a PRD (everyone, at the same time)

### 6a. Pick a feature (5 minutes)

Each person picks one feature for the app, from your roadmap or your V2 plan. Keep it small: one screen change and at most one new endpoint. Say your feature out loud to your team so two people don't build the same thing.

### 6b. Write the PRD with an agent

```
>> git pull
```

Start a new agent chat. Prompt:

> I want to add a feature to this app: [describe it in two or three sentences]. Interview me with questions, one at a time, and then write a PRD in `docs/prd-[feature].md` with: the problem, the user, acceptance criteria (things I can check on the screen), the data needed, the endpoint contract (method, path, request, response), and the screen. Do not write any code yet.

Answer its questions. Read the PRD and edit it until it says what you want. The acceptance criteria are how you will check the work, so make them specific.

```
>> git add docs/prd-[feature].md
>> git commit -m "PRD for [feature]"
```

Don't push yet.

### 6c. Have the agent build it

Start a new agent chat, so the agent works from the PRD rather than your conversation:

> Read `docs/prd-[feature].md` and implement it. First give me your plan: which files you will change and what you will add. Do not start until I approve. Keep changes to what the PRD needs. Do not change the model files. Do not commit or push.

Approve the plan, let it build, then run both terminals and check every acceptance criterion on the page.

```
>> git status (no .env, no node_modules)
>> git add .
>> git commit -m "add [feature]"
```

### 6d. Pull, then push

Your teammates have been working at the same time, and some have already pushed. Get their work before you push yours:

```
>> git pull
```

One of three things happens:

- **"Already up to date."** No one has pushed since you last pulled. Go to `git push`.
- **git merges without complaint.** Your teammates changed different lines than you. Run both terminals and check your feature and theirs, then `git push`.
- **"CONFLICT ... Automatic merge failed".** You and a teammate changed the same lines. Do Stage 7, then push.

```
>> git push
```

If the push is rejected, someone pushed while you were checking. Pull again and repeat.

After you push, tell your team. Everyone pulls and checks the new feature on their own laptop.

---

## Stage 7: resolving conflicts

A conflict means a teammate's change and yours edited the same lines, and git can't tell which to keep. You decide. Your commit is safe: nothing you committed is lost.

**1. See which files conflict**

```
>> git status (conflicted files are listed under "both modified")
```

**2. Resolve each file**

Open the file in Cursor. Each conflict looks like:

```
<<<<<<< HEAD
your version
=======
your teammate's version
>>>>>>> [a long commit id]
```

Usually you want **both** changes: your feature and your teammate's. Cursor shows buttons above each conflict (**Accept Current**, **Accept Incoming**, **Accept Both**), or you can edit by hand. When you're done, no `<<<<<<<`, `=======`, or `>>>>>>>` lines are left.

For a file with many conflicts, ask the agent:

> I pulled from main and have merge conflicts in [file]. My version has my feature and the incoming version has [teammate]'s feature. Explain each conflict, then resolve it so both features work. Don't change anything outside the conflicts.

Special cases:

- `package-lock.json`: don't resolve by hand. Take your teammate's version (`git checkout --theirs frontend/package-lock.json`), then run `npm install` in `frontend/` to rebuild it with your packages too.
- `requirements.txt` or `package.json`: keep both sides' lines, so both features' packages are installed.

**3. Check that it all still works**

```
>> pip install -r requirements.txt
>> cd frontend && npm install && cd ..
>> (run both terminals)
```

Check your acceptance criteria **and** your teammate's feature. A merge that leaves no conflict markers can still break the page.

**4. Finish the merge and push**

```
>> git add .
>> git commit --no-edit
>> git push
```

If the push is rejected, another teammate pushed meanwhile. `git pull` again and repeat from step 1 if there are new conflicts.

**If it goes badly:** `git merge --abort` puts your files back to how they were right before the pull, with your commits intact. Nothing is lost. Pull again and start over, or ask Grace or the TF.

---

## The everyday loop (working on main)

1. `git pull` before you start. Run `npm install` and `pip install -r requirements.txt` if the packages changed.
2. Make your change. Run it locally (two terminals).
3. `git add` and `git commit`. Commit early and often.
4. `git pull` to get your teammates' work. Resolve any conflicts, then run the app again.
5. `git push`, and tell your team.

---

## Done when

- Every member has the React version running on their laptop (Checkpoint 4).
- The repo's history shows one round-robin commit from each member (Checkpoint 5).
- Every member's feature and its PRD in `docs/` are pushed to `main`, with conflicts resolved.
- The public URL shows the React version with every feature pushed so far.
