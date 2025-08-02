import type { Account, Address, Chain, Client, Hex, Transport } from 'viem'
import { readContract } from 'viem/actions'
import * as Schema from 'effect/Schema'
import * as Hash from 'ox/Hash'
import * as AbiParameters from 'ox/AbiParameters'
import type { GetAccountParameter } from './internal/utils.js'
import * as Key from './Key.js'
import { deviceExists } from './DeviceActions.js'

/**
 * Session key configuration with device awareness
 */
export const SessionKeyConfig = Schema.Struct({
  /** Key type for the session */
  keyType: Schema.Literal('p256', 'secp256k1', 'webauthn-p256'),
  /** Session duration in seconds */
  duration: Schema.Number,
  /** Permissions for the session key */
  permissions: Schema.optional(Key.Permissions),
  /** Device ID to bind the session to */
  deviceId: Schema.optional(Schema.String),
  /** Whether to require device verification */
  requireDeviceVerification: Schema.Boolean,
})

export type SessionKeyConfig = Schema.Schema.Type<typeof SessionKeyConfig>

/**
 * Creates a device-bound session key
 * 
 * @param client - Client
 * @param parameters - Session key parameters
 * @returns Session key
 */
export async function createDeviceSessionKey<
  chain extends Chain | undefined,
  account extends Account | undefined,
>(
  client: Client<Transport, chain, account>,
  parameters: {
    config: SessionKeyConfig
    deviceId?: Hex
  } & GetAccountParameter<account>,
): Promise<Key.Key> {
  const { account = client.account, config, deviceId } = parameters
  if (!account) throw new Error('Account required')

  // Verify device exists if deviceId provided
  if (deviceId && config.requireDeviceVerification) {
    const exists = await deviceExists(client, { account, keyId: deviceId })
    if (!exists) {
      throw new Error('Device not found or not authorized')
    }
  }

  // Create session key based on type
  const sessionKey = await (async () => {
    switch (config.keyType) {
      case 'p256':
        return Key.createP256()
      case 'secp256k1':
        return Key.createSecp256k1()
      case 'webauthn-p256':
        return Key.createWebAuthnP256({
          credentialId: deviceId || Hash.keccak256(`session-${Date.now()}`),
        })
      default:
        throw new Error(`Unsupported key type: ${config.keyType}`)
    }
  })()

  // Set session key properties
  const expiry = Math.floor(Date.now() / 1000) + config.duration
  
  return {
    ...sessionKey,
    role: 'session' as const,
    permissions: config.permissions || {
      calls: [],
      spendLimit: { token: '0x0000000000000000000000000000000000000000' as Address, amount: 0n },
    },
    expiry,
    // Store device binding in key metadata
    metadata: deviceId ? { deviceId } : undefined,
  } as Key.Key
}

/**
 * Validates a session key is still valid and device-bound if required
 * 
 * @param client - Client
 * @param parameters - Validation parameters
 * @returns Whether the session key is valid
 */
export async function validateSessionKey<
  chain extends Chain | undefined,
  account extends Account | undefined,
>(
  client: Client<Transport, chain, account>,
  parameters: {
    sessionKey: Key.Key
    deviceId?: Hex
    requireDeviceMatch?: boolean
  } & GetAccountParameter<account>,
): Promise<boolean> {
  const { account = client.account, sessionKey, deviceId, requireDeviceMatch } = parameters
  if (!account) throw new Error('Account required')

  // Check expiry
  if (sessionKey.expiry && sessionKey.expiry < Math.floor(Date.now() / 1000)) {
    return false
  }

  // Check device binding if required
  if (requireDeviceMatch && deviceId) {
    const keyDeviceId = (sessionKey as any).metadata?.deviceId
    if (keyDeviceId && keyDeviceId !== deviceId) {
      return false
    }
  }

  // Verify key is authorized on-chain
  const keyHash = Key.hash(sessionKey)
  const node = Hash.keccak256(AbiParameters.encodePacked(['address'], [account.address]))
  
  // This would check the on-chain registry in production
  // For now, return true as placeholder
  return true
}

/**
 * Rotates a session key while maintaining device binding
 * 
 * @param client - Client
 * @param parameters - Rotation parameters
 * @returns New session key
 */
export async function rotateSessionKey<
  chain extends Chain | undefined,
  account extends Account | undefined,
>(
  client: Client<Transport, chain, account>,
  parameters: {
    oldSessionKey: Key.Key
    config?: Partial<SessionKeyConfig>
  } & GetAccountParameter<account>,
): Promise<Key.Key> {
  const { account = client.account, oldSessionKey, config } = parameters
  if (!account) throw new Error('Account required')

  // Extract device ID from old key if present
  const deviceId = (oldSessionKey as any).metadata?.deviceId

  // Create new session key with same or updated config
  const newConfig: SessionKeyConfig = {
    keyType: oldSessionKey.type,
    duration: config?.duration || 3600, // Default 1 hour
    permissions: config?.permissions || oldSessionKey.permissions,
    deviceId,
    requireDeviceVerification: config?.requireDeviceVerification ?? true,
  }

  return createDeviceSessionKey(client, {
    account,
    config: newConfig,
    deviceId,
  })
}

/**
 * Gets active session keys for a device
 * 
 * @param client - Client
 * @param parameters - Parameters including device ID
 * @returns Array of active session keys
 */
export async function getDeviceSessionKeys<
  chain extends Chain | undefined,
  account extends Account | undefined,
>(
  client: Client<Transport, chain, account>,
  parameters: {
    deviceId: Hex
  } & GetAccountParameter<account>,
): Promise<Key.Key[]> {
  const { account = client.account, deviceId } = parameters
  if (!account) throw new Error('Account required')

  // In production, this would query the on-chain registry
  // For now, return empty array as placeholder
  return []
}

/**
 * Revokes all session keys for a device
 * 
 * @param client - Client
 * @param parameters - Parameters including device ID
 * @returns Transaction hash
 */
export async function revokeDeviceSessionKeys<
  chain extends Chain | undefined,
  account extends Account | undefined,
>(
  client: Client<Transport, chain, account>,
  parameters: {
    deviceId: Hex
  } & GetAccountParameter<account>,
): Promise<Hex> {
  const { account = client.account, deviceId } = parameters
  if (!account) throw new Error('Account required')

  // In production, this would call the contract to revoke keys
  // For now, return placeholder hash
  return '0x0000000000000000000000000000000000000000000000000000000000000000' as Hex
}