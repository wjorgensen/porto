// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {IZkEmailModule} from "../interfaces/IZkEmailModule.sol";

contract ZkEmailModule is IZkEmailModule {
  address public immutable zkEmailVerifier;
  address public immutable dkimRegistry;
  
  mapping(address => mapping(bytes32 => bool)) private _verifiedEmails;
  mapping(address => bytes32) private _verificationCodes;
  mapping(bytes32 => bool) private _usedNullifiers;

  error InvalidProof();
  error NullifierAlreadyUsed();
  error InvalidDKIMKey();

  constructor(address _zkEmailVerifier, address _dkimRegistry) {
    zkEmailVerifier = _zkEmailVerifier;
    dkimRegistry = _dkimRegistry;
  }

  function verifyEmail(
    address account,
    bytes32 emailHash,
    EmailProof calldata proof
  ) external override returns (bool) {
    if (_usedNullifiers[proof.emailNullifier]) {
      revert NullifierAlreadyUsed();
    }

    bytes32 expectedCode = _verificationCodes[account];
    if (expectedCode == bytes32(0)) {
      revert InvalidProof();
    }

    bool isValid = _verifyZkEmailProof(
      emailHash,
      expectedCode,
      proof
    );

    if (!isValid) {
      revert InvalidProof();
    }

    _usedNullifiers[proof.emailNullifier] = true;
    _verifiedEmails[account][emailHash] = true;
    
    emit EmailVerified(account, emailHash);
    
    return true;
  }

  function generateVerificationCode(address account) external override returns (bytes32) {
    bytes32 code = keccak256(abi.encodePacked(account, block.timestamp, block.prevrandao));
    _verificationCodes[account] = code;
    
    emit VerificationCodeGenerated(account, code);
    
    return code;
  }

  function isEmailVerified(address account, bytes32 emailHash) external view override returns (bool) {
    return _verifiedEmails[account][emailHash];
  }

  function getVerificationCodeHash(address account) external view override returns (bytes32) {
    return _verificationCodes[account];
  }

  function _verifyZkEmailProof(
    bytes32 emailHash,
    bytes32 expectedCode,
    EmailProof calldata proof
  ) private view returns (bool) {
    (bool success, bytes memory result) = zkEmailVerifier.staticcall(
      abi.encodeWithSignature(
        "verifyProof(bytes,bytes,bytes32,bytes32,bytes)",
        proof.proof,
        proof.publicSignals,
        emailHash,
        expectedCode,
        proof.dkimPublicKeyHash
      )
    );

    if (!success) return false;
    
    return abi.decode(result, (bool));
  }
}