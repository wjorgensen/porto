// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

interface IPortoAuthRouter {
  struct Call {
    address target;
    uint256 value;
    bytes data;
  }

  struct Module {
    address moduleAddress;
    bool enabled;
  }

  event ModuleEnabled(address indexed module);
  event ModuleDisabled(address indexed module);
  event Executed(address indexed target, uint256 value, bytes data);
  event PasskeyAdded(bytes32 indexed keyId, bytes publicKey);
  event PasskeyRevoked(bytes32 indexed keyId);
  event EmailVerified(bytes32 indexed emailHash);

  function execute(Call[] calldata calls, bytes calldata opData) external payable returns (bytes[] memory results);
  
  function enableModule(address module) external;
  function disableModule(address module) external;
  function isModuleEnabled(address module) external view returns (bool);

  function zkEmailModule() external view returns (address);
  function passkeyModule() external view returns (address);
  function keyRegistry() external view returns (address);
}