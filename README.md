# CANTCHA

A tiny video CAPTCHA: watch the four-second clip and type the one word that is wrong.

## Run locally

```bash
npm start
```

Then open <http://localhost:3000>.

## Deploy

The app is a dependency-free Node.js static server. Railway detects `package.json`, runs `npm start`, and supplies the `PORT` environment variable.

A health check is available at `/healthz`.
