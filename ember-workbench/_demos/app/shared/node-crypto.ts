// The packages of Biscuit are for a server, and a demo runs them in the page. They import these names
// from `node:crypto`. A demo makes ids, and it does not sign, hash or encrypt.
const none = (): never => {
  throw new Error('A demo has no signatures and no encryption.')
}

export const randomUUID = (): string => globalThis.crypto.randomUUID()
export const createCipheriv = none
export const createDecipheriv = none
export const createHash = none
export const createHmac = none
export const createPrivateKey = none
export const createSign = none
export const hkdfSync = none
export const randomBytes = none
export const timingSafeEqual = none
