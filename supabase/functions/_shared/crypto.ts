// AES-GCM for the stored school passwords. The key is the SCHOOL_KEY secret (32 random bytes, base64) and never
// leaves the edge function. The user and the account kind are bound in as additional data, so a ciphertext copied
// to another row does not decrypt.

const toBase64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes))
const fromBase64 = (text: string) => Uint8Array.from(atob(text), (char) => char.charCodeAt(0))

export async function importKey(base64: string): Promise<CryptoKey> {
  const raw = fromBase64(base64.trim())
  if (raw.length !== 32) throw new Error('SCHOOL_KEY must be 32 bytes in base64.')
  return crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt'])
}

export async function encrypt(key: CryptoKey, plain: string, context: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const sealed = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: new TextEncoder().encode(context) },
    key,
    new TextEncoder().encode(plain),
  )
  return `v1:${toBase64(iv)}:${toBase64(new Uint8Array(sealed))}`
}

export async function decrypt(key: CryptoKey, sealed: string, context: string): Promise<string> {
  const [version, iv, data] = sealed.split(':')
  if (version !== 'v1' || !iv || !data) throw new Error('Unknown secret format.')
  const plain = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: fromBase64(iv), additionalData: new TextEncoder().encode(context) },
    key,
    fromBase64(data),
  )
  return new TextDecoder().decode(plain)
}
