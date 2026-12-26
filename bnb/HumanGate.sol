// SPDX-License-Identifier: Apache-2.0
pragma solidity ^0.8.24;

/// Lets any BNB Chain contract require "a real human is behind this" without learning who.
/// The answer is signed off chain for one contract, one wallet and one use.
contract HumanGate {
    struct Answer {
        address place;    // the contract that will use the answer
        address sender;   // the wallet that will send the transaction
        bytes32 visitor;  // same person, same place: same code. Different place: unrelated code.
        uint16 level;     // score level reached: 0, 50, 70 or 90
        uint64 expires;
        bytes32 nonce;
    }

    bytes32 private constant ANSWER = keccak256("Answer(address place,address sender,bytes32 visitor,uint16 level,uint64 expires,bytes32 nonce)");
    uint256 private constant HALF_N = 0x7FFFFFFFFFFFFFFFFFFFFFFFFFFFFFFF5D576E7357A4501DDFE92F46681B20A0;
    uint256 public constant SIGNER_WAIT = 48 hours;

    address public immutable owner;
    address public signer;
    address public nextSigner;
    uint256 public nextSignerFrom;
    bool public stopped;
    mapping(bytes32 => bool) public used;
    mapping(uint256 => bytes32) public logRoot; // day number => hash of that day's public log

    event SignerAnnounced(address signer, uint256 from);
    event SignerChanged(address signer);
    event Stopped(bool stopped);
    event LogAnchored(uint256 indexed day, bytes32 root);

    error NotOwner();
    error GateStopped();
    error WrongPlace();
    error Expired();
    error AlreadyUsed();
    error BadSignature();
    error TooEarly();

    modifier onlyOwner() { if (msg.sender != owner) revert NotOwner(); _; }

    constructor(address signer_) { require(signer_ != address(0)); owner = msg.sender; signer = signer_; }

    function domain() public view returns (bytes32) {
        return keccak256(abi.encode(keccak256("EIP712Domain(string name,string version,uint256 chainId,address verifyingContract)"), keccak256("HumanGate"), keccak256("1"), block.chainid, address(this)));
    }

    /// Call from your contract, passing the wallet that called you. Reverts unless the answer is a fresh yes.
    function use(Answer calldata a, bytes calldata sig, address sender) external returns (bytes32 visitor, uint16 level) {
        if (stopped) revert GateStopped();
        if (a.place != msg.sender || a.sender != sender) revert WrongPlace();
        if (a.expires <= block.timestamp) revert Expired();
        bytes32 hash = keccak256(abi.encodePacked("\x19\x01", domain(), keccak256(abi.encode(ANSWER, a.place, a.sender, a.visitor, a.level, a.expires, a.nonce))));
        if (used[hash]) revert AlreadyUsed();
        if (sig.length != 65) revert BadSignature();
        bytes32 s = bytes32(sig[32:64]);
        address by = ecrecover(hash, uint8(sig[64]), bytes32(sig[0:32]), s);
        if (by == address(0) || by != signer || uint256(s) > HALF_N) revert BadSignature();
        used[hash] = true;
        return (a.visitor, a.level);
    }

    function announceSigner(address s) external onlyOwner { require(s != address(0)); nextSigner = s; nextSignerFrom = block.timestamp + SIGNER_WAIT; emit SignerAnnounced(s, nextSignerFrom); }
    function changeSigner() external { if (nextSigner == address(0) || block.timestamp < nextSignerFrom) revert TooEarly(); signer = nextSigner; nextSigner = address(0); emit SignerChanged(signer); }
    function setStopped(bool s) external onlyOwner { stopped = s; emit Stopped(s); }
    /// One hash per day, written once, so a published log can't be edited later.
    function anchorLog(uint256 day, bytes32 root) external onlyOwner { require(logRoot[day] == 0 && root != 0 && day <= block.timestamp / 1 days); logRoot[day] = root; emit LogAnchored(day, root); }
}

interface IHumanGate { function use(HumanGate.Answer calldata a, bytes calldata sig, address sender) external returns (bytes32, uint16); }

/// Example: a tip jar where each human can claim a fixed amount once. No wallet list, no names.
contract HumanTipJar {
    IHumanGate public immutable gate;
    uint256 public immutable amount;
    mapping(bytes32 => bool) public claimed;
    constructor(IHumanGate g, uint256 a) payable { gate = g; amount = a; }
    receive() external payable {}
    function claim(HumanGate.Answer calldata a, bytes calldata sig) external {
        (bytes32 visitor, ) = gate.use(a, sig, msg.sender);
        require(visitor != 0 && !claimed[visitor], "already claimed");
        claimed[visitor] = true;
        (bool ok, ) = msg.sender.call{value: amount}("");
        require(ok);
    }
}
