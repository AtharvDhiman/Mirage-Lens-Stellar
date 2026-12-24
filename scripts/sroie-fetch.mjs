import { mkdirSync, existsSync, createWriteStream, createReadStream, renameSync } from 'node:fs'
import { pipeline } from 'node:stream/promises'
import { createHash } from 'node:crypto'
const revision = 'bffe40c26759f3376ec2b3ae9031dbba54cd587c'
const ids = {
  train: 'b18c16b4d8481e5e4537a1700e4616907fe4acd92d6362a7e430b0e866213887',
  test: '04f8f31b45944cc6e6459a7a95c851a721fc93ffec0a5c29ece9ded734a684c2',
}
const root = '.local/sroie/'
mkdirSync(root, { recursive: true })
for (const k of ['train', 'test']) {
  const file = root + k + '.parquet'
  const tmp = file + '.part'
  if (!existsSync(file)) {
    const r = await fetch(
      'https://huggingface.co/datasets/jsdnrs/ICDAR2019-SROIE/resolve/' +
        revision +
        '/data/' +
        k +
        '-00000-of-00001.parquet',
    )
    if (!r.ok) throw Error('Receipt set HTTP ' + r.status)
    console.log('Reading public split', k)
    await pipeline(r.body, createWriteStream(tmp))
  }
  const digest = createHash('sha256')
  for await (const chunk of createReadStream(existsSync(file) ? file : tmp)) digest.update(chunk)
  if (digest.digest('hex') !== ids[k]) throw Error('Receipt benchmark checksum mismatch')
  if (!existsSync(file)) renameSync(tmp, file)
  console.log('Verified', k)
}
