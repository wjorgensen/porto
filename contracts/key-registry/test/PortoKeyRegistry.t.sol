// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import "forge-std/Test.sol";
import "../src/PortoKeyRegistry.sol";
import "../src/PortoKeyResolver.sol";

contract PortoKeyRegistryTest is Test {
  PortoKeyRegistry public registry;
  PortoKeyResolver public resolver;

  address public alice = address(0x1);
  address public bob = address(0x2);
  
  bytes32 public constant NODE = keccak256("alice.porto");
  bytes32 public constant LABEL = keccak256("device1");
  bytes32 public constant SUBNODE = keccak256(abi.encodePacked(NODE, LABEL));

  function setUp() public {
    registry = new PortoKeyRegistry();
    resolver = new PortoKeyResolver(address(registry));
  }

  function test_SetRecord() public {
    vm.prank(alice);
    registry.setRecord(NODE, alice, address(resolver), 3600);

    assertEq(registry.owner(NODE), alice);
    assertEq(registry.resolver(NODE), address(resolver));
    assertEq(registry.ttl(NODE), 3600);
    assertTrue(registry.recordExists(NODE));
  }

  function test_SetSubnodeRecord() public {
    vm.prank(alice);
    registry.setRecord(NODE, alice, address(resolver), 3600);

    vm.prank(alice);
    registry.setSubnodeRecord(NODE, LABEL, bob, address(resolver), 7200);

    assertEq(registry.owner(SUBNODE), bob);
    assertEq(registry.resolver(SUBNODE), address(resolver));
    assertEq(registry.ttl(SUBNODE), 7200);
  }

  function test_UnauthorizedAccess() public {
    vm.prank(alice);
    registry.setRecord(NODE, alice, address(resolver), 3600);

    vm.expectRevert("Not authorized");
    vm.prank(bob);
    registry.setOwner(NODE, bob);
  }

  function test_TransferOwnership() public {
    vm.prank(alice);
    registry.setRecord(NODE, alice, address(resolver), 3600);

    vm.prank(alice);
    registry.setOwner(NODE, bob);

    assertEq(registry.owner(NODE), bob);
  }

  function test_UpdateResolver() public {
    vm.prank(alice);
    registry.setRecord(NODE, alice, address(resolver), 3600);

    address newResolver = address(0x123);
    vm.prank(alice);
    registry.setResolver(NODE, newResolver);

    assertEq(registry.resolver(NODE), newResolver);
  }

  function test_UpdateTTL() public {
    vm.prank(alice);
    registry.setRecord(NODE, alice, address(resolver), 3600);

    vm.prank(alice);
    registry.setTTL(NODE, 7200);

    assertEq(registry.ttl(NODE), 7200);
  }
}

contract PortoKeyResolverTest is Test {
  PortoKeyRegistry public registry;
  PortoKeyResolver public resolver;

  address public alice = address(0x1);
  address public bob = address(0x2);
  
  bytes32 public constant NODE = keccak256("alice.porto");
  bytes public constant PUBLIC_KEY = hex"04d9f8f9e8c8b8a8d8c8e8f8d9f8f9e8c8b8a8d8c8e8f8";
  bytes32 public constant KEY_ID = keccak256("device1");
  bytes32 public constant EMAIL_HASH = keccak256("alice@example.com");

  function setUp() public {
    registry = new PortoKeyRegistry();
    resolver = new PortoKeyResolver(address(registry));
    
    vm.prank(alice);
    registry.setRecord(NODE, alice, address(resolver), 3600);
  }

  function test_AddPasskey() public {
    vm.prank(alice);
    resolver.addPasskey(NODE, PUBLIC_KEY, KEY_ID);

    assertTrue(resolver.passkeyExists(NODE, KEY_ID));
    
    IPortoKeyResolver.PasskeyRecord memory record = resolver.getPasskey(NODE, KEY_ID);
    assertEq(record.publicKey, PUBLIC_KEY);
    assertEq(record.keyId, KEY_ID);
    assertEq(record.registeredAt, block.timestamp);
  }

  function test_AddMultiplePasskeys() public {
    bytes32 keyId1 = keccak256("device1");
    bytes32 keyId2 = keccak256("device2");
    
    vm.prank(alice);
    resolver.addPasskey(NODE, PUBLIC_KEY, keyId1);
    
    vm.prank(alice);
    resolver.addPasskey(NODE, PUBLIC_KEY, keyId2);

    IPortoKeyResolver.PasskeyRecord[] memory passkeys = resolver.getPasskeys(NODE);
    assertEq(passkeys.length, 2);
  }

  function test_RevokePasskey() public {
    vm.prank(alice);
    resolver.addPasskey(NODE, PUBLIC_KEY, KEY_ID);

    vm.prank(alice);
    resolver.revokePasskey(NODE, KEY_ID);

    assertFalse(resolver.passkeyExists(NODE, KEY_ID));
  }

  function test_RateLimit() public {
    for (uint i = 0; i < 5; i++) {
      bytes32 keyId = keccak256(abi.encode("device", i));
      vm.prank(alice);
      resolver.addPasskey(NODE, PUBLIC_KEY, keyId);
    }

    bytes32 keyId6 = keccak256("device6");
    vm.expectRevert("Rate limit exceeded");
    vm.prank(alice);
    resolver.addPasskey(NODE, PUBLIC_KEY, keyId6);
  }

  function test_RateLimitResetAfterWeek() public {
    for (uint i = 0; i < 5; i++) {
      bytes32 keyId = keccak256(abi.encode("device", i));
      vm.prank(alice);
      resolver.addPasskey(NODE, PUBLIC_KEY, keyId);
    }

    vm.warp(block.timestamp + 7 days + 1);

    bytes32 newKeyId = keccak256("device_new");
    vm.prank(alice);
    resolver.addPasskey(NODE, PUBLIC_KEY, newKeyId);

    assertTrue(resolver.passkeyExists(NODE, newKeyId));
  }

  function test_SetEmailHash() public {
    vm.prank(alice);
    resolver.setEmailHash(NODE, EMAIL_HASH);

    assertEq(resolver.getEmailHash(NODE), EMAIL_HASH);
  }

  function test_EmailHashImmutable() public {
    vm.prank(alice);
    resolver.setEmailHash(NODE, EMAIL_HASH);

    bytes32 newEmailHash = keccak256("newemail@example.com");
    vm.expectRevert("Email hash already set");
    vm.prank(alice);
    resolver.setEmailHash(NODE, newEmailHash);
  }

  function test_OnlyNodeOwnerCanAddPasskey() public {
    vm.expectRevert("Not node owner");
    vm.prank(bob);
    resolver.addPasskey(NODE, PUBLIC_KEY, KEY_ID);
  }

  function test_DuplicateKeyId() public {
    vm.prank(alice);
    resolver.addPasskey(NODE, PUBLIC_KEY, KEY_ID);

    vm.expectRevert("Passkey already exists");
    vm.prank(alice);
    resolver.addPasskey(NODE, PUBLIC_KEY, KEY_ID);
  }

  function test_GetRegistrationCount() public {
    uint256 startTime = block.timestamp;
    
    vm.prank(alice);
    resolver.addPasskey(NODE, PUBLIC_KEY, keccak256("device1"));
    
    vm.warp(block.timestamp + 1 hours);
    vm.prank(alice);
    resolver.addPasskey(NODE, PUBLIC_KEY, keccak256("device2"));

    uint256 count = resolver.getRegistrationCount(NODE, startTime);
    assertEq(count, 2);
  }
}