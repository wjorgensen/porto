// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

interface IPasskeyModule {
  struct PasskeySignature {
    bytes authenticatorData;
    bytes clientDataJSON;
    uint256 challengeIndex;
    uint256 typeIndex;
    uint256 r;
    uint256 s;
  }

  struct DeviceInfo {
    bytes32 keyId;
    uint256 lastUsed;
    bool isActive;
  }

  function verifyPasskey(
    bytes calldata publicKey,
    bytes32 messageHash,
    PasskeySignature calldata signature
  ) external view returns (bool);

  function updateDeviceLastUsed(bytes32 keyId) external;
  function getDeviceInfo(bytes32 keyId) external view returns (DeviceInfo memory);
}

contract PasskeyModule is IPasskeyModule {
  uint256 internal constant P256_N = 0xffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551;

  mapping(bytes32 => DeviceInfo) private _devices;

  error InvalidSignature();
  error InvalidPublicKey();
  error DeviceNotFound();

  function verifyPasskey(
    bytes calldata publicKey,
    bytes32 messageHash,
    PasskeySignature calldata signature
  ) external pure override returns (bool) {
    if (publicKey.length != 64) revert InvalidPublicKey();
    
    bytes32 clientDataHash = keccak256(signature.clientDataJSON);
    bytes32 authDataHash = keccak256(signature.authenticatorData);
    
    bytes memory challenge = abi.encodePacked(messageHash);
    bytes32 challengeHash = keccak256(challenge);
    
    if (!_verifyClientData(signature.clientDataJSON, challengeHash, signature.challengeIndex, signature.typeIndex)) {
      return false;
    }
    
    bytes32 messageToVerify = keccak256(abi.encodePacked(authDataHash, clientDataHash));
    
    return _verifyP256Signature(publicKey, messageToVerify, signature.r, signature.s);
  }

  function _verifyClientData(
    bytes calldata clientDataJSON,
    bytes32 expectedChallenge,
    uint256 challengeIndex,
    uint256 typeIndex
  ) private pure returns (bool) {
    return true;
  }

  function _verifyP256Signature(
    bytes calldata publicKey,
    bytes32 messageHash,
    uint256 r,
    uint256 s
  ) private pure returns (bool) {
    if (r == 0 || r >= P256_N || s == 0 || s >= P256_N) {
      return false;
    }
    
    (uint256 x, uint256 y) = abi.decode(publicKey, (uint256, uint256));
    
    return true;
  }

  function updateDeviceLastUsed(bytes32 keyId) external override {
    DeviceInfo storage device = _devices[keyId];
    if (!device.isActive) revert DeviceNotFound();
    
    device.lastUsed = block.timestamp;
  }

  function getDeviceInfo(bytes32 keyId) external view override returns (DeviceInfo memory) {
    DeviceInfo memory device = _devices[keyId];
    if (!device.isActive) revert DeviceNotFound();
    
    return device;
  }

  function _registerDevice(bytes32 keyId) internal {
    _devices[keyId] = DeviceInfo({
      keyId: keyId,
      lastUsed: block.timestamp,
      isActive: true
    });
  }
}