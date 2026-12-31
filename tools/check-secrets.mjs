import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const BACKEND_ENV_PATH = path.join(ROOT, 'apps', 'backend', '.env');
const FRONTEND_BUILD_DIR = path.join(ROOT, 'apps', 'frontend', '.next', 'static');

const SENSITIVE_KEY_PATTERN = /(SECRET|KEY|PASSWORD|PASS|TOKEN|MONGODB_URI|SMTP_USER)/i;

function parseEnv(filePath) {
  if (!fs.existsSync(filePath)) return [];
  const lines = fs.readFileSync(filePath, 'utf8').split(/\r?\n/);
  const entries = [];
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#') || !trimmed.includes('=')) continue;
    const eqIndex = trimmed.indexOf('=');
    const key = trimmed.slice(0, eqIndex).trim();
    const value = trimmed
      .slice(eqIndex + 1)
      .trim()
      .replace(/^["']|["']$/g, '');
    entries.push({ key, value });
  }
  return entries;
}

function collectFiles(dir) {
  if (!fs.existsSync(dir)) return [];
  const files = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...collectFiles(fullPath));
    } else if (/\.(js|mjs|cjs|css|json|html|txt|map)$/i.test(entry.name)) {
      files.push(fullPath);
    }
  }
  return files;
}

function main() {
  if (!fs.existsSync(FRONTEND_BUILD_DIR)) {
    console.error('Frontend build output not found. Run "pnpm build:frontend" first.');
    process.exit(1);
  }

  const backendEntries = parseEnv(BACKEND_ENV_PATH);
  const sensitiveValues = backendEntries.filter(
    ({ key, value }) =>
      SENSITIVE_KEY_PATTERN.test(key) &&
      value.length >= 10 &&
      !value.startsWith('REPLACE_WITH_') &&
      !value.startsWith('replace-with-'),
  );

  const files = collectFiles(FRONTEND_BUILD_DIR);
  const findings = [];

  for (const filePath of files) {
    const content = fs.readFileSync(filePath, 'utf8');
    for (const { key, value } of sensitiveValues) {
      if (content.includes(value)) {
        findings.push({
          key,
          file: path.relative(ROOT, filePath),
        });
      }
    }
  }

  if (findings.length > 0) {
    console.error('SECURITY CHECK FAILED: Potential backend secrets found in frontend bundle:');
    for (const finding of findings) {
      console.error(`  - Key "${finding.key}" detected in ${finding.file}`);
    }
    process.exit(1);
  }

  console.log(
    `SECURITY CHECK PASSED: Scanned ${files.length} frontend static asset(s) against ${sensitiveValues.length} sensitive backend env key(s). No secret values found.`,
  );
}

main();
