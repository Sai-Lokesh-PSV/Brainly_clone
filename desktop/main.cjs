/**
 * Learn Anything desktop app (Electron).
 *
 * Starts the bundled Next.js server on a free 127.0.0.1 port with Electron's own Node runtime,
 * then shows it in a window. Courses live in the user's data folder so generated courses survive
 * updates; the courses shipped with the app are copied in, and updated only when the user hasn't
 * changed their copy. Claude is reached through the user's Claude CLI (on Windows, a Windows
 * `claude` or the one inside WSL), or ANTHROPIC_API_KEY.
 *
 *   --self-test=<file>  start everything without a window, check it works, write a JSON report, exit
 */
const { app, BrowserWindow, shell, dialog } = require("electron");
const { spawn } = require("node:child_process");
const fs = require("node:fs");
const http = require("node:http");
const net = require("node:net");
const path = require("node:path");
const { seedCourses } = require("./courses.cjs");

const selfTestArg = process.argv.find((a) => a.startsWith("--self-test"));
const selfTestFile = selfTestArg ? selfTestArg.split("=")[1] || path.join(process.cwd(), "self-test.json") : null;

// Packaged: resources/{server,courses,generator}. Development (`electron .`): the repo's build output.
const root = app.isPackaged ? process.resourcesPath : path.join(__dirname, "..");
const paths = {
  server: app.isPackaged ? path.join(root, "server", "server.js") : path.join(root, ".next", "standalone", "server.js"),
  bundledCourses: app.isPackaged ? path.join(root, "courses") : path.join(root, "content", "courses"),
  generator: app.isPackaged ? path.join(root, "generator", "generate.cjs") : path.join(root, "dist", "generate.cjs"),
};

let serverProcess = null;
let mainWindow = null;
let serverUrl = null;

if (!selfTestFile && !app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on("second-instance", () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });
  app.whenReady().then(selfTestFile ? runSelfTest : start).catch(fail);
}

app.on("window-all-closed", () => app.quit());
app.on("before-quit", stopServer);

// ------------------------------------------------------------------ server

function freePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on("error", reject);
    srv.listen(0, "127.0.0.1", () => {
      const { port } = srv.address();
      srv.close(() => resolve(port));
    });
  });
}

function get(url, timeoutMs = 5000) {
  return new Promise((resolve, reject) => {
    const req = http.get(url, { timeout: timeoutMs }, (res) => {
      let body = "";
      res.setEncoding("utf8");
      res.on("data", (d) => (body += d));
      res.on("end", () => resolve({ status: res.statusCode, body }));
    });
    req.on("timeout", () => req.destroy(new Error("timeout")));
    req.on("error", reject);
  });
}

async function startServer() {
  const dataDir = app.getPath("userData");
  const coursesDir = path.join(dataDir, "courses");
  const logDir = path.join(dataDir, "logs");
  fs.mkdirSync(logDir, { recursive: true });
  seedCourses(paths.bundledCourses, coursesDir);

  const port = await freePort();
  const log = fs.openSync(path.join(logDir, "server.log"), "a");
  fs.writeSync(log, `\n--- ${new Date().toISOString()} starting on port ${port}\n`);
  serverProcess = spawn(process.execPath, [paths.server], {
    cwd: path.dirname(paths.server),
    env: {
      ...process.env,
      ELECTRON_RUN_AS_NODE: "1",
      NODE_ENV: "production",
      PORT: String(port),
      HOSTNAME: "127.0.0.1",
      COURSES_DIR: coursesDir,
      LEARN_GENERATOR: paths.generator,
    },
    stdio: ["ignore", log, log],
    windowsHide: true,
  });
  serverProcess.on("exit", (code) => {
    if (code && !app.isQuitting) fail(new Error(`The app's server stopped (code ${code}). See ${path.join(logDir, "server.log")}`));
  });

  const url = `http://127.0.0.1:${port}`;
  const deadline = Date.now() + 60_000;
  while (Date.now() < deadline) {
    try {
      const res = await get(`${url}/api/health/`, 3000);
      if (res.status === 200) return { url, coursesDir, logDir, health: JSON.parse(res.body) };
    } catch {}
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`The app's server didn't start. See ${path.join(logDir, "server.log")}`);
}

function stopServer() {
  app.isQuitting = true;
  if (serverProcess && !serverProcess.killed) serverProcess.kill();
}

// ------------------------------------------------------------------ window

/** Opens a web link in the user's browser. LEARN_NO_EXTERNAL=1 (tests) only records it. */
const openedExternally = [];
function openExternal(target) {
  if (!/^https?:\/\//.test(target)) return;
  openedExternally.push(target);
  if (process.env.LEARN_NO_EXTERNAL === "1") return;
  shell.openExternal(target).catch((err) => console.error("couldn't open link:", err));
}
global.learnOpenedExternally = openedExternally;

async function start() {
  mainWindow = new BrowserWindow({
    width: 1240,
    height: 860,
    minWidth: 380,
    minHeight: 560,
    title: "Learn Anything",
    backgroundColor: "#f3f3ee",
    autoHideMenuBar: true,
    show: false,
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true },
  });
  mainWindow.once("ready-to-show", () => mainWindow.show());
  await mainWindow.loadFile(path.join(__dirname, "loading.html"));

  const { url } = await startServer();
  serverUrl = url;

  // Stay inside the app; anything else opens in the user's browser.
  const isApp = (target) => target.startsWith(`${serverUrl}/`) || target === serverUrl;
  mainWindow.webContents.setWindowOpenHandler(({ url: target }) => {
    openExternal(target);
    return { action: "deny" };
  });
  mainWindow.webContents.on("will-navigate", (event, target) => {
    if (!isApp(target)) {
      event.preventDefault();
      openExternal(target);
    }
  });
  await mainWindow.loadURL(`${serverUrl}/`);
}

function fail(err) {
  console.error(err);
  if (selfTestFile) {
    writeReport({ ok: false, error: String(err && err.message ? err.message : err) });
    stopServer();
    app.exit(1);
    return;
  }
  dialog.showErrorBox("Learn Anything couldn't start", String(err && err.message ? err.message : err));
  stopServer();
  app.exit(1);
}

// ------------------------------------------------------------------ self-test

function writeReport(report) {
  fs.mkdirSync(path.dirname(path.resolve(selfTestFile)), { recursive: true });
  fs.writeFileSync(selfTestFile, JSON.stringify(report, null, 2));
}

async function runSelfTest() {
  const started = Date.now();
  const { url, coursesDir, health } = await startServer();
  const courses = fs.readdirSync(coursesDir).filter((d) => fs.existsSync(path.join(coursesDir, d, "course.json")));
  const checks = {};
  const home = await get(`${url}/`);
  checks.home = home.status === 200 && home.body.includes("Learn anything");
  const first = courses[0];
  if (first) {
    const course = JSON.parse(fs.readFileSync(path.join(coursesDir, first, "course.json"), "utf8"));
    const lesson = course.units[0].lessons[0];
    checks.course = (await get(`${url}/courses/${first}/`)).status === 200;
    checks.lesson = (await get(`${url}/courses/${first}/${lesson.id}/`)).status === 200;
  }
  checks.notFound = (await get(`${url}/courses/no-such-course/`)).status === 404;
  checks.generatorBundled = fs.existsSync(paths.generator);
  const ok = Object.values(checks).every(Boolean) && courses.length > 0;
  writeReport({
    ok,
    version: app.getVersion(),
    platform: process.platform,
    seconds: Math.round((Date.now() - started) / 100) / 10,
    courses: courses.length,
    claude: health,
    checks,
  });
  stopServer();
  app.exit(ok ? 0 : 1);
}
