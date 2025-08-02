import type { ZkEmailConfig } from '../../src/core/ZkEmail.js'

/**
 * zkEmail Relayer Configuration
 * 
 * This configuration is used by the zkEmail relayer service to:
 * 1. Monitor email inbox for verification requests
 * 2. Generate proofs (if server-side mode is chosen)
 * 3. Submit transactions to L2
 */

export const relayerConfig = {
  // Email service configuration
  email: {
    // IMAP configuration for monitoring inbox
    imap: {
      host: process.env.IMAP_HOST || 'imap.gmail.com',
      port: parseInt(process.env.IMAP_PORT || '993'),
      secure: true,
      auth: {
        user: process.env.EMAIL_ADDRESS || '',
        pass: process.env.EMAIL_PASSWORD || '',
      },
    },
    // Email address for verification codes
    verificationAddress: process.env.VERIFICATION_EMAIL || 'verify@porto.sh',
    // Check interval in ms
    checkInterval: parseInt(process.env.CHECK_INTERVAL || '5000'),
  },

  // Blockchain configuration
  blockchain: {
    // L2 RPC endpoint
    rpcUrl: process.env.L2_RPC_URL || 'https://l2.porto.sh',
    // Chain ID
    chainId: parseInt(process.env.L2_CHAIN_ID || '1'),
    // Private key for transaction sponsorship
    sponsorPrivateKey: process.env.SPONSOR_PRIVATE_KEY || '',
    // Contract addresses
    contracts: {
      zkEmailVerifier: process.env.ZKEMAIL_VERIFIER || '0x0000000000000000000000000000000000000000',
      dkimRegistry: process.env.DKIM_REGISTRY || '0x0000000000000000000000000000000000000000',
      keyRegistry: process.env.KEY_REGISTRY || '0x0000000000000000000000000000000000000000',
    },
  },

  // zkEmail configuration
  zkEmail: {
    // Proof generation mode
    proofMode: (process.env.PROOF_MODE || 'server') as 'client' | 'server' | 'auto',
    // Maximum proof generation time in ms
    maxProofTime: parseInt(process.env.MAX_PROOF_TIME || '30000'),
    // Circuit configuration
    circuits: {
      emailVerifier: {
        wasmPath: './circuits/email_verifier.wasm',
        zkeyPath: './circuits/email_verifier.zkey',
      },
    },
  },

  // Rate limiting
  rateLimiting: {
    // Max verifications per email per day
    maxVerificationsPerDay: parseInt(process.env.MAX_VERIFICATIONS_PER_DAY || '10'),
    // Max verifications per IP per hour
    maxVerificationsPerHour: parseInt(process.env.MAX_VERIFICATIONS_PER_HOUR || '5'),
  },

  // Storage configuration
  storage: {
    // Redis connection for rate limiting and caching
    redis: {
      host: process.env.REDIS_HOST || 'localhost',
      port: parseInt(process.env.REDIS_PORT || '6379'),
      password: process.env.REDIS_PASSWORD,
    },
  },
} as const

/**
 * Get zkEmail configuration for client SDK
 */
export function getClientConfig(): ZkEmailConfig {
  return {
    verifierAddress: relayerConfig.blockchain.contracts.zkEmailVerifier,
    dkimRegistryAddress: relayerConfig.blockchain.contracts.dkimRegistry,
    relayerEndpoint: process.env.RELAYER_ENDPOINT || 'https://relayer.porto.sh',
    proofMode: relayerConfig.zkEmail.proofMode,
    maxProofTime: relayerConfig.zkEmail.maxProofTime,
  }
}