# Porto zkEmail Integration

This document describes the zkEmail integration implementation for Porto's EIP-7702 smart account system.

## Overview

The zkEmail integration adds email-based authentication as the root of trust for device management and account recovery in Porto. Users can:

- Register multiple passkeys tied to different devices
- Use email verification to add/revoke passkeys
- Recover accounts via email if passkeys are lost
- Enjoy gas-free operations on L2 with sponsored transactions

## Architecture

### Smart Contracts

1. **PortoKeyRegistry** (`contracts/key-registry/`)
   - ENS-style registry for persistent storage
   - Maps accounts to resolver contracts
   - Manages ownership and TTL

2. **PortoKeyResolver** (`contracts/key-registry/`)
   - Stores passkey records for accounts
   - Enforces rate limiting (5 passkeys/week)
   - Stores immutable email hashes

3. **PortoAuthRouter** (`contracts/auth-router/`)
   - EIP-7702 delegation target
   - Coordinates zkEmail and passkey modules
   - Handles execute() calls with signature verification

4. **ZkEmailModule** (`contracts/auth-router/modules/`)
   - Integrates with zkEmail verifier contracts
   - Verifies email proofs
   - Manages verification codes

5. **PasskeyModule** (`contracts/auth-router/modules/`)
   - Handles passkey signature verification
   - Tracks device usage statistics

### SDK Integration

1. **Core Types** (`src/core/ZkEmail.ts`)
   - Email status and proof types
   - Device management types
   - Configuration types

2. **Viem Actions** (`src/viem/`)
   - `ZkEmailActions.ts`: Email verification and passkey management
   - `DeviceActions.ts`: Device discovery and management
   - `SessionKeyActions.ts`: Device-aware session keys

### Frontend Components

1. **Device Manager** (`apps/id/src/routes/-components/DeviceManager.tsx`)
   - Lists and manages passkeys
   - Add/revoke device functionality
   - Device discovery flow

2. **zkEmail Verification** (`apps/dialog/src/routes/-components/ZkEmailVerification.tsx`)
   - Email verification UI
   - Proof generation progress
   - Code entry interface

## User Flows

### First-Time Setup
1. User enters email address
2. Receives verification code via email
3. Enters code in UI
4. zkEmail proof generates (client or server-side)
5. Registers first passkey device

### Adding New Device
1. User clicks "Add Device" in dashboard
2. Names the device (e.g., "Work Laptop")
3. Email verification required
4. Creates passkey on new device
5. Device added to account

### Device Discovery
1. User clicks "Already logged in?"
2. System attempts passkey authentication
3. If found: Direct login
4. If not found: Email verification flow

### Revoking Device
1. User selects device to revoke
2. Email verification required
3. Device removed from registry
4. Can no longer access account

## Deployment

### L2 Deployment Script
```bash
# Set environment variables
export L2_RPC_URL=https://opt-mainnet.g.alchemy.com/v2/YOUR_KEY
export DEPLOYER_PRIVATE_KEY=0x...

# Run deployment
pnpm tsx scripts/deploy-l2-registry.ts
```

### Contract Addresses
Deployment saves addresses to `deployments/[chain]-[timestamp].json`

## Configuration

### zkEmail Relayer (`infrastructure/zkEmailRelayer/config.ts`)
- Email monitoring via IMAP
- Proof generation (client/server modes)
- Transaction sponsorship
- Rate limiting

### Environment Variables
```env
# L2 Configuration
L2_RPC_URL=https://l2.porto.sh
L2_CHAIN_ID=10

# Email Service
IMAP_HOST=imap.gmail.com
EMAIL_ADDRESS=verify@porto.sh
EMAIL_PASSWORD=xxx

# Sponsorship
SPONSOR_PRIVATE_KEY=0x...

# zkEmail
ZKEMAIL_VERIFIER=0x...
DKIM_REGISTRY=0x...
```

## Testing

### Unit Tests
```bash
# Run contract tests
forge test --config-path ./contracts/key-registry/foundry.toml
forge test --config-path ./contracts/auth-router/foundry.toml
```

### Integration Tests
```bash
# Run integration tests
pnpm test test/integration/zkEmailAuth.test.ts
```

### E2E Tests
```bash
# Run E2E tests
pnpm test:e2e test/e2e/authFlow.test.ts
```

## Security Considerations

1. **Email Hash Privacy**: Only email hashes stored on-chain
2. **Rate Limiting**: Maximum 5 passkeys per week prevents spam
3. **Immutable Email**: Email hash cannot be changed once set
4. **Nullifier Protection**: Prevents replay attacks
5. **DKIM Verification**: Ensures email authenticity

## Gas Optimization

1. **L2 Deployment**: Dramatically reduces transaction costs
2. **ENS-Style Storage**: Minimizes storage operations
3. **Sponsored Transactions**: Users don't pay gas
4. **Efficient Routing**: Router optimizes call paths

## Future Enhancements

1. **Multi-Chain Support**: Deploy registry across multiple L2s
2. **Social Recovery**: Add trusted contacts for recovery
3. **Hardware Key Support**: Integrate YubiKey/FIDO2
4. **Batch Operations**: Add/revoke multiple devices at once
5. **Advanced Permissions**: Device-specific spending limits