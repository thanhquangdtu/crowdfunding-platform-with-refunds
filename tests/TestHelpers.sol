// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "../contracts/Crowdfunding.sol";

/**
 * @dev Contract ke thua Crowdfunding de ho tro gia lap thoi gian trong moi truong test.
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
 * @dev Contract dong vai tro la nguoi dung phu de kiem thu da tai khoan.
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
 * @dev Contract doc hai co y goi lai claimRefund trong receive() de tan cong Reentrancy.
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
                // Bi chan boi nonReentrant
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

