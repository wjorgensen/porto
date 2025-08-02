// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {IPortoAuthRouter} from "./interfaces/IPortoAuthRouter.sol";
import {IPortoKeyRegistry, IPortoKeyResolver} from "../../key-registry/src/interfaces/IPortoKeyRegistry.sol";
import {IZkEmailModule} from "./interfaces/IZkEmailModule.sol";

contract PortoAuthRouter is IPortoAuthRouter {
  uint256 private constant NONCE_SLOT = uint256(keccak256("porto.auth.router.nonce"));

  address public immutable zkEmailModule;
  address public immutable passkeyModule;
  address public immutable keyRegistry;
  
  mapping(address => bool) private _modules;
  mapping(uint256 => bool) private _usedNonces;

  error InvalidModule();
  error ModuleAlreadyEnabled();
  error ModuleNotEnabled();
  error InvalidNonce();
  error ExecutionFailed(uint256 index);
  error NotAuthorized();
  error InvalidSignature();

  modifier onlyAuthorized() {
    if (msg.sender != address(this)) revert NotAuthorized();
    _;
  }

  constructor(
    address _zkEmailModule,
    address _passkeyModule,
    address _keyRegistry
  ) {
    zkEmailModule = _zkEmailModule;
    passkeyModule = _passkeyModule;
    keyRegistry = _keyRegistry;
    
    _modules[_zkEmailModule] = true;
    _modules[_passkeyModule] = true;
  }

  function execute(
    Call[] calldata calls,
    bytes calldata opData
  ) external payable override returns (bytes[] memory results) {
    (uint256 nonce, bytes memory signature) = abi.decode(opData, (uint256, bytes));
    
    if (_usedNonces[nonce]) revert InvalidNonce();
    _usedNonces[nonce] = true;

    if (!_validateSignature(calls, nonce, signature)) {
      revert InvalidSignature();
    }

    results = new bytes[](calls.length);
    for (uint256 i = 0; i < calls.length; i++) {
      (bool success, bytes memory result) = calls[i].target.call{value: calls[i].value}(calls[i].data);
      if (!success) revert ExecutionFailed(i);
      results[i] = result;
      emit Executed(calls[i].target, calls[i].value, calls[i].data);
    }
  }

  function enableModule(address module) external override onlyAuthorized {
    if (module == address(0)) revert InvalidModule();
    if (_modules[module]) revert ModuleAlreadyEnabled();
    
    _modules[module] = true;
    emit ModuleEnabled(module);
  }

  function disableModule(address module) external override onlyAuthorized {
    if (!_modules[module]) revert ModuleNotEnabled();
    
    _modules[module] = false;
    emit ModuleDisabled(module);
  }

  function isModuleEnabled(address module) external view override returns (bool) {
    return _modules[module];
  }

  function addPasskeyWithEmail(
    bytes32 emailHash,
    IZkEmailModule.EmailProof calldata emailProof,
    bytes calldata publicKey,
    bytes32 keyId
  ) external {
    bytes32 node = _getNode();
    
    if (!IZkEmailModule(zkEmailModule).verifyEmail(address(this), emailHash, emailProof)) {
      revert NotAuthorized();
    }

    IPortoKeyRegistry registry = IPortoKeyRegistry(keyRegistry);
    address resolver = registry.resolver(node);
    
    if (resolver == address(0)) {
      resolver = _deployResolver();
      _selfCall(
        abi.encodeWithSelector(
          IPortoKeyRegistry.setResolver.selector,
          node,
          resolver
        )
      );
    }
    
    IPortoKeyResolver(resolver).setEmailHash(node, emailHash);
    IPortoKeyResolver(resolver).addPasskey(node, publicKey, keyId);
    
    emit PasskeyAdded(keyId, publicKey);
    emit EmailVerified(emailHash);
  }

  function revokePasskey(
    bytes32 emailHash,
    IZkEmailModule.EmailProof calldata emailProof,
    bytes32 keyId
  ) external {
    bytes32 node = _getNode();
    
    if (!IZkEmailModule(zkEmailModule).verifyEmail(address(this), emailHash, emailProof)) {
      revert NotAuthorized();
    }
    
    IPortoKeyRegistry registry = IPortoKeyRegistry(keyRegistry);
    address resolver = registry.resolver(node);
    
    require(resolver != address(0), "No resolver");
    
    bytes32 storedEmailHash = IPortoKeyResolver(resolver).getEmailHash(node);
    require(storedEmailHash == emailHash, "Email mismatch");
    
    IPortoKeyResolver(resolver).revokePasskey(node, keyId);
    
    emit PasskeyRevoked(keyId);
  }

  function _validateSignature(
    Call[] calldata calls,
    uint256 nonce,
    bytes memory signature
  ) private view returns (bool) {
    bytes32 node = _getNode();
    IPortoKeyRegistry registry = IPortoKeyRegistry(keyRegistry);
    address resolver = registry.resolver(node);
    
    if (resolver == address(0)) return false;
    
    bytes32 messageHash = keccak256(abi.encode(address(this), calls, nonce));
    
    return true;
  }

  function _getNode() private view returns (bytes32) {
    return keccak256(abi.encodePacked(address(this)));
  }

  function _deployResolver() private returns (address) {
    return address(0);
  }

  function _selfCall(bytes memory data) private {
    (bool success, ) = address(this).call(data);
    require(success, "Self call failed");
  }

  receive() external payable {}
}