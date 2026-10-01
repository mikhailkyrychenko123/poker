// Runs the game for friends, without pnpm or Claude. Launched by start.cmd.
//
//   internet ──► router :443 ──► Caddy (HTTPS, the only open door)
//                                  ├─ /api, /socket.io ─► game server 127.0.0.1:3001
//                                  └─ everything else  ─► site        127.0.0.1:3000
//
// The site and the game server listen on 127.0.0.1 only, so nothing but Caddy
// is reachable from outside. Closing this window stops all three — then
// nothing on this PC answers on the forwarded port at all.
import { spawn } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const web = `${root}apps/web`;
const server = `${root}apps/server`;
const dataDir = `${root}data`;
const caddyExe = `${root}tools/caddy/caddy.exe`;
const next = "node_modules/next/dist/bin/next";
const BACKUPS_KEPT = 10;

function waitForEnter(message) {
  console.log(`\n${message}`);
  console.log("Нажмите Enter, чтобы закрыть окно.");
  createInterface({ input: process.stdin }).once("line", () => process.exit(1));
  return new Promise(() => {});
}

function portFree(port, host = "0.0.0.0") {
  return new Promise((resolve) => {
    const probe = createServer()
      .once("error", () => resolve(false))
      .once("listening", () => probe.close(() => resolve(true)))
      .listen(port, host);
  });
}

function readConfig() {
  const file = `${root}poker.config.json`;
  if (!existsSync(file)) return null;
  try {
    return JSON.parse(readFileSync(file, "utf8"));
  } catch {
    return null;
  }
}

/** Copies the database before anything opens it; keeps the newest few copies. */
function backupDatabase() {
  const db = `${dataDir}/poker.db`;
  if (!existsSync(db)) return;
  const dir = `${dataDir}/backups`;
  mkdirSync(dir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:T]/g, "-").slice(0, 19);
  copyFileSync(db, `${dir}/poker-${stamp}.db`);
  const old = readdirSync(dir)
    .filter((f) => /^poker-.*\.db$/.test(f))
    .sort()
    .slice(0, -BACKUPS_KEPT);
  for (const f of old) rmSync(`${dir}/${f}`);
}

function caddyfile({ publicIp, lanIp }) {
  const slash = (p) => p.replaceAll("\\", "/");
  return `{
	admin off
	# Browsers send no SNI for an IP address; without this Caddy has no certificate to offer.
	default_sni ${publicIp}
	storage file_system "${slash(dataDir)}/caddy"
	servers {
		timeouts {
			read_header 10s
			idle 2m
		}
	}
}

(app) {
	request_body {
		max_size 1MB
	}
	header {
		# defer: applied after Caddy and the app have written theirs, so "-Server" really removes it
		defer
		X-Content-Type-Options nosniff
		X-Frame-Options DENY
		Referrer-Policy no-referrer
		Permissions-Policy "camera=(), microphone=(), geolocation=()"
		-Server
	}
	@game path /api/* /socket.io/*
	reverse_proxy @game 127.0.0.1:3001
	reverse_proxy 127.0.0.1:3000
}

# Friends from the internet: HTTPS with a free 6-day Let's Encrypt certificate for the IP.
https://${publicIp} {
	tls {
		issuer acme {
			profile shortlived
		}
	}
	import app
}

# Home network and this PC: plain HTTP. Even if port 80 is forwarded (for the redirect
# to HTTPS), these plain-HTTP pages refuse anyone outside the home network.
http://${lanIp}, http://localhost, http://127.0.0.1 {
	@outside not remote_ip private_ranges
	abort @outside
	import app
}
`;
}

// ---------- checks ----------

const config = readConfig();
const internet = existsSync(caddyExe) && config?.publicIp && config?.lanIp;

const ports = internet ? [[3000, "127.0.0.1"], [3001, "127.0.0.1"], [80], [443]] : [[3000], [3001]];
for (const [port, host] of ports) {
  if (!(await portFree(port, host))) {
    await waitForEnter(`Порт ${port} уже занят — похоже, игра уже запущена. Закройте другое окно игры и запустите start.cmd снова.`);
  }
}

if (!internet) {
  console.log("Внимание: Caddy или poker.config.json не найдены — игра будет доступна только в домашней сети, без интернета.\n");
}

backupDatabase();

// ---------- build ----------

// The live game gets its own build folder; development builds use .next and can't break it.
const env = {
  ...process.env,
  NEXT_DIST_DIR: ".next-prod",
  ...(internet
    ? {
        NEXT_PUBLIC_SAME_ORIGIN: "1",
        HOST: "127.0.0.1",
        PUBLIC_URL: `https://${config.publicIp}`,
        WEB_ORIGIN: [`https://${config.publicIp}`, `http://${config.lanIp}`, "http://localhost", "http://127.0.0.1"].join(","),
      }
    : {}),
};

function run(command, args, cwd) {
  return spawn(command, args, { cwd, stdio: "inherit", env });
}

console.log(`Node.js ${process.version}: ${process.execPath}`);
console.log("Собираю сайт (около минуты)...\n");
const build = run(process.execPath, [next, "build"], web);
if ((await new Promise((resolve) => build.once("exit", resolve))) !== 0) {
  await waitForEnter("Сборка не удалась — пришлите текст ошибки выше.");
}

// ---------- run ----------

const children = [
  run(process.execPath, [next, "start", ...(internet ? ["-H", "127.0.0.1"] : [])], web),
  run(process.execPath, ["--import", "tsx", "src/index.ts"], server),
];
if (internet) {
  const file = `${dataDir}/caddy/Caddyfile`;
  mkdirSync(`${dataDir}/caddy`, { recursive: true });
  writeFileSync(file, caddyfile(config));
  children.push(run(caddyExe, ["run", "--config", file, "--adapter", "caddyfile"], root));
}

console.log("\nИгра запущена:");
if (internet) {
  console.log(`  друзьям в интернете — https://${config.publicIp}   (обязательно с https://)`);
  console.log(`  в домашней сети     — http://${config.lanIp}`);
  console.log("  на этом компьютере  — http://localhost");
  console.log("  (адрес https://" + config.publicIp + " изнутри домашней сети открывает роутер — дома используйте адреса выше)");
} else {
  console.log("  на этом компьютере — http://localhost:3000");
  console.log(`  в домашней сети    — http://${config?.lanIp ?? "192.168.0.101"}:3000`);
}
console.log("Чтобы остановить игру и закрыть доступ снаружи, закройте это окно.\n");

for (const child of children) {
  child.once("exit", (code) => {
    for (const other of children) if (other !== child) other.kill();
    waitForEnter(`Один из процессов остановился (код ${code}). Игра выключена. Пришлите текст выше, если это неожиданно.`);
  });
}
