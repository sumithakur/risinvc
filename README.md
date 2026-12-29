# Risin Ventures website

The website and its content editor. Both run on Netlify, with no other service to pay for.

## Editing the website

Open `/admin` on the website and sign in.

- Click any text in the preview to edit it, or pick a page or list on the left.
- Every change is saved as a private draft. Nobody sees it until you press **Publish**.
- Publishing sends everything in the draft together. The site updates in about a minute.
- **Undo** works on everything, and **Earlier versions** brings back any past version.
- **Checks** points out missing pictures, dead links and any words your team wants to avoid.

## Setting up the editor

In Netlify, open **Project configuration → Environment variables** and set these. Deploy once afterwards.

| Name | Needed | What it is |
| --- | --- | --- |
| `CMS_USER` | Yes | Name to sign in with |
| `CMS_PASS` | Yes | Password, at least 12 characters |
| `GITHUB_TOKEN` | Yes | Lets the editor publish. See below |
| `CMS_USERS` | No | More people, as `name:password,name:password` |
| `GITHUB_REPO` | No | Only if the repository moves. Default `sumithakur/risinvc` |
| `GITHUB_BRANCH` | No | Only if the live branch is not Netlify's production branch |
| `SESSION_SECRET` | No | A long random text. The editor makes its own if this is empty |

To create the token: GitHub → Settings → Developer settings → Fine-grained personal access tokens. Give it access to this repository only, with **Contents: Read and write**, and note the date it expires.

Never put passwords or tokens in this repository.

## How it works

| Folder | Holds |
| --- | --- |
| `content/` | All words, lists and settings, as JSON. The editor changes these |
| `public/media/` | Pictures and logos |
| `site/` | Page templates, styles and browser script |
| `admin/` | The editor |
| `netlify/` | The editor's API: sign-in, drafts, publishing |
| `scripts/` | Build, local preview and redirects |

Drafts are kept in Netlify Blobs. Publishing makes one Git commit, so one publish is one Netlify deploy. On a Netlify deploy preview, the editor works on that preview's branch and cannot change the live site.

## Working on the code

Needs Node 20 or newer.

```
npm install
npm run build     # makes dist/
npm run dev       # http://localhost:8888, reads .env
npm run check     # looks for missing pictures and dead links
```

For local editing, put the variables above in a `.env` file, which Git ignores.
