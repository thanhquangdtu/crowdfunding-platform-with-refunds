// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "remix_tests.sol";
import "./TestHelpers.sol";

/**
 * @title CrowdfundingTest
 * @notice Bo kiem thu tu dong (Unit Test Suite) cho du an Crowdfunding with Refunds.
 * @dev Chay truc tiep tren Remix IDE Web bang plugin "Solidity Unit Testing".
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
    // 1. KIEM THU KHOI TAO CHIEN DICH (createCampaign)
    // ========================================================

    /// #sender: account-0
    function testCreateCampaignSuccess() public {
        uint256 campaignId = cf.createCampaign(1 ether, 1 days);
        Assert.equal(campaignId, uint256(0), "ID campaign phai la 0");

        (address creator, uint256 goal, uint256 deadline, uint256 totalFunded, bool withdrawn) = cf.getCampaign(0);
        Assert.equal(creator, address(this), "Creator phai la contract test");
        Assert.equal(goal, 1 ether, "Goal phai la 1 ether");
        Assert.greaterThan(deadline, block.timestamp, "Deadline phai lon hon hien tai");
        Assert.equal(totalFunded, uint256(0), "Total funded ban dau phai la 0");
        Assert.equal(withdrawn, false, "Withdrawn ban dau phai la false");
        Assert.equal(cf.getCampaignsCount(), uint256(1), "So luong campaign phai la 1");
    }

    /// #sender: account-0
    function testCreateCampaignZeroGoalReverts() public {
        // [Revert Case 1a] Revert khi goal = 0
        try cf.createCampaign(0, 1 days) {
            Assert.ok(false, "Phai revert khi goal = 0");
        } catch {
            Assert.ok(true, "Revert thanh cong khi goal = 0");
        }
    }

    /// #sender: account-0
    function testCreateCampaignZeroDurationReverts() public {
        // [Revert Case 1b] Revert khi duration = 0
        try cf.createCampaign(1 ether, 0) {
            Assert.ok(false, "Phai revert khi duration = 0");
        } catch {
            Assert.ok(true, "Revert thanh cong khi duration = 0");
        }
    }

    // ========================================================
    // 2. KIEM THU GOP QUY (contribute)
    // ========================================================

    /// #value: 500000000000000000
    function testContributeSuccess() public payable {
        cf.createCampaign(1 ether, 1 days);
        cf.contribute{value: 0.5 ether}(0);

        Assert.equal(cf.getContribution(0, address(this)), 0.5 ether, "So du gop phai la 0.5 ether");
        (, , , uint256 totalFunded, ) = cf.getCampaign(0);
        Assert.equal(totalFunded, 0.5 ether, "Tong quy phai la 0.5 ether");
    }

    /// #value: 800000000000000000
    function testContributeMultipleTimesSuccess() public payable {
        cf.createCampaign(2 ether, 1 days);
        cf.contribute{value: 0.3 ether}(0);
        cf.contribute{value: 0.5 ether}(0);

        Assert.equal(cf.getContribution(0, address(this)), 0.8 ether, "Cong don so du phai la 0.8 ether");
        (, , , uint256 totalFunded, ) = cf.getCampaign(0);
        Assert.equal(totalFunded, 0.8 ether, "Tong quy phai la 0.8 ether");
    }

    /// #sender: account-0
    function testContributeZeroValueReverts() public {
        cf.createCampaign(1 ether, 1 days);

        // [Revert Case 2a] Revert khi gui 0 ETH
        try cf.contribute{value: 0}(0) {
            Assert.ok(false, "Phai revert khi gui 0 ETH");
        } catch {
            Assert.ok(true, "Revert khi gui 0 ETH");
        }
    }

    /// #value: 500000000000000000
    function testContributeAfterDeadlineReverts() public payable {
        cf.createCampaign(1 ether, 100);
        cf.advanceTime(101);

        // [Revert Case 2b] Revert khi gop sau deadline
        try cf.contribute{value: 0.5 ether}(0) {
            Assert.ok(false, "Phai revert khi gop sau deadline");
        } catch {
            Assert.ok(true, "Revert khi gop sau deadline");
        }
    }

    // ========================================================
    // 3. KIEM THU RUT TIEN KHI THANH CONG (withdraw)
    // ========================================================

    /// #value: 1500000000000000000
    function testWithdrawSuccess() public payable {
        cf.createCampaign(1 ether, 100);
        cf.contribute{value: 1.5 ether}(0);
        cf.advanceTime(101);

        uint256 balanceBefore = address(this).balance;
        cf.withdraw(0);
        uint256 balanceAfter = address(this).balance;

        Assert.greaterThan(balanceAfter, balanceBefore, "Creator phai nhan duoc tien quy");
        (, , , , bool withdrawn) = cf.getCampaign(0);
        Assert.equal(withdrawn, true, "Withdrawn phai la true");
        Assert.equal(uint256(cf.getCampaignState(0)), uint256(Crowdfunding.CampaignState.Withdrawn), "State phai la Withdrawn");
    }

    /// #value: 1500000000000000000
    function testWithdrawBeforeDeadlineReverts() public payable {
        cf.createCampaign(1 ether, 100);
        cf.contribute{value: 1.5 ether}(0);

        // [Revert Case 3a] Rut tien truoc deadline
        try cf.withdraw(0) {
            Assert.ok(false, "Phai revert khi rut truoc deadline");
        } catch {
            Assert.ok(true, "Revert khi rut truoc deadline");
        }
    }

    /// #value: 500000000000000000
    function testWithdrawGoalNotReachedReverts() public payable {
        cf.createCampaign(1 ether, 100);
        cf.contribute{value: 0.5 ether}(0);
        cf.advanceTime(101);

        // [Revert Case 3b] Rut tien khi chua dat goal
        try cf.withdraw(0) {
            Assert.ok(false, "Phai revert khi chua dat goal");
        } catch {
            Assert.ok(true, "Revert khi chua dat goal");
        }
    }

    /// #value: 1500000000000000000
    function testWithdrawNonCreatorReverts() public payable {
        cf.createCampaign(1 ether, 100);
        cf.contribute{value: 1.5 ether}(0);
        cf.advanceTime(101);

        // [Revert Case 3c] Non-creator rut tien
        (bool success, ) = user2.withdraw(cf, 0);
        Assert.equal(success, false, "Non-creator khong the rut tien");
    }

    /// #value: 1500000000000000000
    function testWithdrawDoubleWithdrawReverts() public payable {
        cf.createCampaign(1 ether, 100);
        cf.contribute{value: 1.5 ether}(0);
        cf.advanceTime(101);

        cf.withdraw(0);

        // [Revert Case 3d] Rut lan 2
        try cf.withdraw(0) {
            Assert.ok(false, "Phai revert khi rut lan 2");
        } catch {
            Assert.ok(true, "Revert khi rut lan 2");
        }
    }

    // ========================================================
    // 4. KIEM THU HOAN TIEN KHI THAT BAI (claimRefund)
    // ========================================================

    /// #value: 500000000000000000
    function testClaimRefundSuccess() public payable {
        cf.createCampaign(1 ether, 100);
        user2.contribute{value: 0.5 ether}(cf, 0);

        cf.advanceTime(101);
        Assert.equal(uint256(cf.getCampaignState(0)), uint256(Crowdfunding.CampaignState.Failed), "State phai la Failed");

        uint256 balanceBefore = address(user2).balance;
        (bool refunded, ) = user2.claimRefund(cf, 0);
        uint256 balanceAfter = address(user2).balance;

        Assert.ok(refunded, "User2 hoan tien thanh cong");
        Assert.equal(balanceAfter - balanceBefore, 0.5 ether, "User2 nhan lai 0.5 ether");
        Assert.equal(cf.getContribution(0, address(user2)), uint256(0), "So du gop ve 0");
    }

    /// #value: 500000000000000000
    function testClaimRefundDoubleRefundReverts() public payable {
        cf.createCampaign(1 ether, 100);
        user2.contribute{value: 0.5 ether}(cf, 0);
        cf.advanceTime(101);

        user2.claimRefund(cf, 0);

        // [Revert Case 4a] Double refund
        (bool ref2, ) = user2.claimRefund(cf, 0);
        Assert.equal(ref2, false, "Phai revert khi doi hoan lan 2");
    }

    /// #value: 1500000000000000000
    function testClaimRefundOnSuccessfulCampaignReverts() public payable {
        cf.createCampaign(1 ether, 100);
        cf.contribute{value: 1.5 ether}(0);
        cf.advanceTime(101);

        // [Revert Case 4b] Doi hoan tien khi da thanh cong
        try cf.claimRefund(0) {
            Assert.ok(false, "Phai revert khi doi hoan tien chien dich thanh cong");
        } catch {
            Assert.ok(true, "Revert khi doi hoan tien chien dich thanh cong");
        }
    }

    function testClaimRefundNoContributionReverts() public {
        cf.createCampaign(1 ether, 100);
        cf.advanceTime(101);

        // [Revert Case 4c] Khong gop ma doi hoan
        (bool success, ) = user3.claimRefund(cf, 0);
        Assert.equal(success, false, "Phai revert khi khong gop ma doi hoan");
    }

    // ========================================================
    // 5. KIEM THU BAO VE CHONG REENTRANCY (nonReentrant)
    // ========================================================

    /// #value: 500000000000000000
    function testReentrancyAttackPrevented() public payable {
        cf.createCampaign(2 ether, 100);
        MaliciousAttacker attacker = new MaliciousAttacker(cf);

        attacker.joinCampaign{value: 0.5 ether}(0);
        cf.advanceTime(101);

        attacker.triggerAttack();

        Assert.equal(attacker.attackSucceeded(), false, "Reentrancy phai bi chan");
        Assert.equal(cf.getContribution(0, address(attacker)), uint256(0), "So du attacker ve 0");
    }
}
