import { realpathSync, readFileSync, existsSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { resolve } from 'node:path'
import { strict as assert } from 'node:assert'
const repo = 'AtharvDhiman/Mirage-Lens-Stellar',
  url = 'https://github.com/' + repo + '.git'
const run = (cmd, ...args) => execFileSync(cmd, args, { encoding: 'utf8' }).trim()
const git = (...args) => run('git', ...args)
const api = (path) => JSON.parse(run('gh', 'api', '--hostname', 'github.com', path))
assert.equal(JSON.parse(readFileSync('.edition.json', 'utf8')).repository, repo)
assert.equal(realpathSync('.'), realpathSync(git('rev-parse', '--show-toplevel')))
assert.equal(realpathSync('.git'), resolve('.git'))
assert.equal(realpathSync(git('rev-parse', '--absolute-git-dir')), resolve('.git'))
assert.equal(existsSync('.git/objects/info/alternates'), false)
assert.equal(git('remote'), 'origin')
assert.equal(git('remote', 'get-url', '--all', 'origin'), url)
assert.equal(git('remote', 'get-url', '--push', '--all', 'origin'), url)
assert.equal(git('branch', '--show-current'), 'main')
assert.equal(git('rev-list', '--max-parents=0', 'HEAD'), '0078558b7bbcf4b43a3e8d55adbc0304e97c41c7')
const account = api('user'),
  target = api('repos/' + repo)
assert.equal(account.login, 'AtharvDhiman')
assert.equal(account.id, 181313419)
assert.equal(target.owner.id, account.id)
assert.equal(target.id, 1509766608)
assert.equal(target.full_name, repo)
assert.equal(target.fork, false)
assert.equal(target.clone_url, url)
assert.equal(target.visibility, 'public')
if (target.has_pages) {
  const pages = api('repos/' + repo + '/pages')
  assert.equal(pages.html_url.toLowerCase(), 'https://atharvdhiman.github.io/mirage-lens-stellar/')
  assert.equal(pages.cname, null)
  assert.equal(pages.build_type, 'workflow')
}
console.log('Verified', repo, target.id, realpathSync('.'), url, 'Pages', target.has_pages)
