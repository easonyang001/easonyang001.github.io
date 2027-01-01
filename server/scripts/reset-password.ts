import "dotenv/config";
import { createInterface } from "node:readline/promises";
import bcrypt from "bcryptjs";
import { pool } from "../src/db.js";

// Sets a new password for an existing admin user. The password is typed in the
// terminal (not echoed) and only its bcrypt hash is stored.

const CTRL_C = "\u0003";
const BACKSPACE = "\u007f";

function promptPassword(question: string): Promise<string> {
  return new Promise((resolve) => {
    process.stdout.write(question);
    let password = "";
    process.stdin.resume();
    process.stdin.setRawMode(true);
    process.stdin.setEncoding("utf8");
    const onData = (char: string) => {
      if (char === "\r" || char === "\n") {
        process.stdin.setRawMode(false);
        process.stdin.removeListener("data", onData);
        process.stdout.write("\n");
        resolve(password);
        return;
      }
      if (char === CTRL_C) process.exit(1);
      if (char === BACKSPACE || char === "\b") {
        password = password.slice(0, -1);
        return;
      }
      password += char;
    };
    process.stdin.on("data", onData);
  });
}

async function main() {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const username = (await rl.question("Username: ")).trim();
  rl.close();
  const password = await promptPassword("New password: ");
  const again = await promptPassword("Repeat new password: ");

  if (!username || !password) throw new Error("帳號與密碼都必填。");
  if (password !== again) throw new Error("兩次輸入的密碼不一致，未更改。");
  if (password.length < 12) throw new Error("密碼至少 12 個字元，未更改。");

  const hash = await bcrypt.hash(password, 12);
  const result = await pool.query("update users set password_hash = $1 where username = $2", [hash, username]);
  if (result.rowCount !== 1) throw new Error(`找不到帳號「${username}」，未更改。`);
  console.log(`已更新「${username}」的密碼。`);
}

main()
  .catch((err: unknown) => {
    console.error((err as Error).message ?? "重設失敗");
    process.exitCode = 1;
  })
  .finally(() => pool.end().catch(() => {}));
