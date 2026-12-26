/**
 * check-names.mjs: looks for private names in what is about to become public. The list of them is a file outside the repository
 * (git config check.privateNames), one regular expression a line, # for a remark: written here, or as a hash of a short name, it would tell them.
 *   node scripts/check-names.mjs            the files of HEAD
 *   node scripts/check-names.mjs <commit>   the files of that commit
 *   --push                                  as the pre-push hook: every commit that the remote does not have, with its message, and the name of the branch or tag
 * It tells the place and never the word. Without a list it fails: a check that cannot look has not passed.
 */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const git = (...args) => execFileSync('git', args, { encoding: 'utf8', maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'ignore'] });
const quiet = (...args) => { try { return git(...args).trim(); } catch { return ''; } };
const lines = (text) => text.split(/\r?\n/).filter(Boolean);

const file = process.env.PRIVATE_NAMES_FILE || quiet('config', 'check.privateNames');
let words = [];
try { words = lines(readFileSync(file, 'utf8')).map((line) => line.trim()).filter((line) => line && !line.startsWith('#')); } catch { /* told below */ }
if (words.length === 0) { console.error('check-names: no list of private names. Set it with: git config check.privateNames <file>'); process.exit(2); }
const isPrivate = (text) => words.some((word) => new RegExp(word, 'iu').test(text));

const found = new Set();
function look(commit) {
  const at = commit.slice(0, 7);
  for (const path of lines(git('ls-tree', '-r', '--name-only', commit))) {
    if (isPrivate(path)) found.add(`${at} the name of a file`);
    git('show', `${commit}:${path}`).split('\n').forEach((line, i) => { if (isPrivate(line)) found.add(`${at} ${isPrivate(path) ? '(file)' : path}:${i + 1}`); });
  }
}
const isNone = (hash) => /^0+$/.test(hash);

const args = process.argv.slice(2);
if (args.includes('--push')) {
  for (const line of lines(readFileSync(0, 'utf8'))) {
    const [, local, remoteRef] = line.split(' ');
    if (isNone(local)) continue;
    if (isPrivate(remoteRef)) found.add('the name of the branch or tag');
    if (quiet('cat-file', '-t', local) === 'tag' && isPrivate(git('cat-file', 'tag', local))) found.add('the message of the tag');
    const commits = lines(git('rev-list', local, '--not', '--remotes'));
    for (const commit of commits) {
      if (isPrivate(git('log', '-1', '--format=%B', commit))) found.add(`${commit.slice(0, 7)} its message`);
      look(commit);
    }
    if (commits.length === 0) look(quiet('rev-parse', `${local}^{commit}`));
  }
} else look(quiet('rev-parse', `${args[0] ?? 'HEAD'}^{commit}`));

if (found.size > 0) { console.error(['check-names: private names in', ...found].join('\n  ')); process.exit(1); }
console.log('check-names: none');
