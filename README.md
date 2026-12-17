# Night Shift

**Watch an AI build something.** Night Shift turns the logs that [Claude Code](https://claude.com/claude-code) keeps on your computer into a 3D city at night. Every project is a neighborhood, every file is a building, and every chat with Claude is a construction crew.

**[Watch it in your browser](https://4d1t-codezz.github.io/night-shift/)**

![A neighborhood going up from an empty lot as Claude writes the files](docs/build.webp)

*A real recording: the 1 h 15 min it took to make [Hoverslam](https://github.com/4d1t-Codezz/hoverslam), played back in about a minute.*

## What you are seeing

| In the city | In the real work |
| --- | --- |
| A building | One file. Taller means more is written in it |
| An orange frame | That file is being written right now |
| Vans and workers | A crew. Each crew is one chat with Claude |
| A smaller crew or a drone | A helper that Claude sent off on its own |
| Someone going in with a torch | Claude is reading the file |
| A red alarm | A command went wrong. It stops when that file is next changed |
| The lights coming on | The work was saved (a commit) |

![Crew 1 writing more of autopilot.js, with the key on the left and the timeline below](docs/work.jpg)

## Three ways to use it

- **Replay** plays one project from an empty lot to a finished neighborhood, in one to two and a half minutes. Drag the timeline to jump anywhere, or click a building to see what happened to it.
- **Live** shows the chats running on this computer right now.
- **Give a crew a job** lets you type what you want built, then watch it go up. See [below](#give-a-crew-a-job).

![Work saved: the lights come on across the whole neighborhood](docs/lights.jpg)

The web version has Replay only, with two example projects. Live and giving a crew a job need the app running on your own computer.

## Run it

To see your own projects, you need [Node.js](https://nodejs.org), and it is made for Windows.

```
npm install
npm run read
npm run build
node open.mjs
```

`npm run read` goes through your Claude Code logs, prints a summary and checks it against git. It only ever reads them. After the first time, you can double-click `Night Shift.bat` instead.

On a computer with no Claude Code logs, the app shows the same two examples as the web version: Hoverslam and a [flood map of Houston](https://github.com/4d1t-Codezz/harvey-3d).

## How real is it?

- **Recorded:** which chat did what, in what order and when, which commands failed, and the size of every file at each save.
- **Worked out:** most code was written by commands, not by a plain "save file" step, so what a command did to a file is read out of the command itself. Those sizes are estimates until the next save corrects them. The app shows how many steps are estimates.
- **Just for show:** the number of workers, vans and cranes, the routes they take, the weather, and the style of each building.

## Give a crew a job

In Live, type what you want built. Night Shift makes a new, empty practice folder (`crew-job-1`, `crew-job-2`, and so on) and opens the Claude app there with your words typed in. **Nothing starts until you press send in the Claude app.** It is a real chat, so it uses your Claude allowance. The city then finds the new chat and grows a neighborhood for it.

A settings file in the practice folder is there to keep the crew inside it. It can make files there and look things up online, but not run commands, use connected apps, or open files anywhere else. The rules are in [jobs.mjs](server/jobs.mjs).

> **Not proven yet.** This part has been tested with a pretend Claude, and the rules with a signed-out Claude Code, but not with a real job in the Claude app. The link that opens the app is not a documented one, so an update could break it.

## Privacy

The logs hold whole conversations, so they stay on your computer.

- The server answers only the computer it runs on. It passes on file names, sizes, times and kinds of step, never what was said.
- Everything read from the logs goes in `data/`, which git ignores.
- The words of a job go into the link and are not kept.
- The example replays are made by `npm run export`, which copies only a short list of allowed facts, and only for projects that are already public. A test fails if anything else gets in.

## How it works

- **Reading messy logs** ([reader/](reader)). Large logs become one story per project, line by line.
- **A city that stays put** ([layout.js](src/layout.js)). Plots are only ever added, so a new file never moves a building that is already there.
- **Crews that get around** ([roads.js](src/roads.js), [crew.js](src/crew.js)). They find routes, queue at crossings and do not walk through walls.
- **A camera that follows the work** ([director.js](src/director.js)). It looks for a spot where the building named in the caption is not hidden behind another one.
- **Keeping it smooth** ([world/](src/world)). Buildings, people and vehicles are drawn in batches with [Three.js](https://threejs.org), and the picture quality steps down by itself on slower computers.

## For developers

| Command | What it does |
| --- | --- |
| `npm run dev` | Development version on port 5201 |
| `npm test` | Runs the checks |
| `python tools/job.py 1440x860` | Tries a whole job with a pretend Claude and made-up logs |
| `python tools/watch.py 1440x860 hoverslam` | Plays a whole replay and counts how often the building in the caption can be seen |
| `python tools/readme.py` | Takes the pictures on this page again |

The Python tools need [Playwright](https://playwright.dev/python/) and Chrome.
