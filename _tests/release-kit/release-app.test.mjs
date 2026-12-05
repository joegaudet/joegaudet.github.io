// The release App setup (ember-workbench/release-kit/release-app.mjs).
import assert from 'node:assert/strict'
import { generateKeyPairSync, verify } from 'node:crypto'
import { describe, it } from 'node:test'

import { appJwt, manifest, manifestPage, saveCommands } from '../../ember-workbench/release-kit/release-app.mjs'

describe('release-app', () => {
  it('asks only for the rights the version PR and the tag push need, with no webhook', () => {
    const m = manifest('http://localhost:4567/done')
    assert.deepEqual(m.default_permissions, { contents: 'write', pull_requests: 'write' })
    assert.equal(m.public, false)
    assert.equal(m.hook_attributes.active, false)
    assert.equal(m.redirect_url, 'http://localhost:4567/done')
  })

  it('posts the manifest to the personal settings page with the state', () => {
    const html = manifestPage(manifest('http://localhost:1/done'), 'abc')
    assert.match(html, /action="https:\/\/github\.com\/settings\/apps\/new\?state=abc"/)
    assert.match(html, /method="post"/)
    assert.match(html, /\.submit\(\)/)
  })

  it('signs a JWT that GitHub accepts: RS256, issuer is the client ID, at most 10 minutes', () => {
    const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 })
    const pem = privateKey.export({ type: 'pkcs1', format: 'pem' })
    const now = 1_700_000_000
    const [head, body, sig] = appJwt({ clientId: 'Iv23abc', pem, now }).split('.')
    const decode = part => JSON.parse(Buffer.from(part, 'base64url').toString())
    assert.deepEqual(decode(head), { alg: 'RS256', typ: 'JWT' })
    const claims = decode(body)
    assert.equal(claims.iss, 'Iv23abc')
    assert.ok(claims.iat < now && claims.exp - claims.iat <= 600)
    assert.ok(verify('sha256', Buffer.from(`${head}.${body}`), publicKey, Buffer.from(sig, 'base64url')))
  })

  it('sets the variable and the secret in each repo; the key goes on stdin', () => {
    assert.deepEqual(saveCommands('joegaudet/jig', 'Iv23abc'), [
      ['variable', 'set', 'RELEASE_APP_CLIENT_ID', '--body', 'Iv23abc', '--repo', 'joegaudet/jig'],
      ['secret', 'set', 'RELEASE_APP_PRIVATE_KEY', '--repo', 'joegaudet/jig'],
    ])
  })
})
