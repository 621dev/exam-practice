import { execFile } from "node:child_process";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { writeFile, rename } from "node:fs/promises";

// DPAPI binds the encrypted value to the Windows user. Key material only travels over pipes.
async function transform(value, operation) {
  if (process.platform !== "win32") throw new Error("API 키 저장에는 Windows 사용자 암호화 기능이 필요합니다.");
  const script = [
    "$ErrorActionPreference = 'Stop'",
    "Add-Type -AssemblyName System.Security",
    "$bytes = [Convert]::FromBase64String([Console]::In.ReadToEnd())",
    `$result = [Security.Cryptography.ProtectedData]::${operation}($bytes, $null, 'CurrentUser')`,
    "[Console]::Out.Write([Convert]::ToBase64String($result))"
  ].join("\n");
  const shell = join(process.env.SystemRoot, "System32", "WindowsPowerShell", "v1.0", "powershell.exe");
  return new Promise((resolve, reject) => {
    const child = execFile(shell, ["-NoProfile", "-NonInteractive", "-Command", script],
      { windowsHide: true, timeout: 15000 }, (error, output) => {
        if (error || !output) reject(new Error("Windows에서 API 키를 처리할 수 없습니다. 로그인 계정을 확인하세요."));
        else resolve(output);
      });
    child.stdin.on("error", () => {});
    child.stdin.end(value);
  });
}

export async function secureSettings(settings, directory) {
  const profiles = [];
  for (const { key, ...profile } of settings.profiles) {
    if (key) profile.encryptedKey = await transform(Buffer.from(key).toString("base64"), "Protect");
    profiles.push(profile);
  }
  const safe = { ...settings, profiles };
  const temporary = new URL(randomUUID() + ".tmp", directory);
  await writeFile(temporary, JSON.stringify(safe, null, 2), { mode: 0o600 });
  await rename(temporary, new URL("connections.json", directory));
  return safe;
}

export async function apiKey(profile) {
  if (!profile.encryptedKey) return "";
  return Buffer.from(await transform(profile.encryptedKey, "Unprotect"), "base64").toString("utf8");
}
