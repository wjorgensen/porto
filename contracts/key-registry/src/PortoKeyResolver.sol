// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {IPortoKeyRegistry, IPortoKeyResolver} from "./interfaces/IPortoKeyRegistry.sol";

contract PortoKeyResolver is IPortoKeyResolver {
  uint256 private constant RATE_LIMIT = 5;
  uint256 private constant RATE_LIMIT_WINDOW = 7 days;

  IPortoKeyRegistry public immutable registry;

  mapping(bytes32 => PasskeyRecord[]) private _passkeys;
  mapping(bytes32 => mapping(bytes32 => uint256)) private _passkeyIndex;
  mapping(bytes32 => bytes32) private _emailHashes;
  mapping(bytes32 => mapping(uint256 => uint256)) private _registrationCounts;

  modifier onlyNodeOwner(bytes32 node) {
    require(registry.owner(node) == msg.sender, "Not node owner");
    _;
  }

  modifier rateLimited(bytes32 node) {
    uint256 weekIndex = block.timestamp / RATE_LIMIT_WINDOW;
    require(_registrationCounts[node][weekIndex] < RATE_LIMIT, "Rate limit exceeded");
    _;
  }

  constructor(address _registry) {
    registry = IPortoKeyRegistry(_registry);
  }

  function addPasskey(
    bytes32 node,
    bytes calldata publicKey,
    bytes32 keyId
  ) external override onlyNodeOwner(node) rateLimited(node) {
    require(keyId != bytes32(0), "Invalid keyId");
    require(publicKey.length > 0, "Invalid publicKey");
    require(!passkeyExists(node, keyId), "Passkey already exists");

    PasskeyRecord memory record = PasskeyRecord({
      publicKey: publicKey,
      keyId: keyId,
      registeredAt: block.timestamp
    });

    _passkeys[node].push(record);
    _passkeyIndex[node][keyId] = _passkeys[node].length;

    uint256 weekIndex = block.timestamp / RATE_LIMIT_WINDOW;
    _registrationCounts[node][weekIndex]++;

    emit PasskeyAdded(node, keyId, publicKey);
  }

  function revokePasskey(bytes32 node, bytes32 keyId) external override onlyNodeOwner(node) {
    uint256 index = _passkeyIndex[node][keyId];
    require(index > 0, "Passkey not found");

    uint256 arrayIndex = index - 1;
    uint256 lastIndex = _passkeys[node].length - 1;

    if (arrayIndex != lastIndex) {
      PasskeyRecord memory lastPasskey = _passkeys[node][lastIndex];
      _passkeys[node][arrayIndex] = lastPasskey;
      _passkeyIndex[node][lastPasskey.keyId] = index;
    }

    _passkeys[node].pop();
    delete _passkeyIndex[node][keyId];

    emit PasskeyRevoked(node, keyId);
  }

  function setEmailHash(bytes32 node, bytes32 emailHash) external override onlyNodeOwner(node) {
    require(_emailHashes[node] == bytes32(0), "Email hash already set");
    require(emailHash != bytes32(0), "Invalid email hash");
    
    _emailHashes[node] = emailHash;
    emit EmailHashSet(node, emailHash);
  }

  function getPasskeys(bytes32 node) external view override returns (PasskeyRecord[] memory) {
    return _passkeys[node];
  }

  function getPasskey(bytes32 node, bytes32 keyId) external view override returns (PasskeyRecord memory) {
    uint256 index = _passkeyIndex[node][keyId];
    require(index > 0, "Passkey not found");
    return _passkeys[node][index - 1];
  }

  function getEmailHash(bytes32 node) external view override returns (bytes32) {
    return _emailHashes[node];
  }

  function passkeyExists(bytes32 node, bytes32 keyId) public view override returns (bool) {
    return _passkeyIndex[node][keyId] > 0;
  }

  function getRegistrationCount(bytes32 node, uint256 since) external view override returns (uint256) {
    uint256 count = 0;
    for (uint256 i = 0; i < _passkeys[node].length; i++) {
      if (_passkeys[node][i].registeredAt >= since) {
        count++;
      }
    }
    return count;
  }
}