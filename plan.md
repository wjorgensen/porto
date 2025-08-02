# Porto zkEmail Integration Plan v2

This document outlines the implementation plan for integrating zkEmail authentication into Porto's EIP-7702 smart account system. Email serves as the root of trust for account recovery and device management, with all registration transactions sponsored on L2.

## Overview

### Current State
- Porto creates EIP-7702 smart accounts with passkey authentication
- Users register a passkey which becomes the only way to access the account
- Private key is discarded after passkey registration
- If the passkey is lost, the account becomes inaccessible

### Proposed Solution
- Email becomes the root authentication method for device management
- Users can register multiple passkeys tied to different devices
- Email verification allows adding/revoking passkeys
- L2 deployment with sponsored transactions for gas-free UX
- Maintains compatibility with existing wagmi/ethers integrations

## Technical Architecture

### Contract Structure

```
PortoAuthRouter (EIP-7702 delegation target)
├── execute() - Standard transaction execution (unchanged)
├── zkEmailModule - Handles email verification
│   └── Interfaces with zkEmail verifier contracts
├── passkeyModule - Manages passkey operations  
│   └── Uses existing Porto passkey contracts
└── Calls PortoKeyRegistry (persistent storage contract)

PortoKeyRegistry (ENS-style persistent storage)
├── Registry - Maps account => resolver address
└── Resolver - Maps account => passkey public keys + metadata
```

### Key Design Decisions

1. **Router Pattern**: Single EIP-7702 delegation target coordinates modules
2. **ENS-Style Storage**: Separate persistent registry contract for state storage
3. **L2 Deployment**: Deploy registry on L2 for low-cost operations
4. **Transaction Sponsorship**: Website sponsors registration/revocation gas costs
5. **Existing Infrastructure**: Leverage audited zkEmail and Porto contracts
6. **Privacy First**: Store only email hashes and public keys on-chain

## Implementation Steps

### Phase 1: Registry Contract (ENS-Style Storage)

**Files to create:**
- `contracts/key-registry/src/PortoKeyRegistry.sol`
- `contracts/key-registry/src/PortoKeyResolver.sol`
- `contracts/key-registry/src/interfaces/IPortoKeyRegistry.sol`
- `contracts/key-registry/test/PortoKeyRegistry.t.sol`

**Key components:**
1. Registry contract with minimal storage:
   ```solidity
   mapping(bytes32 => Record) records;
   struct Record {
       address owner;
       address resolver;
       uint64 ttl;
   }
   ```
2. Resolver contract for actual passkey storage:
   ```solidity
   mapping(bytes32 => PasskeyRecord[]) passkeys;
   struct PasskeyRecord {
       bytes publicKey;
       bytes32 keyId;  // Random UID for off-chain name mapping
       uint256 registeredAt;
   }
   ```
3. Rate limiting: Max 5 passkey registrations per week per account
4. Sponsored transaction interface for gasless operations

### Phase 2: Router Contract

**Files to create/modify:**
- `contracts/auth-router/src/PortoAuthRouter.sol`
- `contracts/auth-router/src/interfaces/IPortoAuthRouter.sol`
- `contracts/auth-router/test/PortoAuthRouter.t.sol`

**Key components:**
1. Router implements Porto's execute() interface for compatibility
2. Module registry for zkEmail and passkey modules
3. Calls to persistent PortoKeyRegistry for state operations
4. Access control: email-verified operations only
5. Gas optimization through efficient call routing

### Phase 3: zkEmail Integration

**Files to create/modify:**
- `contracts/auth-router/src/modules/ZkEmailModule.sol`
- `src/viem/ZkEmailActions.ts`
- `src/core/ZkEmail.ts`
- `infrastructure/zkEmailRelayer/` (relayer configuration)

**Key components:**
1. Integration with zkEmail verifier contracts
2. DKIM registry integration (handled by zkEmail's on-chain registry)
3. Email verification flow:
   - Generate unique verification code
   - Send email via relayer
   - Generate proof (client-side if <30s, server-side otherwise)
   - Submit proof to router
4. Store only email hash (keccak256)

**Proof Generation Strategy:**
- Benchmark client-side performance on target devices
- If consistently <30 seconds: client-side generation
- If >30 seconds: server-side with trust assumptions
- Background generation during other auth steps

### Phase 4: Passkey Device Management

**Files to modify:**
- `contracts/auth-router/src/modules/PasskeyModule.sol`
- `src/viem/DeviceActions.ts`
- `apps/dialog/src/components/DeviceManager.tsx`

**Key components:**
1. Extend existing Porto passkey with device management
2. Registration flow:
   - Email verification required first
   - Generate random keyId for device
   - Store publicKey + keyId in registry
   - Device names stored off-chain (keyId => name mapping)
3. Revocation via email verification
4. "Already logged in?" button for passkey discovery

**Device Discovery Flow:**
1. User clicks "Already logged in on this device?"
2. System attempts available passkeys against registry
3. O(1) lookup using mapping in resolver contract
4. Match found: proceed to auth
5. No match: redirect to email verification

### Phase 5: Frontend Integration

**Files to modify:**
- `apps/id/src/pages/auth/login.tsx`
- `apps/id/src/pages/auth/register.tsx`
- `apps/id/src/pages/settings/devices.tsx`
- `apps/dialog/src/auth/`
- `src/viem/SessionKeyActions.ts` (leverage existing session key logic)

**Key components:**
1. Email verification UI with code entry
2. Device management dashboard (using off-chain name mapping)
3. Background proof generation during auth flow
4. Integration with existing Porto session key system
5. Error handling for mid-session key changes

**User flows:**
1. **First-time setup:**
   - Enter email → receive code → verify (proof generates in background) → register first passkey
2. **Returning user (same device):**
   - Use passkey → generate session key (existing Porto logic)
3. **New device:**
   - Try "Already logged in?" → No match → Email verify → Register new passkey
4. **Device management:**
   - View devices (names from off-chain DB) → Revoke via email

### Phase 6: Infrastructure & Testing

**Files to create:**
- `infrastructure/zkEmailRelayer/config.ts`
- `infrastructure/deviceNameService/` (off-chain name mapping)
- `test/integration/zkEmailAuth.test.ts`
- `test/e2e/authFlow.test.ts`
- `scripts/deploy-l2-registry.ts`

**Components:**
1. zkEmail Relayer setup:
   - Monitor email inbox for verification requests
   - Generate proofs (if server-side chosen)
   - Submit transactions to L2
2. Device name service (off-chain):
   - Simple keyId => device name mapping
   - Privacy-preserving (no on-chain PII)
3. Transaction sponsorship service:
   - Monitor registration/revocation requests
   - Sponsor gas on L2
   - Rate limiting enforcement

**Test coverage:**
- Unit tests for each module
- Integration tests with zkEmail
- Gas optimization tests
- Rate limiting tests
- L2 deployment tests

## Technical Considerations

### EIP-7702 & State Persistence
- Router is transient (EIP-7702 limitation)
- All state stored in separate PortoKeyRegistry
- Registry deployed on L2 for cost efficiency
- Router delegates state operations to registry

### zkEmail Integration
- Leverage zkEmail's DKIM registry (handles key rotation)
- Support client/server proof generation based on benchmarks
- Email codes include account-specific data to prevent replay
- Relayer handles email monitoring and proof submission

### Security Model
- Email hash is immutable root of trust
- Rate limiting: 5 passkeys/week prevents spam
- No time-locks (per user feedback)
- Standard email auth risks accepted
- Private key discarded after setup (no EOA override risk)

### Gas Optimization
- L2 deployment dramatically reduces costs
- ENS-style architecture minimizes storage operations
- Sponsored transactions remove user gas burden
- Batch operations where possible

## Dependencies

### External
- zkEmail contracts & relayer infrastructure
- Porto passkey contracts
- OpenZeppelin (access control, reentrancy)
- L2 RPC endpoints

### Infrastructure
- zkEmail relayer service
- Email sending service
- Off-chain device name database
- L2 transaction sponsorship service

## Migration Strategy

For existing Porto users:
1. Deploy contracts to L2
2. Users opt-in by re-delegating via EIP-7702
3. Existing passkeys remain valid
4. Email registration adds recovery capability
5. Frontend handles mid-session key changes gracefully

## Implementation Timeline

1. **Week 1**: Registry contracts (ENS-style storage)
2. **Week 2**: Router contract implementation
3. **Week 3**: zkEmail integration & relayer setup
4. **Week 4**: Passkey device management
5. **Week 5**: Frontend integration & proof benchmarking
6. **Week 6**: L2 deployment & sponsorship service
7. **Week 7**: Testing, security review, documentation

## Success Metrics

- Users can recover accounts via email
- Multiple devices supported per account
- Gas-free registration/revocation on L2
- Proof generation <30s on client (or seamless server fallback)
- No breaking changes to existing Porto
- <$0.01 per registration (L2 + sponsorship)

## Implementation Notes

1. Start with PortoKeyRegistry using ENS patterns
2. Use Porto's existing Key types and session infrastructure
3. Benchmark proof generation early to decide client vs server
4. Device names strictly off-chain (privacy)
5. Rate limiting in registry contract
6. Leverage Porto's existing permission system
7. Email codes must be account-specific
8. Handle DKIM rotation via zkEmail's registry
9. Router passes through normal transactions unchanged
10. Test on target L2 early for gas estimates