// Builds the site and runs it together with the game server, without pnpm or Claude.
// Launched by start.cmd with the node.exe it found. Close the window to stop everything.
import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const web = `${root}apps/web`;
const server = `${root}apps/server`;
const next = "node_modules/next/dist/bin/next";

function waitForEnter(message) {
  console.log(`\n${message}`);
  console.log("Нажмите Enter, чтобы закрыть окно.");
  const rl = createInterface({ input: process.stdin });
  rl.once("line", () => process.exit(1));
}

function portFree(port) {
  return new Promise((resolve) => {
    const probe = createServer()
      .once("error", () => resolve(false))
      .once("listening", () => probe.close(() => resolve(true)))
      .listen(port, "0.0.0.0");
  });
}

// The live game gets its own build folder; development builds use .next and can't break it.
const env = { ...process.env, NEXT_DIST_DIR: ".next-prod" };

function run(args, cwd) {
  return spawn(process.execPath, args, { cwd, stdio: "inherit", env });
}

for (const port of [3000, 3001]) {
  if (!(await portFree(port))) {
    waitForEnter(`Порт ${port} уже занят — похоже, игра уже запущена. Закройте другое окно игры и запустите start.cmd снова.`);
    await new Promise(() => {});
  }
}

console.log(`Node.js ${process.version}: ${process.execPath}`);
console.log("Собираю сайт (около минуты)...\n");
const build = run([next, "build"], web);
const buildCode = await new Promise((resolve) => build.once("exit", resolve));
if (buildCode !== 0) {
  waitForEnter("Сборка не удалась — пришлите текст ошибки выше.");
  await new Promise(() => {});
}

const children = [run([next, "start"], web), run(["--import", "tsx", "src/index.ts"], server)];

console.log("\nИгра запущена:");
console.log("  на этом компьютере — http://localhost:3000");
console.log("  в домашней сети    — http://192.168.0.101:3000");
console.log("Чтобы остановить игру, закройте это окно.\n");

for (const child of children) {
  child.once("exit", (code) => {
    for (const other of children) if (other !== child) other.kill();
    waitForEnter(`Один из серверов остановился (код ${code}). Пришлите текст выше, если это неожиданно.`);
  });
}
