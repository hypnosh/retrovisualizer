# Welcome to your Lovable project

This project was built with [Lovable](https://lovable.dev).

## Build with Lovable

Open your project in the [Lovable editor](https://lovable.dev) and keep building.

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: connect the project to GitHub and every change made in Lovable is committed straight to your repository.
- **Full ownership**: this code is yours. Push to your repository and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```

## Deploy to GitHub Pages

`.github/workflows/deploy-pages.yml` builds the static site and publishes it to GitHub Pages
on every push to `main` (and on a manual run from the Actions tab).

1. Connect this project to a GitHub repository: **Project settings → Git**.
2. In that repository: **Settings → Pages → Build and deployment → Source: GitHub Actions**.
3. Push. The workflow derives the site's base path from the repository name, so a project site
   at `https://<owner>.github.io/<repo>/` and a user site at `https://<owner>.github.io` both
   work with no edits.

The build is static on purpose: the visualizer runs entirely in the browser, so Pages needs no
server. `GH_PAGES_BASE` (set by the workflow) is what switches the build into static mode —
without it, the build behaves exactly as it does for Lovable's own hosting.

To preview the same build locally:

```sh
GH_PAGES_BASE=/<repository-name>/ npm run build
npx serve dist/client
```

## Built with

- TanStack Start
- TypeScript
- React
- Tailwind CSS
