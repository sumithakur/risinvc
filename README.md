# Risin Ventures website

The website and its content editor. Both run on Netlify today and on any server with Node 20 or newer.

## Editing the website

Open `/admin` on the website and sign in.

- Click any text in the preview to edit it, or pick a page or list on the left.
- Every change is saved as a private draft. Nobody sees it until you press **Publish**.
- Publishing sends everything in the draft together. The site updates in about a minute.
- **Undo** works on everything, and **Earlier versions** brings back any past version.
- **Design → Colours and fonts** changes colours, fonts, corners and spacing on every page. **Design → Animation** sets the loading animation, scroll movement and counting numbers. **Play** above the preview shows them.
- Click anything in the preview to change its words and its **Style**: size, colour, font, spacing, corners, shadow and where it shows. Pick the tablet or phone above the preview to style those apart. In a group of cards, choose **All like this here** or **Only this one**.
- Point at a section or card in the preview to move, copy, hide, delete or drag it. **Add a section** has ready-made sections and free sections, whose columns take any elements.
- Each section also has its own background, layout (such as a carousel) and, under **Spacing and animation**, its own spacing and movement.
- **Checks** points out missing pictures, dead links and any words your team wants to avoid.

## Articles, case studies and Substack

- **Lists → Articles** and **Lists → Case studies** hold everything on the Insights page. Nothing is written in the code.
- **Lists → Article sources** links a Substack, or any blog with a public feed. Add the address, press **Test**, then **Publish**. The live site then looks for new posts every hour and adds them to Articles. A rebuild happens only when there is a new post.
- **Hold back posts that mention a fund or LPs** can be switched on for each source. Those posts wait, hidden, under Articles until someone presses **Show on the website**. The words are in `netlify/lib/feeds.mjs`.
- A post is copied once. Later edits on Substack are not copied, and a post deleted here does not come back. Posts for paying readers show only a card that opens Substack.
- LinkedIn does not allow a website to show its posts from a feed. Add the article by hand and paste its link under **Opens on another website**.
- Deploy previews have no hourly run. There, new posts come in when you open the editor, publish a new source or press **Look for new posts now**.
- **Write an article** opens a full page to type in, or to paste a whole article from Word, Google Docs or a web page. Headings, lists, links, bold and italic are kept. Pictures are added with the **Picture** button.

`netlify/functions/import.mjs` is the hourly run on Netlify. On our own server, `npm start` does the same by itself. `content/imports.json` remembers which posts were already added; do not edit it.

## Articles from other people

- The page `/write-for-us` lets anyone send an article, without an account. It is linked from the Insights page and edited like any other page.
- Articles wait under **Lists → Submitted articles**. Press **Read and publish**, change anything, then **Publish**. Only that article goes out; other unpublished changes stay as they are. Rejected articles can be brought back for 30 days.
- Waiting articles are kept in the private store (Netlify Blobs, or `.editor-data` on our own server), never in this repository. The writer’s email address is never published.
- A preview has its own list. Articles sent on a preview do not move to the live site.
- **Author** on an article may be empty. A post from a linked source then shows the name of the source, and any other article shows Risin Ventures.
- Limits against spam are in `netlify/lib/submissions.mjs`: 5 articles a day from one visitor, 40 a day in total, 100 waiting. Netlify also stops more than 10 tries a minute from one visitor.
- Nobody is told by email when an article arrives. The number beside **Submitted articles** in the editor shows how many are waiting.

## The application form

- The page `/build-with-us` has two tabs, **Overview** and **Application**. `/build-with-us#application` opens the form directly.
- The parts of the overview, the names of the tabs and every question are edited like any other section, including which type of application sees a question.
- It is the front end only. Nothing is stored or emailed. Until a server is connected, pressing **Submit** checks the answers and then says that nothing was sent. To connect it, see **Forms** below.

## Setting up the editor

Set these environment variables. On Netlify they are under **Project configuration → Environment variables**; deploy once afterwards. On our own server, put them in a `.env` file.

| Name | Needed | What it is |
| --- | --- | --- |
| `CMS_USER` | Yes | Name to sign in with |
| `CMS_PASS` | Yes | Password, at least 12 characters |
| `GITHUB_TOKEN` | Yes | Lets the editor publish. See below |
| `CMS_USERS` | No | More people, as `name:password,name:password` |
| `GITHUB_REPO` | No | Only if the repository moves. Default `sumithakur/risinvc` |
| `GITHUB_BRANCH` | No | Only if the live branch is not Netlify's production branch, or not `main` on our own server |
| `SESSION_SECRET` | No | A long random text. The editor makes its own if this is empty |

To create the token: GitHub → Settings → Developer settings → Fine-grained personal access tokens. Give it access to this repository only, with **Contents: Read and write**, and note the date it expires.

Never put passwords or tokens in this repository.

## Forms

The application form and the Contact form are ready and waiting for a backend. In the editor, open **Whole site → Forms** and enter the address of the form service; both use it. Until then, the application form sends nothing, and the Contact form opens the visitor's email app with the answers filled in.

Each form sends one `POST` request with JSON, for example:

```json
{ "form": "contact", "page": "/contact", "name": "…", "email": "…", "phone": "…", "company": "…", "reason": "…", "message": "…" }
```

The application form has a PDF question, so it is sent as `multipart/form-data` instead. Every answer is a field with the name of its question, and the PDF is a file:

```
form=application  page=/build-with-us  role=Founder Pitch
name  email  phone  based  link  background  company  website  stage  sector  problem  progress  team
role-wanted  idea  organization  position  mandate  need  consent=Yes  deck=<PDF file>
```

Only answered questions are sent, and which ones are asked depends on `role`. Several picks in one question arrive as one text, separated by commas. The names are in `content/pages/build-with-us.json`; a question added in the editor gets a name such as `question-…`. The browser allows PDF files up to 4 MB in total (`site/client.js`).

- Answer with any `2xx` status when the message is stored. The visitor then sees the thank-you message.
- Any other status keeps the visitor's answers on screen and shows the email address instead.
- If the service is on another domain, it must allow requests from the website (CORS, including `OPTIONS` and the `Content-Type` header).
- Check every answer again on the server, and limit how often one visitor can send. The browser checks are only a convenience.

## Moving to our own server

```
git clone <repository> && cd risinvc
npm ci
npm run build
npm start         # http://127.0.0.1:8888
```

Put nginx or a similar proxy with HTTPS in front, passing `Host`, `X-Forwarded-For` and `X-Forwarded-Proto`, and keep `npm start` running with systemd or pm2.

| Name | What it is |
| --- | --- |
| `PORT`, `HOST` | Where the server listens. Default `8888` on `127.0.0.1` |
| `TRUST_PROXY` | Set to `1` behind the proxy, and never without one |
| `EDITOR_LOCAL_STORE` | Folder for drafts. Default `.editor-data`. Keep it private and back it up |
| `AFTER_PUBLISH` | What runs after publishing. Default `git pull --ff-only && npm run build` |

The server's copy of the repository must be able to run `git pull` without a password. If a rebuild fails, the previous version stays online. Publish or discard open drafts before moving: they do not travel with the code. Change **Whole site → Logo and site address** at the same time.

## How it works

| Folder | Holds |
| --- | --- |
| `content/` | All words, lists and settings, as JSON. The editor changes these |
| `public/media/` | Pictures and logos |
| `site/` | Page templates, styles and browser script. `design.js` turns the Design settings into CSS variables, and `looks.js` turns the style of single elements (`looks` in the content) into CSS |
| `admin/` | The editor |
| `netlify/` | The editor's API: sign-in, drafts, publishing. Also used by our own server |
| `scripts/` | Build, server and redirects |

Drafts are kept in Netlify Blobs, or in a private folder on our own server. Publishing makes one Git commit, so one publish is one rebuild. On a Netlify deploy preview, the editor works on that preview's branch and cannot change the live site.

## Working on the code

Needs Node 20 or newer.

```
npm install
npm run build     # makes dist/
npm run dev       # http://localhost:8888, reads .env
npm run check     # looks for missing pictures and dead links
```

For local editing, put the variables above in a `.env` file, which Git ignores.
