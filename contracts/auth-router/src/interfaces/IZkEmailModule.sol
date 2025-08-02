// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

interface IZkEmailModule {
  struct EmailProof {
    bytes proof;
    bytes publicSignals;
    bytes32 emailNullifier;
    bytes dkimPublicKeyHash;
  }

  event EmailVerified(address indexed account, bytes32 indexed emailHash);
  event VerificationCodeGenerated(address indexed account, bytes32 codeHash);

  function verifyEmail(
    address account,
    bytes32 emailHash,
    EmailProof calldata proof
  ) external returns (bool);

  function generateVerificationCode(address account) external returns (bytes32);
  
  function isEmailVerified(address account, bytes32 emailHash) external view returns (bool);
  
  function getVerificationCodeHash(address account) external view returns (bytes32);
  
  function zkEmailVerifier() external view returns (address);
}