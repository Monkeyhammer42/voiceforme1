const { spawn } = require("child_process");
const path = require("path");

function spawnProc(cmd, args, label, env = {}) {
  const proc = spawn(cmd, args, {
    stdio: "inherit",
    env: { ...process.env, ...env },
    cwd: path.resolve(__dirname, ".."),
  });
  proc.on("error", (err) => console.error(`[${label}] error:`, err.message));
  proc.on("exit", (code) => {
    if (code !== 0) console.error(`[${label}] exited with code ${code}`);
  });
  return proc;
}

const server = spawnProc(
  "node_modules/.bin/tsx",
  ["watch", "server/src/index.ts"],
  "server"
);

const client = spawnProc(
  "node_modules/.bin/vite",
  ["--config", "client/vite.config.ts"],
  "client"
);

process.on("SIGTERM", () => {
  server.kill();
  client.kill();
  process.exit(0);
});
process.on("SIGINT", () => {
  server.kill();
  client.kill();
  process.exit(0);
});
