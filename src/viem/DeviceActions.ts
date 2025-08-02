import type { Account, Chain, Client, Hex, Transport } from 'viem'
import { readContract } from 'viem/actions'
import * as Hash from 'ox/Hash'
import * as AbiParameters from 'ox/AbiParameters'
import type { GetAccountParameter } from './internal/utils.js'
import type { Device } from '../core/ZkEmail.js'
import { getPasskeys } from './ZkEmailActions.js'

/**
 * Gets all devices (passkeys) for an account
 * 
 * @param client - Client
 * @param parameters - Parameters including the account
 * @returns Array of devices
 */
export async function getDevices<
  chain extends Chain | undefined,
  account extends Account | undefined,
>(
  client: Client<Transport, chain, account>,
  parameters: GetAccountParameter<account> & {
    /** Storage for device names */
    storage?: Storage
  },
): Promise<Device[]> {
  const { account = client.account, storage } = parameters
  if (!account) throw new Error('Account required')

  const passkeys = await getPasskeys(client, { account })
  
  const devices: Device[] = await Promise.all(
    passkeys.map(async (passkey) => {
      const name = storage ? await getDeviceName(storage, passkey.keyId) : undefined
      
      return {
        keyId: passkey.keyId,
        name,
        publicKey: passkey.publicKey,
        registeredAt: Number(passkey.registeredAt),
        lastUsedAt: undefined,
      }
    })
  )

  return devices
}

/**
 * Checks if a device exists for an account
 * 
 * @param client - Client
 * @param parameters - Parameters including account and key ID
 * @returns Whether the device exists
 */
export async function deviceExists<
  chain extends Chain | undefined,
  account extends Account | undefined,
>(
  client: Client<Transport, chain, account>,
  parameters: {
    keyId: Hex
  } & GetAccountParameter<account>,
): Promise<boolean> {
  const { account = client.account, keyId } = parameters
  if (!account) throw new Error('Account required')

  const node = Hash.keccak256(AbiParameters.encodePacked(['address'], [account.address]))
  
  const registryAddress = await getKeyRegistryAddress(client)
  const resolverAddress = await getResolverAddress(client, { node })
  
  if (!resolverAddress) return false

  const exists = await client.readContract({
    address: resolverAddress,
    abi: keyResolverAbi,
    functionName: 'passkeyExists',
    args: [node, keyId],
  })

  return exists
}

/**
 * Discovers passkeys available on the current device
 * 
 * @param client - Client
 * @param parameters - Parameters including the account
 * @returns Discovered device or null
 */
export async function discoverDevice<
  chain extends Chain | undefined,
  account extends Account | undefined,
>(
  client: Client<Transport, chain, account>,
  parameters: GetAccountParameter<account> & {
    /** WebAuthn credential to test */
    credential?: PublicKeyCredential
  },
): Promise<Device | null> {
  const { account = client.account, credential } = parameters
  if (!account) throw new Error('Account required')

  if (!credential || !window.PublicKeyCredential) {
    return null
  }

  try {
    // Get available credentials
    const credentials = await navigator.credentials.get({
      publicKey: {
        challenge: new Uint8Array(32),
        rpId: window.location.hostname,
        allowCredentials: [],
        userVerification: 'preferred',
      },
    }) as PublicKeyCredential

    if (!credentials) return null

    // Check if this credential exists in the registry
    const devices = await getDevices(client, { account })
    
    for (const device of devices) {
      // Match based on credential ID or public key
      // This is a simplified check - in production you'd verify the signature
      if (device.keyId === Hash.keccak256(credentials.id)) {
        return device
      }
    }

    return null
  } catch {
    return null
  }
}

/**
 * Gets device name from storage
 */
async function getDeviceName(storage: Storage, keyId: Hex): Promise<string | undefined> {
  try {
    const key = `porto:device:${keyId}`
    const name = await storage.getItem(key)
    return name || undefined
  } catch {
    return undefined
  }
}

/**
 * Sets device name in storage
 */
export async function setDeviceName(
  storage: Storage,
  keyId: Hex,
  name: string,
): Promise<void> {
  const key = `porto:device:${keyId}`
  await storage.setItem(key, name)
}

// Helper functions (would be imported from a shared module in production)
async function getKeyRegistryAddress(client: Client): Promise<Hex> {
  // In production, this would read from the router contract
  return '0x0000000000000000000000000000000000000000' as Hex
}

async function getResolverAddress(
  client: Client,
  parameters: { node: Hex }
): Promise<Hex | null> {
  const registryAddress = await getKeyRegistryAddress(client)
  
  const resolver = await client.readContract({
    address: registryAddress,
    abi: keyRegistryAbi,
    functionName: 'resolver',
    args: [parameters.node],
  })

  return resolver as Hex | null
}

// Minimal ABIs
const keyRegistryAbi = [
  {
    name: 'resolver',
    type: 'function',
    inputs: [{ name: 'node', type: 'bytes32' }],
    outputs: [{ name: '', type: 'address' }],
  },
] as const

const keyResolverAbi = [
  {
    name: 'passkeyExists',
    type: 'function',
    inputs: [
      { name: 'node', type: 'bytes32' },
      { name: 'keyId', type: 'bytes32' },
    ],
    outputs: [{ name: '', type: 'bool' }],
  },
] as const

interface Storage {
  getItem(key: string): Promise<string | null>
  setItem(key: string, value: string): Promise<void>
  removeItem(key: string): Promise<void>
}