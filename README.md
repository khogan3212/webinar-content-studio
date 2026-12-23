# Webinar content repurposer

**[Try sample mode in your browser](https://khogan3212.github.io/webinar-content-studio/studio/)**

![The studio with a finished set of display ads](images/screenshot.png)

A browser studio that turns one webinar recording into a campaign: display ads, social posts, carousels, videos, branded speaker clips, articles, ebooks, one-pagers, slide decks and landing page headers.

You describe a piece in a sentence. The studio writes the copy, draws the design in every size, checks that each picture says the approved words exactly, and exports finished files.

I built and used this at work. This copy has the real code with everything belonging to that company taken out. The brand, Northwind, is made up, and so are its customers, speakers, webinar and numbers.

## Run it

Sample mode needs no key and no install:

```
python3 -m http.server 8000 --directory studio
```

Open http://localhost:8000. Any static host works too. Things to try:

- `a carousel about planning the week on Monday`
- `static ads about delivery windows, 300x250 and 728x90`, then **Approve copy and design**, then `make the background light`
- The webinar button beside the message box, then the webinar, then **Attach the sample recording**. This films a 16-second drawn conversation in your browser and fills in a message. Send it to get a captioned clip, then **Make the branded post** records the finished video.

In sample mode, prewritten copy and a small set of layouts stand in for the model. Topics outside the sample webinar still get copy about planning deliveries. Word checks, drawing, layout, recording, saving and exports are the same code that runs with a model.

### With Claude

```
pip install -r requirements.txt
ant auth login   # or set ANTHROPIC_API_KEY, ant CLI: https://platform.claude.com/docs/en/cli-sdks-libraries/cli/quickstart
python3 server.py
```

Open http://127.0.0.1:8787. The badge at the top changes from Sample to Live. `server.py` serves the page and passes prompts to the Claude API, so the key never reaches the browser. It listens on this computer only and refuses requests from other sites. API calls cost money, and one piece takes several.

It uses `claude-opus-5-6`, which needs 30-day data retention on your account. If the model declines a request, the API retries it on another model. Two lines in `build_request` turn that off.

### Video tools (optional)

```
export WISTIA_API_TOKEN=...
python3 tools/wistia.py list --since 30
python3 tools/wistia.py transcript MEDIA_ID --out talk.txt
python3 tools/cut_clips.py talk.mp4 samples/clips.json
```

`wistia.py` fetches recordings and captions. `cut_clips.py` cuts clips from a list of timestamps and needs ffmpeg.

## How it works

Plain scripts, no build step. They share one page scope and load in the order `index.html` lists them.

1. **Route** (`chat.js`): decide whether a message asks for something new, changes the open piece or needs an answer.
2. **Copy** (`prompts.js`, `copy.js`): write the copy as Markdown plus a JSON block with the exact words for the picture.
3. **Design** (`pipeline.js`, `kit.js`): the model writes a small canvas program. It runs in a sandboxed iframe with a drawing kit and the component library, and one program covers every size in its group.
4. **Check** (`kit.js`, `standard.js`, `words.js`): each frame is measured for margins, text size, overlap, hidden text and logo size. The frame has no network access. The words drawn are compared with the approved copy. Problems go back for a fix, and a design that still can't hold the words is dropped.
5. **Change** (`feedback.js`): feedback becomes a plan, then a patch to the words, the design or both. Every change is a saved version.
6. **Export** (`exports.js`, `vector.js`, `docs.js`, `deck.js`): PNG, SVG, HTML5 ad zips, video, PDF, editable PowerPoint and HTML.

Speaker clips (`clips.js`, `clipsui.js`) find who is on screen and who is talking, then pick a layout. Work is saved in the browser's IndexedDB (`runtime.js`, `store.js`).

To use your own brand, start with `brand.js` (colours, type, logo, voice, proof points), `standard.js` (the numbers the checks measure) and `components.js`.

## Tests

```
node --test tests/*.test.js
python3 -m unittest tests/test_python.py
```

They need Node 22.2 or newer and Python 3.10 or newer, and run offline with stand-ins for the API, Wistia and ffmpeg. `tests/browser.test.js` drives an installed Chrome through the steps above with nothing to install, and takes about a minute and a half. Without Chrome it is skipped; set `CHROME_PATH` if yours is somewhere unusual.

## What was replaced

| Part | Here |
| --- | --- |
| Studio, checks, renderer, clip templates, deck and document builders, exports | The real code, cleaned up |
| Brand kit, prompts' brand content, copy, webinar, people, numbers | Invented |
| Component library and house styles | A smaller set drawn for this repo |
| Fonts, logo, photos | System fonts and simple drawn shapes |
| Recording | Drawn in the browser |
| The hosted page's model, database and file storage | `server.py` and IndexedDB behind the same calls |
| AI voiceover, design-tool sync, product screens | Left out |

## Limits

- Video recording was tested in Chrome only. It runs in real time, so a 15-second clip takes about 15 seconds per size.
- Sample mode can't invent new copy, build components or save house styles. It says so when asked.
- PDFs are pictures of each page, so their text can't be selected, searched or read aloud. The text downloads do have it.
- Work stays in one browser. There are no accounts or shared storage.
