// Masks secrets in a shell command, then cuts it for a report.

const MASK = '***';
const SECRET_NAME = /token|secret|password|passwd|key/i;
// A value: double-quoted, single-quoted or bare (up to a space or a quote).
const VALUE = String.raw`(?:"[^"]*"|'[^']*'|[^\s'"]+)`;

// A word that is a redirect or a shell separator, not a value: `<`, `>file`, `2>&1`, `|`, `;`, `&`.
const NOT_REDIRECT = String.raw`(?![<>|;&]|\d+[<>])`;

function maskValue(value) {
  const q = value[0];
  if ((q === '"' || q === "'") && value.length >= 2 && value.endsWith(q)) return q + MASK + q;
  return MASK;
}

const RULES = [
  // The password in a URL: scheme://user:password@host
  [/\b([a-z][a-z0-9+.-]*:\/\/[^\s:@/'"]*:)([^\s@/'"]+)(?=@)/gi, (_, head) => head + MASK],
  // The value after Bearer.
  [/\b(Bearer\s+)([^\s'"]+)/gi, (_, head) => head + MASK],
  // The whole value after Authorization: when it is not Bearer, any scheme. Inside quotes: up to
  // the closing quote; without quotes: up to the end of the line or a shell separator.
  [/(["'])(Authorization:(?!\s*(?:Bearer\b|\*\*\*))\s*)[^\n]*?(?=\1)/gi, (_, quote, head) => quote + head + MASK],
  [/(?<!["'])\b(Authorization:(?!\s*(?:Bearer\b|\*\*\*))\s*)[^\n;&|]*?(?=\s*(?:[;&|]|$))/gim,
    (_, head) => head + MASK],
  // The password after `-u user:` or `--user user:` (curl and the like).
  [/(?<![\w-])(-u|--user)(=|\s+)(["'])([^\s:'"]*:)[^\n]*?(?=\3)/g,
    (all, name, sep, quote, user) => name + sep + quote + user + MASK],
  [/(?<![\w-])(-u|--user)(=|\s+)([^\s:'"]*:)[^\s'"]+/g, (all, name, sep, user) => name + sep + user + MASK],
  // A header whose name names a secret: "x-api-key: v", X-Auth-Token: v. Inside quotes: up to the closing quote;
  // without quotes: one value. Authorization has its own rules above.
  [/(["'])([A-Za-z][\w-]*:(?!\/\/)[ \t]*)[^\n]*?(?=\1)/g,
    (all, quote, head) => (SECRET_NAME.test(head) && !/^authorization:/i.test(head) ? quote + head + MASK : all)],
  [new RegExp(String.raw`(?<![\w-])([A-Za-z][\w-]*:)([ \t]+)${NOT_REDIRECT}(${VALUE})`, 'g'),
    (all, name, sep, value) => (SECRET_NAME.test(name) && !/^authorization:/i.test(name) && value !== MASK
      ? name + sep + maskValue(value) : all)],
  // An option whose name names a secret: --password=x, --api-key x. Its value is never a redirect or a separator.
  [new RegExp(String.raw`(?<![\w-])(--?[A-Za-z][\w-]*)(=|\s+)(?!-)${NOT_REDIRECT}(${VALUE})`, 'g'),
    (all, name, sep, value) => (SECRET_NAME.test(name) ? name + sep + maskValue(value) : all)],
  // A variable assignment whose name names a secret: SDD_HUB_TOKEN=x, export MY_SECRET="x".
  [new RegExp(String.raw`(?<![\w$-])([A-Za-z_][\w]*)=(${VALUE})`, 'g'),
    (all, name, value) => (SECRET_NAME.test(name) && value !== MASK ? `${name}=${maskValue(value)}` : all)],
  // Values with a known key prefix.
  [/(?<![\w-])(?:sk-|ghp_|gho_|github_pat_|xoxb-|xoxp-|AKIA)[\w-]+/g, () => MASK],
];

export function maskSecrets(text) {
  let out = String(text ?? '');
  for (const [re, fn] of RULES) out = out.replace(re, fn);
  return out;
}

export function shortCommand(text, max = 120) {
  const flat = maskSecrets(text).replace(/\r\n|\r|\n/g, ' ');
  const chars = Array.from(flat);
  return chars.length > max ? chars.slice(0, max).join('') + '…' : flat;
}
