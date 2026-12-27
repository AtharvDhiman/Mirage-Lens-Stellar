import { closeSync, constants, fstatSync, lstatSync, openSync, readSync } from 'node:fs'

export function readLocal(path: string, fileLimit: number) {
  const entry = lstatSync(path)
  if (!entry.isFile() || entry.size > fileLimit) throw Error()
  const fd = openSync(
    path,
    constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0),
  )
  try {
    const file = fstatSync(fd)
    if (!file.isFile() || file.dev !== entry.dev || file.ino !== entry.ino || file.size > fileLimit)
      throw Error()
    const bytes = Buffer.alloc(fileLimit + 1)
    const size = readSync(fd, bytes)
    if (size !== file.size) throw Error()
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes.subarray(0, size))
  } finally {
    closeSync(fd)
  }
}
