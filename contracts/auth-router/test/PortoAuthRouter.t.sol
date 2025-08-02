// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import "forge-std/Test.sol";
import "../src/PortoAuthRouter.sol";
import "../src/modules/ZkEmailModule.sol";
import "../src/modules/PasskeyModule.sol";
import "../../key-registry/src/PortoKeyRegistry.sol";
import "../../key-registry/src/PortoKeyResolver.sol";

contract MockZkEmailVerifier {
  function verifyProof(
    bytes calldata,
    bytes calldata,
    bytes32,
    bytes32,
    bytes calldata
  ) external pure returns (bool) {
    return true;
  }
}

contract MockDKIMRegistry {
  function isDKIMPublicKeyHashValid(bytes32) external pure returns (bool) {
    return true;
  }
}

contract PortoAuthRouterTest is Test {
  PortoAuthRouter public router;
  ZkEmailModule public zkEmailModule;
  PasskeyModule public passkeyModule;
  PortoKeyRegistry public registry;
  PortoKeyResolver public resolver;
  
  MockZkEmailVerifier public mockVerifier;
  MockDKIMRegistry public mockDKIM;

  address public alice = address(0x1);
  bytes32 public constant EMAIL_HASH = keccak256("alice@example.com");
  bytes public constant PUBLIC_KEY = hex"04d9f8f9e8c8b8a8d8c8e8f8d9f8f9e8c8b8a8d8c8e8f8";
  bytes32 public constant KEY_ID = keccak256("device1");

  function setUp() public {
    registry = new PortoKeyRegistry();
    resolver = new PortoKeyResolver(address(registry));
    
    mockVerifier = new MockZkEmailVerifier();
    mockDKIM = new MockDKIMRegistry();
    
    zkEmailModule = new ZkEmailModule(address(mockVerifier), address(mockDKIM));
    passkeyModule = new PasskeyModule();
    
    router = new PortoAuthRouter(
      address(zkEmailModule),
      address(passkeyModule),
      address(registry)
    );
  }

  function test_DeploymentState() public view {
    assertEq(router.zkEmailModule(), address(zkEmailModule));
    assertEq(router.passkeyModule(), address(passkeyModule));
    assertEq(router.keyRegistry(), address(registry));
    
    assertTrue(router.isModuleEnabled(address(zkEmailModule)));
    assertTrue(router.isModuleEnabled(address(passkeyModule)));
  }

  function test_Execute() public {
    IPortoAuthRouter.Call[] memory calls = new IPortoAuthRouter.Call[](1);
    calls[0] = IPortoAuthRouter.Call({
      target: alice,
      value: 1 ether,
      data: ""
    });

    vm.deal(address(router), 1 ether);
    
    uint256 nonce = 1;
    bytes memory signature = hex"1234";
    bytes memory opData = abi.encode(nonce, signature);

    vm.expectRevert();
    router.execute(calls, opData);
  }

  function test_AddPasskeyWithEmail() public {
    bytes32 code = zkEmailModule.generateVerificationCode(address(router));
    
    IZkEmailModule.EmailProof memory proof = IZkEmailModule.EmailProof({
      proof: hex"",
      publicSignals: hex"",
      emailNullifier: keccak256("nullifier"),
      dkimPublicKeyHash: hex""
    });

    bytes32 node = keccak256(abi.encodePacked(address(router)));
    vm.prank(alice);
    registry.setRecord(node, address(router), address(resolver), 3600);

    vm.expectRevert();
    router.addPasskeyWithEmail(EMAIL_HASH, proof, PUBLIC_KEY, KEY_ID);
  }

  function test_ModuleManagement() public {
    address newModule = address(0x123);
    
    vm.prank(address(router));
    router.enableModule(newModule);
    assertTrue(router.isModuleEnabled(newModule));
    
    vm.prank(address(router));
    router.disableModule(newModule);
    assertFalse(router.isModuleEnabled(newModule));
  }

  function test_OnlyAuthorizedCanManageModules() public {
    address newModule = address(0x123);
    
    vm.expectRevert(PortoAuthRouter.NotAuthorized.selector);
    router.enableModule(newModule);
  }
}