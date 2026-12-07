// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/**
 * @title CrowdfundingV1_Unoptimized
 * @notice Baseline unoptimized version (Version 1) for Gas Comparison Demo.
 * @dev Uses string revert messages in require() and repeated storage lookups without caching.
 */
contract CrowdfundingV1_Unoptimized {
    enum CampaignState {
        Active,
        Successful,
        Failed,
        Withdrawn
    }

    struct Campaign {
        address payable creator;
        uint256 goal;
        uint256 deadline;
        uint256 totalFunded;
        bool withdrawn;
    }

    Campaign[] public campaigns;
    mapping(uint256 => mapping(address => uint256)) public contributions;

    uint256 private _reentrancyStatus;
    uint256 private constant _NOT_ENTERED = 1;
    uint256 private constant _ENTERED = 2;

    event CampaignCreated(uint256 indexed campaignId, address indexed creator, uint256 goal, uint256 deadline);
    event Contributed(uint256 indexed campaignId, address indexed backer, uint256 amount);
    event FundsWithdrawn(uint256 indexed campaignId, address indexed creator, uint256 amount);
    event RefundClaimed(uint256 indexed campaignId, address indexed backer, uint256 amount);

    modifier nonReentrant() {
        require(_reentrancyStatus != _ENTERED, "ReentrancyGuard: reentrant call detected");
        _reentrancyStatus = _ENTERED;
        _;
        _reentrancyStatus = _NOT_ENTERED;
    }

    constructor() {
        _reentrancyStatus = _NOT_ENTERED;
    }

    function createCampaign(uint256 goal, uint256 durationInSeconds) external returns (uint256 campaignId) {
        require(goal > 0, "Funding goal must be greater than zero");
        require(durationInSeconds > 0, "Campaign duration must be greater than zero");

        uint256 deadline = block.timestamp + durationInSeconds;
        campaignId = campaigns.length;

        campaigns.push(
            Campaign({
                creator: payable(msg.sender),
                goal: goal,
                deadline: deadline,
                totalFunded: 0,
                withdrawn: false
            })
        );

        emit CampaignCreated(campaignId, msg.sender, goal, deadline);
    }

    function contribute(uint256 campaignId) external payable nonReentrant {
        require(campaignId < campaigns.length, "Campaign does not exist in storage");
        require(msg.value > 0, "Contribution amount must be greater than zero");
        require(block.timestamp < campaigns[campaignId].deadline, "Campaign deadline has already passed");

        campaigns[campaignId].totalFunded += msg.value;
        contributions[campaignId][msg.sender] += msg.value;

        emit Contributed(campaignId, msg.sender, msg.value);
    }

    function withdraw(uint256 campaignId) external nonReentrant {
        require(campaignId < campaigns.length, "Campaign does not exist in storage");
        require(msg.sender == campaigns[campaignId].creator, "Only the campaign creator can withdraw funds");
        require(block.timestamp >= campaigns[campaignId].deadline, "Campaign has not reached its deadline yet");
        require(campaigns[campaignId].totalFunded >= campaigns[campaignId].goal, "Campaign funding goal was not reached");
        require(!campaigns[campaignId].withdrawn, "Campaign funds have already been withdrawn");

        campaigns[campaignId].withdrawn = true;
        (bool success, ) = campaigns[campaignId].creator.call{value: campaigns[campaignId].totalFunded}("");
        require(success, "ETH transfer to creator failed");

        emit FundsWithdrawn(campaignId, msg.sender, campaigns[campaignId].totalFunded);
    }

    function claimRefund(uint256 campaignId) external nonReentrant {
        require(campaignId < campaigns.length, "Campaign does not exist in storage");
        require(block.timestamp >= campaigns[campaignId].deadline, "Campaign has not reached its deadline yet");
        require(campaigns[campaignId].totalFunded < campaigns[campaignId].goal, "Campaign goal was reached, refunds disabled");

        uint256 contributedAmount = contributions[campaignId][msg.sender];
        require(contributedAmount > 0, "No contribution balance available for refund");

        contributions[campaignId][msg.sender] = 0;

        (bool success, ) = payable(msg.sender).call{value: contributedAmount}("");
        require(success, "ETH refund transfer failed");

        emit RefundClaimed(campaignId, msg.sender, contributedAmount);
    }

    function getCampaignsCount() external view returns (uint256) {
        return campaigns.length;
    }

    function getCampaign(uint256 campaignId)
        external
        view
        returns (address creator, uint256 goal, uint256 deadline, uint256 totalFunded, bool withdrawn)
    {
        require(campaignId < campaigns.length, "Campaign does not exist in storage");
        return (
            campaigns[campaignId].creator,
            campaigns[campaignId].goal,
            campaigns[campaignId].deadline,
            campaigns[campaignId].totalFunded,
            campaigns[campaignId].withdrawn
        );
    }
}
