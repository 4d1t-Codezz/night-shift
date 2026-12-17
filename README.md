# Night Shift

A city at night that is really a record of AI coding work. Each project is a district, each file is a building, and each chat with Claude is a construction crew.

- Writing code adds floors. Reading a file sends someone in with a torch. Running a command starts a machine.
- When a command fails an alarm goes off at the building it happened in, and it stops when that file is next changed.
- A helper agent is a smaller crew with its own vehicle or a drone.
- When work is saved (a commit) the lights come on.

A short opening explains this on the city itself, and a small key stays on screen. What was hard to make is in a second set of steps, under “How real is this?”.

**Replay** shows one project going up from an empty lot in one to two and a half minutes. **Live** shows the sessions running on this computer right now.

**Give a crew a job** (in Live) makes a new, empty practice folder (`crew-job-1`, `crew-job-2`, …, next to the other projects) and opens the Claude app there with your words typed in. Night Shift never starts Claude: nothing runs until you press send in the Claude app. It is a real chat, so it uses your Claude allowance. The city finds the new chat by its folder, calls it “your crew”, and grows a new neighborhood from an empty lot.

A settings file in the practice folder keeps the crew inside it: it can make and change files there and look things up online, but it can’t run commands, use connected apps, or open files anywhere else. The rules are in `server/jobs.mjs`. They were checked with a signed-out Claude Code, not yet with a real job in the Claude app. The link that opens the app (`claude://code/new`) is not a documented one, so an update to the Claude app could change it.

## Running it

    npm install
    npm run read      # reads the logs, prints a summary and checks it against git
    npm run build
    node open.mjs     # or double-click "Night Shift.bat"

`npm run dev` starts the development version on port 5201. `npm test` runs the checks. `python tools/watch.py 1440x860 hoverslam` plays a whole replay with the camera left alone and counts, from the drawn pixels, how often the building named in the caption can be seen. `python tools/job.py 1440x860` tries a whole job with a pretend Claude and made-up logs.

## How real is it?

Recorded: which session did what, in what order, when, which commands failed, and the size of every file at each commit.

Worked out: most code was written by shell commands, not by a save step, so what a command did to a file is read out of the command itself. Those sizes are estimates until the next commit corrects them. Every such step is marked in the data (`q: 1`), and the app shows how many there are.

For show: the number of workers, vans and cranes, the routes they take, the weather, and the style of each building.

## What was hard

- **Messy logs.** `reader/` turns large logs into one story per project, line by line, and only ever reads them.
- **A city that stays put.** Plots are only ever added, never moved (`src/layout.js`).
- **Many crews.** They find routes, queue at crossings and do not pass through walls (`src/roads.js`, `src/crew.js`).
- **Keeping it smooth.** Buildings, people and vehicles are drawn in batches, and quality steps down by itself on slower machines (`src/world/`).

## Privacy

The logs are private. The server answers only this computer and passes on file names, sizes, times and kinds of step, never text. The words of a job go into the link and are not kept. Only the app's own page may ask for a job. A replay that could be shared has to be made with `npm run export`, which builds a new file from a short list of allowed fields, only for projects that are already public. A test fails if anything else gets in.
