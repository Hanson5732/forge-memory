// Home directory resolution, in one place.
//
// Node's os.homedir() honours $HOME on POSIX but ignores it on
// Windows, where it reads %USERPROFILE% instead. That difference
// broke test isolation on Windows (2026-12-07): the suites set
// HOME to a temp dir, homedir() still returned the real
// C:\Users\<user>, and the CLI under test read and wrote the
// developer's real ~/.forge-memory and harness files — parallel
// suites then collided on the same real index.db ("database is
// locked") and counts never matched the temp fixtures.
//
// homeDir() therefore honours an explicit $HOME first, then falls
// back to homedir(). On a normal Windows machine $HOME is unset,
// so this is exactly homedir(). The one guard: a POSIX-style HOME
// from Git Bash (/c/Users/...) is not a native Windows path and
// must not redirect writes to C:\c\Users\... — homedir()
// (%USERPROFILE%) is correct there, so only native absolute paths
// (C:\..., C:/..., \\server\...) are honoured on Windows.
import { homedir } from "node:os";

export function homeDir(): string {
  const envHome = process.env.HOME?.trim();
  if (envHome) {
    if (process.platform !== "win32") return envHome;
    if (/^[A-Za-z]:[\\/]/.test(envHome) || envHome.startsWith("\\\\")) return envHome;
  }
  return homedir();
}
