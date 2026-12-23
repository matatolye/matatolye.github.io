import express from "express";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = Number(process.env.PORT) || 3000;
const HOST = "0.0.0.0";

const BLOCKED_PREFIXES = [
  "/node_modules",
  "/tests",
  "/.git",
  "/public/assets/aistudio",
  "/private-deposu",
  "/scripts",
];

const BLOCKED_FILES = new Set([
  "/server.js",
  "/package.json",
  "/package-lock.json",
  "/metadata.json",
  "/firestore.rules",
]);

app.use((req, res, next) => {
  const reqPath = req.path;
  if (
    BLOCKED_FILES.has(reqPath) ||
    BLOCKED_PREFIXES.some((prefix) => reqPath === prefix || reqPath.startsWith(`${prefix}/`)) ||
    reqPath.split("/").some((segment) => segment.startsWith("."))
  ) {
    return res.status(404).end();
  }
  next();
});

app.use(
  express.static(__dirname, {
    dotfiles: "ignore",
    index: "index.html",
  })
);

app.use((req, res) => {
  if (req.method !== "GET" && req.method !== "HEAD") {
    return res.status(405).end();
  }
  if (path.extname(req.path)) {
    return res.status(404).end();
  }
  res.sendFile(path.join(__dirname, "index.html"));
});

const server = app.listen(PORT, HOST, () => {
  console.log(`Server listening on http://${HOST}:${PORT}`);
});

const shutdown = () => {
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 2000).unref();
};

process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
