// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {Ownable2Step} from "@openzeppelin/contracts/access/Ownable2Step.sol";
import {IERC721} from "@openzeppelin/contracts/token/ERC721/IERC721.sol";
import {IERC165} from "@openzeppelin/contracts/utils/introspection/IERC165.sol";

/// @title NovynAccessPass
/// @notice Read-only access-pass adapter for NovynMarkets, not a transferable NFT.
/// The owner can grant or revoke free market creation by managing allowed wallets
/// and the optional underlying NFT collection.
/// @dev Uses OpenZeppelin Contracts 5.6.1 Ownable2Step. Advertises the ERC-721
/// interface solely for compatibility with the NovynMarkets creatorNft gate;
/// it does not implement token ownership, transfers, approvals, or minting.
/// Revoking an explicit allowance does not exclude a holder of the underlying NFT.
contract NovynAccessPass is Ownable2Step, IERC165 {
    /// @notice Maximum number of entries accepted by setAllowedBatch.
    uint256 public constant MAX_BATCH_SIZE = 100;

    /// @notice Wallets explicitly granted free market creation.
    mapping(address => bool) public allowed;

    /// @notice Optional underlying ERC-721 collection; zero disables its lookup.
    address public underlyingNft;

    error ZeroAddress();
    error BatchTooLarge(uint256 length);
    error InvalidUnderlyingNft(address nft);
    error OwnershipRenunciationDisabled();

    event AllowedUpdated(address indexed wallet, bool isAllowed);
    event UnderlyingNftUpdated(address indexed previousNft, address indexed newNft);

    /// @param initialOwner Initial two-step owner; must be nonzero.
    /// @param initialAllowed Wallets initially allowed; every entry must be nonzero.
    /// @dev Emits OwnershipTransferred through Ownable and AllowedUpdated for each entry.
    constructor(address initialOwner, address[] memory initialAllowed) Ownable(initialOwner) {
        for (uint256 i = 0; i < initialAllowed.length; ++i) {
            _setAllowed(initialAllowed[i], true);
        }
    }

    /// @notice Grant or revoke a wallet's explicit free-creation allowance.
    function setAllowed(address wallet, bool isAllowed) external onlyOwner {
        _setAllowed(wallet, isAllowed);
    }

    /// @notice Grant or revoke explicit allowances for at most 100 wallets atomically.
    /// @dev Every entry must be nonzero. Empty batches are permitted.
    function setAllowedBatch(address[] calldata wallets, bool isAllowed) external onlyOwner {
        if (wallets.length > MAX_BATCH_SIZE) revert BatchTooLarge(wallets.length);
        for (uint256 i = 0; i < wallets.length; ++i) {
            _setAllowed(wallets[i], isAllowed);
        }
    }

    /// @notice Set the underlying ERC-721 collection, or zero to disable its lookup.
    /// @dev Nonzero targets must advertise the ERC-721 interface through ERC-165.
    function setUnderlyingNft(address nft) external onlyOwner {
        if (nft != address(0)) {
            if (nft.code.length == 0) revert InvalidUnderlyingNft(nft);
            try IERC165(nft).supportsInterface(type(IERC721).interfaceId) returns (bool supported) {
                if (!supported) revert InvalidUnderlyingNft(nft);
            } catch {
                revert InvalidUnderlyingNft(nft);
            }
        }
        emit UnderlyingNftUpdated(underlyingNft, nft);
        underlyingNft = nft;
    }

    /// @notice Return 1 for an allowed wallet, otherwise its underlying NFT balance or 0.
    /// @dev Read-only eligibility query, not a transferable NFT balance. Underlying
    /// queries use at most 20,000 gas. Unset, failed, or short returns yield zero
    /// rather than propagating an underlying revert. Requires sufficient caller gas.
    function balanceOf(address account) external view returns (uint256) {
        if (allowed[account]) return 1;
        if (underlyingNft == address(0)) return 0;

        (bool ok, bytes memory data) = underlyingNft.staticcall{gas: 20_000}(
            abi.encodeCall(IERC721.balanceOf, (account))
        );
        if (ok && data.length >= 32) return abi.decode(data, (uint256));
        return 0;
    }

    /// @notice Advertise ERC-165 and the ERC-721 identifier expected by NovynMarkets.
    /// @dev Compatibility advertisement only: this adapter is not a full ERC-721 NFT.
    function supportsInterface(bytes4 interfaceId) external pure override returns (bool) {
        return interfaceId == type(IERC165).interfaceId || interfaceId == type(IERC721).interfaceId;
    }

    /// @notice Ownership renunciation is disabled; use the inherited two-step transfer.
    function renounceOwnership() public override onlyOwner {
        revert OwnershipRenunciationDisabled();
    }

    /// @dev Validate, update, and emit even when the allowance is unchanged.
    function _setAllowed(address wallet, bool isAllowed) private {
        if (wallet == address(0)) revert ZeroAddress();
        allowed[wallet] = isAllowed;
        emit AllowedUpdated(wallet, isAllowed);
    }
}
