#!/usr/bin/env node
import { run } from "./commands.js";
try {
  process.stdout.write(await run(process.argv.slice(2)));
} catch (error) {
  console.error(error instanceof Error ? error.message : "Command failed");
  process.exitCode = 1;
}
