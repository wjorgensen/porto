import * as Schema from 'effect/Schema'
import * as Hash from 'ox/Hash'
import type * as Hex from 'ox/Hex'

/**
 * Email verification status and configuration
 */
export const EmailStatus = Schema.Struct({
  /** Email hash (keccak256 of email address) */
  emailHash: Schema.optional(Schema.String),
  /** Whether email is verified */
  verified: Schema.Boolean,
  /** Timestamp of verification */
  verifiedAt: Schema.optional(Schema.Number),
  /** Verification code for pending verification */
  verificationCode: Schema.optional(Schema.String),
})

export type EmailStatus = Schema.Schema.Type<typeof EmailStatus>

/**
 * zkEmail proof data structure
 */
export const EmailProof = Schema.Struct({
  /** ZK proof bytes */
  proof: Schema.String,
  /** Public signals from the proof */
  publicSignals: Schema.String,
  /** Unique nullifier to prevent replay */
  emailNullifier: Schema.String,
  /** DKIM public key hash */
  dkimPublicKeyHash: Schema.String,
})

export type EmailProof = Schema.Schema.Type<typeof EmailProof>

/**
 * Device information for passkey management
 */
export const Device = Schema.Struct({
  /** Unique device identifier */
  keyId: Schema.String,
  /** Device name (stored off-chain) */
  name: Schema.optional(Schema.String),
  /** Public key of the passkey */
  publicKey: Schema.String,
  /** Registration timestamp */
  registeredAt: Schema.Number,
  /** Last used timestamp */
  lastUsedAt: Schema.optional(Schema.Number),
})

export type Device = Schema.Schema.Type<typeof Device>

/**
 * Email verification request
 */
export const EmailVerificationRequest = Schema.Struct({
  /** Email address to verify */
  email: Schema.String,
  /** Account address */
  account: Schema.String,
  /** Generated verification code */
  code: Schema.String,
  /** Request timestamp */
  createdAt: Schema.Number,
  /** Expiry timestamp */
  expiresAt: Schema.Number,
})

export type EmailVerificationRequest = Schema.Schema.Type<typeof EmailVerificationRequest>

/**
 * Configuration for zkEmail integration
 */
export const ZkEmailConfig = Schema.Struct({
  /** zkEmail verifier contract address */
  verifierAddress: Schema.String,
  /** DKIM registry address */
  dkimRegistryAddress: Schema.String,
  /** Email relayer endpoint */
  relayerEndpoint: Schema.String,
  /** Proof generation mode */
  proofMode: Schema.Literal('client', 'server', 'auto'),
  /** Maximum proof generation time in ms */
  maxProofTime: Schema.Number,
})

export type ZkEmailConfig = Schema.Schema.Type<typeof ZkEmailConfig>

/**
 * Generates email hash from email address
 */
export function hashEmail(email: string): Hex.Hex {
  return Hash.keccak256(email.toLowerCase())
}

/**
 * Validates email format
 */
export function isValidEmail(email: string): boolean {
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
  return emailRegex.test(email)
}

/**
 * Generates a random device key ID
 */
export function generateKeyId(): Hex.Hex {
  const randomBytes = crypto.getRandomValues(new Uint8Array(32))
  return Hash.keccak256(randomBytes)
}

/**
 * Creates a verification code for email authentication
 */
export function createVerificationCode(length: number = 6): string {
  const chars = '0123456789'
  let code = ''
  for (let i = 0; i < length; i++) {
    code += chars[Math.floor(Math.random() * chars.length)]
  }
  return code
}

/**
 * Default zkEmail configuration
 */
export const defaultConfig: ZkEmailConfig = {
  verifierAddress: '0x0000000000000000000000000000000000000000',
  dkimRegistryAddress: '0x0000000000000000000000000000000000000000',
  relayerEndpoint: 'https://relayer.porto.sh',
  proofMode: 'auto',
  maxProofTime: 30000, // 30 seconds
}