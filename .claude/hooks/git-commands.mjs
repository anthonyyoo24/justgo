import { shellText } from './shell-text.mjs';

// The git commands in Bash text, as a hook should read them: each simple
// command that runs git, with its subcommand and the words after it. Quoted
// strings and heredoc bodies are data (see shell-text.mjs). no-git-stash and
// stage-by-name read git through this one parser.

// Words that may come before `git` in one simple command: shell keywords and
// commands that run another command. After one of these, every word up to
// `git` counts as its option or argument, as in `sudo -u bob git stash` or
// `timeout 10 git stash`.
const leaders = new Set([
  'if',
  'then',
  'else',
  'elif',
  'do',
  'while',
  'until',
  '!',
  'command',
  'env',
  'exec',
  'nohup',
  'time',
  'nice',
  'sudo',
  'timeout',
  'xargs',
  'caffeinate',
]);

// git's own options that take the next word as their value, as in
// `git -C <dir>` or `git --git-dir <path>`. The `--opt=value` form is one word.
const valueOptions = new Set([
  '-C',
  '-c',
  '--git-dir',
  '--work-tree',
  '--namespace',
  '--super-prefix',
  '--config-env',
]);

// `\git` skips an alias and still runs git.
const isGit = (word) => /(?:^|\/)git$/.test(word.replace(/^\\/, ''));
const isAssignment = (word) => /^[A-Za-z_]\w*=/.test(word);
// A redirection such as `>out`, `2>&1` or `<in` is one word. A bare operator
// such as `>` or `2>` takes the next word as its target.
const redirection = /^(?:\d*|&)(?:>>?|<|>&|<&)/;
const bareRedirection = /^(?:\d*|&)(?:>>?|<|>&|<&)$/;

// Words before the command: assignments and redirections.
function skipPrefix(words, from) {
  let at = from;
  while (at < words.length) {
    if (isAssignment(words[at])) at += 1;
    else if (bareRedirection.test(words[at])) at += 2;
    else if (redirection.test(words[at])) at += 1;
    else break;
  }
  return at;
}

// One simple command's git call, or undefined when it runs no git. Words are
// read one at a time, so the time stays linear in the text.
function gitOf(part) {
  const words = part
    .split(/\s+/)
    .map((word) => word.replace(/^[{!$]+|[)}]+$/g, ''))
    .filter(Boolean);
  let at = skipPrefix(words, 0);
  if (at >= words.length) return undefined;
  if (!isGit(words[at])) {
    if (!leaders.has(words[at])) return undefined;
    at = words.findIndex((word, index) => index > at && isGit(word));
    if (at === -1) return undefined;
  }
  at += 1;
  for (;;) {
    const word = words[at];
    if (word === undefined) break;
    if (bareRedirection.test(word)) at += 2;
    else if (redirection.test(word)) at += 1;
    else if (valueOptions.has(word)) at += 2;
    else if (word.startsWith('-')) at += 1;
    else break;
  }
  if (at >= words.length) return { sub: '', args: [] };
  return { sub: words[at], args: words.slice(at + 1) };
}

// `>&` and `<&` join two words of a redirection, not two commands, so
// `2>&1` reads as the one word `2>1` before the text splits on `&`.
export function gitCommands(command) {
  return shellText(command)
    .replace(/([<>])&/g, '$1')
    .split(/&&|\|\||[;|&\n`(]/)
    .map(gitOf)
    .filter(Boolean);
}
