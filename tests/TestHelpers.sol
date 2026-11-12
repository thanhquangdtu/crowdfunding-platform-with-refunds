// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "../contracts/Crowdfunding.sol";

/**
 * @dev Subcontract of Crowdfunding that allows simulating time advancement in unit tests.
 */
contract TestableCrowdfunding is Crowdfunding {
    uint256 private _mockTime;

    function advanceTime(uint256 secondsToAdd) external {
        if (_mockTime == 0) {
            _mockTime = block.timestamp;
        }
        _mockTime += secondsToAdd;
    }

    function _getCurrentTime() internal view override returns (uint256) {
        return _mockTime == 0 ? block.timestamp : _mockTime;
    }
}

/**
 * @dev Helper proxy contract representing an external participant (Backer / Non-Creator) for multi-account testing.
 */
contract TestUser {
    receive() external payable {}

    function contribute(Crowdfunding cf, uint256 campaignId) external payable returns (bool, bytes memory) {
        return address(cf).call{value: msg.value}(abi.encodeWithSignature("contribute(uint256)", campaignId));
    }

    function withdraw(Crowdfunding cf, uint256 campaignId) external returns (bool, bytes memory) {
        return address(cf).call(abi.encodeWithSignature("withdraw(uint256)", campaignId));
    }

    function claimRefund(Crowdfunding cf, uint256 campaignId) external returns (bool, bytes memory) {
        return address(cf).call(abi.encodeWithSignature("claimRefund(uint256)", campaignId));
    }
}

/**
 * @dev Malicious contract that attempts a Reentrancy Attack by recursively calling claimRefund inside receive().
 */
contract MaliciousAttacker {
    Crowdfunding public cf;
    uint256 public targetCampaignId;
    uint256 public attackCount;
    bool public attackSucceeded;

    constructor(Crowdfunding _cf) {
        cf = _cf;
    }

    receive() external payable {
        if (attackCount < 2) {
            attackCount++;
            try cf.claimRefund(targetCampaignId) {
                attackSucceeded = true;
            } catch {
                // Blocked by nonReentrant and CEI pattern
            }
        }
    }

    function joinCampaign(uint256 campaignId) external payable returns (bool) {
        targetCampaignId = campaignId;
        (bool success, ) = address(cf).call{value: msg.value}(abi.encodeWithSignature("contribute(uint256)", campaignId));
        return success;
    }

    function triggerAttack() external returns (bool, bytes memory) {
        return address(cf).call(abi.encodeWithSignature("claimRefund(uint256)", targetCampaignId));
    }
}
