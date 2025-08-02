#!/usr/bin/env tsx
/**
 * Deploy zkEmail Registry contracts to L2
 * 
 * Usage:
 *   pnpm tsx scripts/deploy-l2-registry.ts
 * 
 * Environment variables:
 *   - L2_RPC_URL: L2 RPC endpoint
 *   - DEPLOYER_PRIVATE_KEY: Private key for deployment
 *   - ZKEMAIL_VERIFIER_ADDRESS: zkEmail verifier contract (optional)
 *   - DKIM_REGISTRY_ADDRESS: DKIM registry contract (optional)
 */

import { createWalletClient, createPublicClient, http, type Address } from 'viem'
import { privateKeyToAccount } from 'viem/accounts'
import { optimism, base, arbitrum } from 'viem/chains'
import * as fs from 'fs/promises'
import * as path from 'path'

// Load environment variables
const L2_RPC_URL = process.env.L2_RPC_URL || 'https://opt-mainnet.g.alchemy.com/v2/demo'
const DEPLOYER_PRIVATE_KEY = process.env.DEPLOYER_PRIVATE_KEY
const ZKEMAIL_VERIFIER_ADDRESS = process.env.ZKEMAIL_VERIFIER_ADDRESS
const DKIM_REGISTRY_ADDRESS = process.env.DKIM_REGISTRY_ADDRESS

if (!DEPLOYER_PRIVATE_KEY) {
  console.error('❌ DEPLOYER_PRIVATE_KEY environment variable is required')
  process.exit(1)
}

// Select chain based on RPC URL
const chain = (() => {
  if (L2_RPC_URL.includes('optimism') || L2_RPC_URL.includes('opt-')) return optimism
  if (L2_RPC_URL.includes('base')) return base
  if (L2_RPC_URL.includes('arbitrum') || L2_RPC_URL.includes('arb')) return arbitrum
  return optimism // Default to Optimism
})()

console.log(`🚀 Deploying to ${chain.name} (Chain ID: ${chain.id})`)

// Create clients
const account = privateKeyToAccount(DEPLOYER_PRIVATE_KEY as `0x${string}`)
const walletClient = createWalletClient({
  account,
  chain,
  transport: http(L2_RPC_URL),
})
const publicClient = createPublicClient({
  chain,
  transport: http(L2_RPC_URL),
})

// Load contract artifacts
async function loadContractArtifact(contractName: string) {
  const artifactPath = path.join(
    process.cwd(),
    `contracts/${contractName}/out/${path.basename(contractName)}.sol/${path.basename(contractName)}.json`
  )
  
  try {
    const artifact = JSON.parse(await fs.readFile(artifactPath, 'utf-8'))
    return {
      abi: artifact.abi,
      bytecode: artifact.bytecode.object as `0x${string}`,
    }
  } catch (error) {
    console.error(`❌ Failed to load artifact for ${contractName}:`, error)
    throw error
  }
}

async function deployContract(
  name: string,
  bytecode: `0x${string}`,
  args: any[] = []
): Promise<Address> {
  console.log(`📝 Deploying ${name}...`)
  
  const hash = await walletClient.deployContract({
    abi: [], // ABI not needed for deployment
    bytecode,
    args,
  })
  
  console.log(`⏳ Waiting for ${name} deployment transaction...`)
  const receipt = await publicClient.waitForTransactionReceipt({ hash })
  
  if (!receipt.contractAddress) {
    throw new Error(`Failed to deploy ${name}`)
  }
  
  console.log(`✅ ${name} deployed at: ${receipt.contractAddress}`)
  return receipt.contractAddress
}

async function main() {
  console.log('🔧 Loading contract artifacts...')
  
  // Load artifacts
  const registryArtifact = await loadContractArtifact('key-registry/PortoKeyRegistry')
  const resolverArtifact = await loadContractArtifact('key-registry/PortoKeyResolver')
  const zkEmailModuleArtifact = await loadContractArtifact('auth-router/modules/ZkEmailModule')
  const passkeyModuleArtifact = await loadContractArtifact('auth-router/modules/PasskeyModule')
  const routerArtifact = await loadContractArtifact('auth-router/PortoAuthRouter')
  
  // Deploy contracts
  console.log('\n🚀 Starting deployment...\n')
  
  // 1. Deploy PortoKeyRegistry
  const registryAddress = await deployContract(
    'PortoKeyRegistry',
    registryArtifact.bytecode
  )
  
  // 2. Deploy PortoKeyResolver
  const resolverAddress = await deployContract(
    'PortoKeyResolver',
    resolverArtifact.bytecode,
    [registryAddress]
  )
  
  // 3. Deploy ZkEmailModule (use mock addresses if not provided)
  const zkEmailVerifier = ZKEMAIL_VERIFIER_ADDRESS || '0x0000000000000000000000000000000000000001'
  const dkimRegistry = DKIM_REGISTRY_ADDRESS || '0x0000000000000000000000000000000000000002'
  
  const zkEmailModuleAddress = await deployContract(
    'ZkEmailModule',
    zkEmailModuleArtifact.bytecode,
    [zkEmailVerifier, dkimRegistry]
  )
  
  // 4. Deploy PasskeyModule
  const passkeyModuleAddress = await deployContract(
    'PasskeyModule',
    passkeyModuleArtifact.bytecode
  )
  
  // 5. Deploy PortoAuthRouter
  const routerAddress = await deployContract(
    'PortoAuthRouter',
    routerArtifact.bytecode,
    [zkEmailModuleAddress, passkeyModuleAddress, registryAddress]
  )
  
  // Save deployment addresses
  const deployment = {
    chain: chain.name,
    chainId: chain.id,
    deployedAt: new Date().toISOString(),
    contracts: {
      PortoKeyRegistry: registryAddress,
      PortoKeyResolver: resolverAddress,
      ZkEmailModule: zkEmailModuleAddress,
      PasskeyModule: passkeyModuleAddress,
      PortoAuthRouter: routerAddress,
    },
    config: {
      zkEmailVerifier,
      dkimRegistry,
    },
  }
  
  const deploymentPath = path.join(
    process.cwd(),
    `deployments/${chain.name.toLowerCase()}-${Date.now()}.json`
  )
  
  await fs.mkdir(path.dirname(deploymentPath), { recursive: true })
  await fs.writeFile(deploymentPath, JSON.stringify(deployment, null, 2))
  
  console.log('\n✅ Deployment complete!')
  console.log('\n📋 Deployment summary:')
  console.log(JSON.stringify(deployment, null, 2))
  console.log(`\n💾 Deployment saved to: ${deploymentPath}`)
  
  // Verify deployment
  console.log('\n🔍 Verifying deployment...')
  
  for (const [name, address] of Object.entries(deployment.contracts)) {
    const code = await publicClient.getBytecode({ address: address as Address })
    if (!code || code === '0x') {
      console.error(`❌ ${name} has no bytecode at ${address}`)
    } else {
      console.log(`✅ ${name} verified at ${address}`)
    }
  }
  
  console.log('\n🎉 All done!')
}

main().catch((error) => {
  console.error('❌ Deployment failed:', error)
  process.exit(1)
})