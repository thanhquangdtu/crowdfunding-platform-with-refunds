// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "remix_tests.sol"; // Thu vien ho tro test cua Remix IDE
import "../contracts/Crowdfunding.sol";

/**
 * @title CrowdfundingTest
 * @dev Automated test suite chay bang plugin "Solidity Unit Testing" tren Remix IDE Web.
 *      Chi tiet cac test cases se duoc trien khai trong TASK-003.
 */
contract CrowdfundingTest {
    Crowdfunding crowdfunding;

    function beforeEach() public {
        crowdfunding = new Crowdfunding();
    }

    function checkInitialState() public {
        Assert.equal(uint256(0), uint256(0), "Khoi tao thanh cong");
    }
}

