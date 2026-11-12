// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "remix_tests.sol";
import "./TestHelpers.sol";

/**
 * @title CrowdfundingTest
 * @notice Automated Unit Test Suite for the Crowdfunding Platform with Refunds.
 * @dev Run directly on Remix IDE Web using the "Solidity Unit Testing" plugin.
 */
contract CrowdfundingTest {
    TestableCrowdfunding cf;
    TestUser user2;
    TestUser user3;

    receive() external payable {}

    function beforeEach() public {
        cf = new TestableCrowdfunding();
        user2 = new TestUser();
        user3 = new TestUser();
    }

    // ========================================================
    // 1. CAMPAIGN CREATION TESTS (createCampaign)
    // ========================================================

    /// #sender: account-0
    function testCreateCampaignSuccess() public {
        uint256 campaignId = cf.createCampaign(1 ether, 1 days);
        Assert.equal(campaignId, uint256(0), "Campaign ID should be 0");

        (address creator, uint256 goal, uint256 deadline, uint256 totalFunded, bool withdrawn) = cf.getCampaign(0);
        Assert.equal(creator, address(this), "Creator should be the test contract");
        Assert.equal(goal, 1 ether, "Goal should be 1 ether");
        Assert.greaterThan(deadline, block.timestamp, "Deadline should be in the future");
        Assert.equal(totalFunded, uint256(0), "Initial totalFunded should be 0");
        Assert.equal(withdrawn, false, "Initial withdrawn flag should be false");
        Assert.equal(cf.getCampaignsCount(), uint256(1), "Campaign count should be 1");
    }

    /// #sender: account-0
    function testCreateCampaignZeroGoalReverts() public {
        // [Revert Case 1a] Revert when goal == 0
        try cf.createCampaign(0, 1 days) {
            Assert.ok(false, "Must revert when goal is 0");
        } catch {
            Assert.ok(true, "Reverted as expected when goal is 0");
        }
    }

    /// #sender: account-0
    function testCreateCampaignZeroDurationReverts() public {
        // [Revert Case 1b] Revert when duration == 0
        try cf.createCampaign(1 ether, 0) {
            Assert.ok(false, "Must revert when duration is 0");
        } catch {
            Assert.ok(true, "Reverted as expected when duration is 0");
        }
    }

    // ========================================================
    // 2. CONTRIBUTION TESTS (contribute)
    // ========================================================

    /// #value: 500000000000000000
    function testContributeSuccess() public payable {
        cf.createCampaign(1 ether, 1 days);
        cf.contribute{value: 0.5 ether}(0);

        Assert.equal(cf.getContribution(0, address(this)), 0.5 ether, "Contribution balance should be 0.5 ether");
        (, , , uint256 totalFunded, ) = cf.getCampaign(0);
        Assert.equal(totalFunded, 0.5 ether, "Total funded should be 0.5 ether");
    }

    /// #value: 800000000000000000
    function testContributeMultipleTimesSuccess() public payable {
        cf.createCampaign(2 ether, 1 days);
        cf.contribute{value: 0.3 ether}(0);
        cf.contribute{value: 0.5 ether}(0);

        Assert.equal(cf.getContribution(0, address(this)), 0.8 ether, "Accumulated contribution should be 0.8 ether");
        (, , , uint256 totalFunded, ) = cf.getCampaign(0);
        Assert.equal(totalFunded, 0.8 ether, "Total funded should be 0.8 ether");
    }

    /// #sender: account-0
    function testContributeZeroValueReverts() public {
        cf.createCampaign(1 ether, 1 days);

        // [Revert Case 2a] Revert when msg.value == 0
        try cf.contribute{value: 0}(0) {
            Assert.ok(false, "Must revert when contributing 0 ETH");
        } catch {
            Assert.ok(true, "Reverted when contributing 0 ETH");
        }
    }

    /// #value: 500000000000000000
    function testContributeAfterDeadlineReverts() public payable {
        cf.createCampaign(1 ether, 100);
        cf.advanceTime(101);

        // [Revert Case 2b] Revert when contributing after deadline
        try cf.contribute{value: 0.5 ether}(0) {
            Assert.ok(false, "Must revert when contributing after deadline");
        } catch {
            Assert.ok(true, "Reverted when contributing after deadline");
        }
    }

    // ========================================================
    // 3. WITHDRAWAL TESTS ON SUCCESSFUL CAMPAIGN (withdraw)
    // ========================================================

    /// #value: 1500000000000000000
    function testWithdrawSuccess() public payable {
        cf.createCampaign(1 ether, 100);
        cf.contribute{value: 1.5 ether}(0);
        cf.advanceTime(101);

        uint256 balanceBefore = address(this).balance;
        cf.withdraw(0);
        uint256 balanceAfter = address(this).balance;

        Assert.greaterThan(balanceAfter, balanceBefore, "Creator should receive campaign funds");
        (, , , , bool withdrawn) = cf.getCampaign(0);
        Assert.equal(withdrawn, true, "Withdrawn flag should be true");
        Assert.equal(uint256(cf.getCampaignState(0)), uint256(Crowdfunding.CampaignState.Withdrawn), "State should be Withdrawn");
    }

    /// #value: 1500000000000000000
    function testWithdrawBeforeDeadlineReverts() public payable {
        cf.createCampaign(1 ether, 100);
        cf.contribute{value: 1.5 ether}(0);

        // [Revert Case 3a] Withdraw before deadline
        try cf.withdraw(0) {
            Assert.ok(false, "Must revert when withdrawing before deadline");
        } catch {
            Assert.ok(true, "Reverted when withdrawing before deadline");
        }
    }

    /// #value: 500000000000000000
    function testWithdrawGoalNotReachedReverts() public payable {
        cf.createCampaign(1 ether, 100);
        cf.contribute{value: 0.5 ether}(0);
        cf.advanceTime(101);

        // [Revert Case 3b] Withdraw when goal is not reached
        try cf.withdraw(0) {
            Assert.ok(false, "Must revert when goal is not reached");
        } catch {
            Assert.ok(true, "Reverted when goal is not reached");
        }
    }

    /// #value: 1500000000000000000
    function testWithdrawNonCreatorReverts() public payable {
        cf.createCampaign(1 ether, 100);
        cf.contribute{value: 1.5 ether}(0);
        cf.advanceTime(101);

        // [Revert Case 3c] Non-creator attempts to withdraw
        (bool success, ) = user2.withdraw(cf, 0);
        Assert.equal(success, false, "Non-creator must not be able to withdraw");
    }

    /// #value: 1500000000000000000
    function testWithdrawDoubleWithdrawReverts() public payable {
        cf.createCampaign(1 ether, 100);
        cf.contribute{value: 1.5 ether}(0);
        cf.advanceTime(101);

        cf.withdraw(0);

        // [Revert Case 3d] Double withdrawal attempt
        try cf.withdraw(0) {
            Assert.ok(false, "Must revert on second withdrawal");
        } catch {
            Assert.ok(true, "Reverted on second withdrawal");
        }
    }

    // ========================================================
    // 4. REFUND TESTS ON FAILED CAMPAIGN (claimRefund)
    // ========================================================

    /// #value: 500000000000000000
    function testClaimRefundSuccess() public payable {
        cf.createCampaign(1 ether, 100);
        user2.contribute{value: 0.5 ether}(cf, 0);

        cf.advanceTime(101);
        Assert.equal(uint256(cf.getCampaignState(0)), uint256(Crowdfunding.CampaignState.Failed), "State should be Failed");

        uint256 balanceBefore = address(user2).balance;
        (bool refunded, ) = user2.claimRefund(cf, 0);
        uint256 balanceAfter = address(user2).balance;

        Assert.ok(refunded, "User2 should claim refund successfully");
        Assert.equal(balanceAfter - balanceBefore, 0.5 ether, "User2 should receive 0.5 ether back");
        Assert.equal(cf.getContribution(0, address(user2)), uint256(0), "Contribution balance should be reset to 0");
    }

    /// #value: 500000000000000000
    function testClaimRefundDoubleRefundReverts() public payable {
        cf.createCampaign(1 ether, 100);
        user2.contribute{value: 0.5 ether}(cf, 0);
        cf.advanceTime(101);

        user2.claimRefund(cf, 0);

        // [Revert Case 4a] Double refund attempt
        (bool ref2, ) = user2.claimRefund(cf, 0);
        Assert.equal(ref2, false, "Must revert on second refund claim");
    }

    /// #value: 1500000000000000000
    function testClaimRefundOnSuccessfulCampaignReverts() public payable {
        cf.createCampaign(1 ether, 100);
        cf.contribute{value: 1.5 ether}(0);
        cf.advanceTime(101);

        // [Revert Case 4b] Claim refund on a successful campaign
        try cf.claimRefund(0) {
            Assert.ok(false, "Must revert when claiming refund on a successful campaign");
        } catch {
            Assert.ok(true, "Reverted when claiming refund on a successful campaign");
        }
    }

    function testClaimRefundNoContributionReverts() public {
        cf.createCampaign(1 ether, 100);
        cf.advanceTime(101);

        // [Revert Case 4c] Account with 0 contribution attempts to claim refund
        (bool success, ) = user3.claimRefund(cf, 0);
        Assert.equal(success, false, "Must revert when caller has no contribution");
    }

    // ========================================================
    // 5. REENTRANCY PROTECTION TEST (nonReentrant)
    // ========================================================

    /// #value: 500000000000000000
    function testReentrancyAttackPrevented() public payable {
        cf.createCampaign(2 ether, 100);
        MaliciousAttacker attacker = new MaliciousAttacker(cf);

        attacker.joinCampaign{value: 0.5 ether}(0);
        cf.advanceTime(101);

        attacker.triggerAttack();

        Assert.equal(attacker.attackSucceeded(), false, "Reentrancy attack must be blocked");
        Assert.equal(cf.getContribution(0, address(attacker)), uint256(0), "Attacker contribution balance should be 0");
    }
}
