// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/**
 * @title Crowdfunding
 * @notice Decentralized Crowdfunding Platform with Automatic Refunds (Pull-over-Push pattern).
 * @dev Follows Checks-Effects-Interactions (CEI), integrates ReentrancyGuard, and optimizes gas with Custom Errors.
 */
contract Crowdfunding {
    // ==========================================
    // 1. CUSTOM ERRORS (Gas-optimized reverts)
    // ==========================================
    error InvalidGoal();
    error InvalidDeadline();
    error CampaignNotFound();
    error CampaignEnded();
    error CampaignNotEnded();
    error GoalNotReached();
    error GoalAlreadyReached();
    error NotCreator();
    error AlreadyWithdrawn();
    error NoContributionToRefund();
    error ZeroContribution();
    error TransferFailed();
    error ReentrancyGuardReentrantCall();

    // ==========================================
    // 2. ENUMS & STRUCTS
    // ==========================================
    enum CampaignState {
        Active,      // Campaign is currently open for contributions
        Successful,  // Deadline passed, goal reached, awaiting creator withdrawal
        Failed,      // Deadline passed, goal not reached (refunds enabled)
        Withdrawn    // Deadline passed, goal reached, and funds withdrawn by creator
    }

    struct Campaign {
        address payable creator; // Campaign creator wallet address
        uint256 goal;            // Funding goal (in Wei)
        uint256 deadline;        // Expiration timestamp (Unix timestamp in seconds)
        uint256 totalFunded;     // Total ETH/Wei contributed so far
        bool withdrawn;          // Whether the creator has already withdrawn funds
    }

    // ==========================================
    // 3. STORAGE VARIABLES
    // ==========================================
    // Array of all created campaigns
    Campaign[] public campaigns;

    // Tracks individual backer contributions: campaignId => backer => contributedAmount (Wei)
    mapping(uint256 => mapping(address => uint256)) public contributions;

    // ReentrancyGuard status (1 = NOT_ENTERED, 2 = ENTERED)
    uint256 private _reentrancyStatus;
    uint256 private constant _NOT_ENTERED = 1;
    uint256 private constant _ENTERED = 2;

    // ==========================================
    // 4. EVENTS
    // ==========================================
    event CampaignCreated(uint256 indexed campaignId, address indexed creator, uint256 goal, uint256 deadline);
    event Contributed(uint256 indexed campaignId, address indexed backer, uint256 amount);
    event FundsWithdrawn(uint256 indexed campaignId, address indexed creator, uint256 amount);
    event RefundClaimed(uint256 indexed campaignId, address indexed backer, uint256 amount);

    // ==========================================
    // 5. MODIFIERS
    // ==========================================
    /**
     * @dev Prevents reentrant calls to functions.
     */
    modifier nonReentrant() {
        if (_reentrancyStatus == _ENTERED) {
            revert ReentrancyGuardReentrantCall();
        }
        _reentrancyStatus = _ENTERED;
        _;
        _reentrancyStatus = _NOT_ENTERED;
    }

    constructor() {
        _reentrancyStatus = _NOT_ENTERED;
    }

    /**
     * @dev Returns current block timestamp. Virtual so test contracts can override to simulate time travel.
     */
    function _getCurrentTime() internal view virtual returns (uint256) {
        return block.timestamp;
    }

    // ==========================================
    // 6. CORE BUSINESS FUNCTIONS
    // ==========================================

    /**
     * @notice Creates a new crowdfunding campaign.
     * @param goal Target funding amount in Wei (must be > 0).
     * @param durationInSeconds Campaign duration in seconds from now (must be > 0).
     * @return campaignId The ID of the newly created campaign.
     */
    function createCampaign(uint256 goal, uint256 durationInSeconds) external returns (uint256 campaignId) {
        if (goal == 0) {
            revert InvalidGoal();
        }
        if (durationInSeconds == 0) {
            revert InvalidDeadline();
        }

        uint256 deadline = _getCurrentTime() + durationInSeconds;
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

    /**
     * @notice Contributes ETH to an active campaign.
     * @dev Backers can contribute multiple times before the deadline.
     * @param campaignId ID of the target campaign.
     */
    function contribute(uint256 campaignId) external payable nonReentrant {
        if (campaignId >= campaigns.length) {
            revert CampaignNotFound();
        }
        if (msg.value == 0) {
            revert ZeroContribution();
        }

        Campaign storage campaign = campaigns[campaignId];

        if (_getCurrentTime() >= campaign.deadline) {
            revert CampaignEnded();
        }

        // Checks-Effects-Interactions: update state before any external interaction
        campaign.totalFunded += msg.value;
        contributions[campaignId][msg.sender] += msg.value;

        emit Contributed(campaignId, msg.sender, msg.value);
    }

    /**
     * @notice Allows the campaign creator to withdraw all raised funds once a successful campaign ends.
     * @dev Only callable by creator, after deadline, when totalFunded >= goal, and only once.
     * @param campaignId ID of the campaign.
     */
    function withdraw(uint256 campaignId) external nonReentrant {
        if (campaignId >= campaigns.length) {
            revert CampaignNotFound();
        }

        Campaign storage campaign = campaigns[campaignId];

        if (msg.sender != campaign.creator) {
            revert NotCreator();
        }
        if (_getCurrentTime() < campaign.deadline) {
            revert CampaignNotEnded();
        }
        if (campaign.totalFunded < campaign.goal) {
            revert GoalNotReached();
        }
        if (campaign.withdrawn) {
            revert AlreadyWithdrawn();
        }

        // Checks-Effects-Interactions: mark withdrawn before transferring ETH
        campaign.withdrawn = true;
        uint256 payoutAmount = campaign.totalFunded;

        (bool success, ) = campaign.creator.call{value: payoutAmount}("");
        if (!success) {
            revert TransferFailed();
        }

        emit FundsWithdrawn(campaignId, msg.sender, payoutAmount);
    }

    /**
     * @notice Allows a backer to claim a full refund if the campaign failed to meet its goal by the deadline.
     * @dev Uses the Pull-over-Push pattern; resets contribution balance to 0 before transferring ETH.
     * @param campaignId ID of the failed campaign.
     */
    function claimRefund(uint256 campaignId) external nonReentrant {
        if (campaignId >= campaigns.length) {
            revert CampaignNotFound();
        }

        Campaign storage campaign = campaigns[campaignId];

        if (_getCurrentTime() < campaign.deadline) {
            revert CampaignNotEnded();
        }
        if (campaign.totalFunded >= campaign.goal) {
            revert GoalAlreadyReached();
        }

        uint256 contributedAmount = contributions[campaignId][msg.sender];
        if (contributedAmount == 0) {
            revert NoContributionToRefund();
        }

        // Checks-Effects-Interactions: reset balance to 0 before transferring ETH
        contributions[campaignId][msg.sender] = 0;

        (bool success, ) = payable(msg.sender).call{value: contributedAmount}("");
        if (!success) {
            revert TransferFailed();
        }

        emit RefundClaimed(campaignId, msg.sender, contributedAmount);
    }

    // ==========================================
    // 7. VIEW / HELPER FUNCTIONS
    // ==========================================

    /**
     * @notice Returns the total number of campaigns created.
     */
    function getCampaignsCount() external view returns (uint256) {
        return campaigns.length;
    }

    /**
     * @notice Returns full details of a campaign by ID.
     */
    function getCampaign(uint256 campaignId)
        external
        view
        returns (
            address creator,
            uint256 goal,
            uint256 deadline,
            uint256 totalFunded,
            bool withdrawn
        )
    {
        if (campaignId >= campaigns.length) {
            revert CampaignNotFound();
        }
        Campaign storage c = campaigns[campaignId];
        return (c.creator, c.goal, c.deadline, c.totalFunded, c.withdrawn);
    }

    /**
     * @notice Returns the computed lifecycle state of a campaign.
     */
    function getCampaignState(uint256 campaignId) external view returns (CampaignState) {
        if (campaignId >= campaigns.length) {
            revert CampaignNotFound();
        }

        Campaign storage c = campaigns[campaignId];

        if (_getCurrentTime() < c.deadline) {
            return CampaignState.Active;
        }

        if (c.totalFunded >= c.goal) {
            return c.withdrawn ? CampaignState.Withdrawn : CampaignState.Successful;
        }

        return CampaignState.Failed;
    }

    /**
     * @notice Returns the amount contributed by a specific backer to a campaign.
     */
    function getContribution(uint256 campaignId, address backer) external view returns (uint256) {
        return contributions[campaignId][backer];
    }
}
