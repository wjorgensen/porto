import type { Account, Address, Chain, Client, Hex, Transport } from 'viem'
import { sendTransaction } from 'viem/actions'
import * as AbiParameters from 'ox/AbiParameters'
import * as Hash from 'ox/Hash'
import type { GetAccountParameter } from './internal/utils.js'

export interface EmailProof {
  proof: Hex
  publicSignals: Hex
  emailNullifier: Hex
  dkimPublicKeyHash: Hex
}

export interface PasskeyRecord {
  publicKey: Hex
  keyId: Hex
  registeredAt: bigint
}

/**
 * Generates a verification code for email authentication.
 * 
 * @param client - Client with zkEmail module capabilities
 * @param parameters - Parameters including the account
 * @returns The verification code hash
 */
export async function generateEmailVerificationCode<
  chain extends Chain | undefined,
  account extends Account | undefined,
>(
  client: Client<Transport, chain, account>,
  parameters: GetAccountParameter<account>,
): Promise<Hex> {
  const { account = client.account } = parameters
  if (!account) throw new Error('Account required')

  const data = AbiParameters.encodeFunctionData({
    abi: zkEmailModuleAbi,
    functionName: 'generateVerificationCode',
    args: [account.address],
  })

  const hash = await sendTransaction(client, {
    account,
    to: await getZkEmailModuleAddress(client),
    data,
  })

  return hash
}

/**
 * Adds a passkey with email verification
 * 
 * @param client - Client
 * @param parameters - Parameters including email hash, proof, public key, and key ID
 * @returns Transaction hash
 */
export async function addPasskeyWithEmail<
  chain extends Chain | undefined,
  account extends Account | undefined,
>(
  client: Client<Transport, chain, account>,
  parameters: {
    emailHash: Hex
    emailProof: EmailProof
    publicKey: Hex
    keyId: Hex
  } & GetAccountParameter<account>,
): Promise<Hex> {
  const { account = client.account, emailHash, emailProof, publicKey, keyId } = parameters
  if (!account) throw new Error('Account required')

  const data = AbiParameters.encodeFunctionData({
    abi: authRouterAbi,
    functionName: 'addPasskeyWithEmail',
    args: [emailHash, emailProof, publicKey, keyId],
  })

  const hash = await sendTransaction(client, {
    account,
    to: account.address,
    data,
  })

  return hash
}

/**
 * Revokes a passkey with email verification
 * 
 * @param client - Client
 * @param parameters - Parameters including email hash, proof, and key ID to revoke
 * @returns Transaction hash
 */
export async function revokePasskey<
  chain extends Chain | undefined,
  account extends Account | undefined,
>(
  client: Client<Transport, chain, account>,
  parameters: {
    emailHash: Hex
    emailProof: EmailProof
    keyId: Hex
  } & GetAccountParameter<account>,
): Promise<Hex> {
  const { account = client.account, emailHash, emailProof, keyId } = parameters
  if (!account) throw new Error('Account required')

  const data = AbiParameters.encodeFunctionData({
    abi: authRouterAbi,
    functionName: 'revokePasskey',
    args: [emailHash, emailProof, keyId],
  })

  const hash = await sendTransaction(client, {
    account,
    to: account.address,
    data,
  })

  return hash
}

/**
 * Gets all passkeys for an account
 * 
 * @param client - Client
 * @param parameters - Parameters including the account
 * @returns Array of passkey records
 */
export async function getPasskeys<
  chain extends Chain | undefined,
  account extends Account | undefined,
>(
  client: Client<Transport, chain, account>,
  parameters: GetAccountParameter<account>,
): Promise<PasskeyRecord[]> {
  const { account = client.account } = parameters
  if (!account) throw new Error('Account required')

  const node = Hash.keccak256(AbiParameters.encodePacked(['address'], [account.address]))
  
  const registryAddress = await getKeyRegistryAddress(client)
  const resolverAddress = await getResolverAddress(client, { node })
  
  if (!resolverAddress) return []

  const passkeys = await client.readContract({
    address: resolverAddress,
    abi: keyResolverAbi,
    functionName: 'getPasskeys',
    args: [node],
  })

  return passkeys as PasskeyRecord[]
}

/**
 * Checks if an email is verified for an account
 * 
 * @param client - Client
 * @param parameters - Parameters including account and email hash
 * @returns Whether the email is verified
 */
export async function isEmailVerified<
  chain extends Chain | undefined,
  account extends Account | undefined,
>(
  client: Client<Transport, chain, account>,
  parameters: {
    emailHash: Hex
  } & GetAccountParameter<account>,
): Promise<boolean> {
  const { account = client.account, emailHash } = parameters
  if (!account) throw new Error('Account required')

  const zkEmailModule = await getZkEmailModuleAddress(client)
  
  const verified = await client.readContract({
    address: zkEmailModule,
    abi: zkEmailModuleAbi,
    functionName: 'isEmailVerified',
    args: [account.address, emailHash],
  })

  return verified
}

// Helper functions
async function getZkEmailModuleAddress(client: Client): Promise<Address> {
  // In production, this would read from the router contract
  return '0x0000000000000000000000000000000000000000' as Address
}

async function getKeyRegistryAddress(client: Client): Promise<Address> {
  // In production, this would read from the router contract
  return '0x0000000000000000000000000000000000000000' as Address
}

async function getResolverAddress(
  client: Client,
  parameters: { node: Hex }
): Promise<Address | null> {
  const registryAddress = await getKeyRegistryAddress(client)
  
  const resolver = await client.readContract({
    address: registryAddress,
    abi: keyRegistryAbi,
    functionName: 'resolver',
    args: [parameters.node],
  })

  return resolver as Address | null
}

// Minimal ABIs for the functions we need
const zkEmailModuleAbi = [
  {
    name: 'generateVerificationCode',
    type: 'function',
    inputs: [{ name: 'account', type: 'address' }],
    outputs: [{ name: '', type: 'bytes32' }],
  },
  {
    name: 'isEmailVerified',
    type: 'function',
    inputs: [
      { name: 'account', type: 'address' },
      { name: 'emailHash', type: 'bytes32' },
    ],
    outputs: [{ name: '', type: 'bool' }],
  },
] as const

const authRouterAbi = [
  {
    name: 'addPasskeyWithEmail',
    type: 'function',
    inputs: [
      { name: 'emailHash', type: 'bytes32' },
      {
        name: 'emailProof',
        type: 'tuple',
        components: [
          { name: 'proof', type: 'bytes' },
          { name: 'publicSignals', type: 'bytes' },
          { name: 'emailNullifier', type: 'bytes32' },
          { name: 'dkimPublicKeyHash', type: 'bytes' },
        ],
      },
      { name: 'publicKey', type: 'bytes' },
      { name: 'keyId', type: 'bytes32' },
    ],
    outputs: [],
  },
  {
    name: 'revokePasskey',
    type: 'function',
    inputs: [
      { name: 'emailHash', type: 'bytes32' },
      {
        name: 'emailProof',
        type: 'tuple',
        components: [
          { name: 'proof', type: 'bytes' },
          { name: 'publicSignals', type: 'bytes' },
          { name: 'emailNullifier', type: 'bytes32' },
          { name: 'dkimPublicKeyHash', type: 'bytes' },
        ],
      },
      { name: 'keyId', type: 'bytes32' },
    ],
    outputs: [],
  },
] as const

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
    name: 'getPasskeys',
    type: 'function',
    inputs: [{ name: 'node', type: 'bytes32' }],
    outputs: [
      {
        name: '',
        type: 'tuple[]',
        components: [
          { name: 'publicKey', type: 'bytes' },
          { name: 'keyId', type: 'bytes32' },
          { name: 'registeredAt', type: 'uint256' },
        ],
      },
    ],
  },
] as const