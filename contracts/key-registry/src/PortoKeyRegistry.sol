// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {IPortoKeyRegistry} from "./interfaces/IPortoKeyRegistry.sol";

contract PortoKeyRegistry is IPortoKeyRegistry {
  mapping(bytes32 => Record) public records;

  modifier authorized(bytes32 node) {
    address nodeOwner = records[node].owner;
    require(nodeOwner == msg.sender || nodeOwner == address(0), "Not authorized");
    _;
  }

  function setRecord(bytes32 node, address _owner, address _resolver, uint64 _ttl) external override {
    setOwner(node, _owner);
    _setResolverAndTTL(node, _resolver, _ttl);
  }

  function setSubnodeRecord(
    bytes32 node,
    bytes32 label,
    address _owner,
    address _resolver,
    uint64 _ttl
  ) external override {
    bytes32 subnode = setSubnodeOwner(node, label, _owner);
    _setResolverAndTTL(subnode, _resolver, _ttl);
  }

  function setOwner(bytes32 node, address _owner) public override authorized(node) {
    _setOwner(node, _owner);
    emit Transfer(node, _owner);
  }

  function setSubnodeOwner(bytes32 node, bytes32 label, address _owner) public override authorized(node) returns (bytes32) {
    bytes32 subnode = keccak256(abi.encodePacked(node, label));
    _setOwner(subnode, _owner);
    emit NewOwner(node, label, _owner);
    return subnode;
  }

  function setResolver(bytes32 node, address _resolver) public override authorized(node) {
    emit NewResolver(node, _resolver);
    records[node].resolver = _resolver;
  }

  function setTTL(bytes32 node, uint64 _ttl) public override authorized(node) {
    emit NewTTL(node, _ttl);
    records[node].ttl = _ttl;
  }

  function owner(bytes32 node) public view override returns (address) {
    return records[node].owner;
  }

  function resolver(bytes32 node) public view override returns (address) {
    return records[node].resolver;
  }

  function ttl(bytes32 node) public view override returns (uint64) {
    return records[node].ttl;
  }

  function recordExists(bytes32 node) public view override returns (bool) {
    return records[node].owner != address(0);
  }

  function _setOwner(bytes32 node, address _owner) internal {
    records[node].owner = _owner;
  }

  function _setResolverAndTTL(bytes32 node, address _resolver, uint64 _ttl) internal {
    if (_resolver != records[node].resolver) {
      records[node].resolver = _resolver;
      emit NewResolver(node, _resolver);
    }

    if (_ttl != records[node].ttl) {
      records[node].ttl = _ttl;
      emit NewTTL(node, _ttl);
    }
  }
}