// Secret scan before every memory write. Keep the list small and
// explicit; a hit blocks the write and names the pattern, never the secret.
const PATTERNS: Array<{ name: string; re: RegExp }> = [
  { name: "openai-key", re: /sk-[A-Za-z0-9_-]{20,}/ },
  { name: "anthropic-key", re: /sk-ant-[A-Za-z0-9_-]{20,}/ },
  { name: "github-token", re: /ghp_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}/ },
  { name: "aws-access-key", re: /AKIA[0-9A-Z]{16}/ },
  { name: "private-key", re: /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/ },
  { name: "generic-api-key", re: /(api[_-]?key|access[_-]?token)\s*[:=]\s*['"]?[A-Za-z0-9_-]{16,}/i },
];

export function scanSecrets(text: string): string[] {
  return PATTERNS.filter((p) => p.re.test(text)).map((p) => p.name);
}
