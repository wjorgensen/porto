// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

interface IPortoKeyRegistry {
  struct Record {
    address owner;
    address resolver;
    uint64 ttl;
  }

  event NewOwner(bytes32 indexed node, bytes32 indexed label, address owner);
  event Transfer(bytes32 indexed node, address owner);
  event NewResolver(bytes32 indexed node, address resolver);
  event NewTTL(bytes32 indexed node, uint64 ttl);

  function setRecord(bytes32 node, address owner, address resolver, uint64 ttl) external;
  function setSubnodeRecord(bytes32 node, bytes32 label, address owner, address resolver, uint64 ttl) external;
  function setOwner(bytes32 node, address owner) external;
  function setSubnodeOwner(bytes32 node, bytes32 label, address owner) external returns (bytes32);
  function setResolver(bytes32 node, address resolver) external;
  function setTTL(bytes32 node, uint64 ttl) external;
  function owner(bytes32 node) external view returns (address);
  function resolver(bytes32 node) external view returns (address);
  function ttl(bytes32 node) external view returns (uint64);
  function recordExists(bytes32 node) external view returns (bool);
}

interface IPortoKeyResolver {
  struct PasskeyRecord {
    bytes publicKey;
    bytes32 keyId;
    uint256 registeredAt;
  }

  event PasskeyAdded(bytes32 indexed node, bytes32 indexed keyId, bytes publicKey);
  event PasskeyRevoked(bytes32 indexed node, bytes32 indexed keyId);
  event EmailHashSet(bytes32 indexed node, bytes32 emailHash);

  function addPasskey(bytes32 node, bytes calldata publicKey, bytes32 keyId) external;
  function revokePasskey(bytes32 node, bytes32 keyId) external;
  function setEmailHash(bytes32 node, bytes32 emailHash) external;
  function getPasskeys(bytes32 node) external view returns (PasskeyRecord[] memory);
  function getPasskey(bytes32 node, bytes32 keyId) external view returns (PasskeyRecord memory);
  function getEmailHash(bytes32 node) external view returns (bytes32);
  function passkeyExists(bytes32 node, bytes32 keyId) external view returns (bool);
  function getRegistrationCount(bytes32 node, uint256 since) external view returns (uint256);
}