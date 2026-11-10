// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/**
 * @title Crowdfunding
 * @notice Nền tảng gây quỹ cộng đồng có cơ chế hoàn tiền (Crowdfunding Platform with Refunds).
 * @dev Tuân thủ quy tắc Checks-Effects-Interactions (CEI), tích hợp ReentrancyGuard và tối ưu gas với Custom Errors.
 */
contract Crowdfunding {
    // ==========================================
    // 1. CUSTOM ERRORS (Tối ưu gas khi revert)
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
        Active,      // Đang trong thời gian gây quỹ
        Successful,  // Đã hết hạn, đạt mục tiêu nhưng creator chưa rút tiền
        Failed,      // Đã hết hạn, không đạt mục tiêu (cho phép hoàn tiền)
        Withdrawn    // Đã hết hạn, đạt mục tiêu và creator đã rút tiền thành công
    }

    struct Campaign {
        address payable creator; // Địa chỉ ví người tạo chiến dịch
        uint256 goal;            // Mục tiêu huy động (Wei)
        uint256 deadline;        // Mốc thời gian kết thúc (Unix timestamp)
        uint256 totalFunded;     // Tổng số ETH/Wei đã góp thành công
        bool withdrawn;          // Trạng thái đã rút tiền hay chưa
    }

    // ==========================================
    // 3. STORAGE VARIABLES
    // ==========================================
    // Danh sách toàn bộ các chiến dịch
    Campaign[] public campaigns;

    // Lưu số tiền đóng góp: campaignId => backer => contributedAmount (Wei)
    mapping(uint256 => mapping(address => uint256)) public contributions;

    // Biến trạng thái ReentrancyGuard (1 = NOT_ENTERED, 2 = ENTERED)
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
     * @dev Chống tấn công tái nhập (Reentrancy Attack).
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
     * @dev Trả về thời gian hiện tại của block. Có thể override trong contract test để giả lập thời gian.
     */
    function _getCurrentTime() internal view virtual returns (uint256) {
        return block.timestamp;
    }

    // ==========================================
    // 6. CORE FUNCTIONS (Nghiệp vụ cốt lõi)
    // ==========================================

    /**
     * @notice Khởi tạo một chiến dịch gây quỹ mới.
     * @param goal Mục tiêu cần đạt (tính bằng Wei, phải > 0).
     * @param durationInSeconds Thời gian diễn ra chiến dịch tính bằng giây (phải > 0).
     * @return campaignId ID định danh của chiến dịch mới tạo.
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
     * @notice Đóng góp ETH vào một chiến dịch đang diễn ra.
     * @dev Người góp có thể đóng góp nhiều lần trước hạn chót.
     * @param campaignId ID của chiến dịch muốn đóng góp.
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

        // Checks-Effects-Interactions (Cập nhật trạng thái trước)
        campaign.totalFunded += msg.value;
        contributions[campaignId][msg.sender] += msg.value;

        emit Contributed(campaignId, msg.sender, msg.value);
    }

    /**
     * @notice Người tạo chiến dịch rút toàn bộ tiền khi gây quỹ thành công.
     * @dev Chỉ Creator được rút, phải sau hạn chót và đạt mục tiêu; chỉ rút 1 lần duy nhất.
     * @param campaignId ID của chiến dịch.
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

        // Checks-Effects-Interactions (Đánh dấu đã rút trước khi chuyển ETH)
        campaign.withdrawn = true;
        uint256 payoutAmount = campaign.totalFunded;

        (bool success, ) = campaign.creator.call{value: payoutAmount}("");
        if (!success) {
            revert TransferFailed();
        }

        emit FundsWithdrawn(campaignId, msg.sender, payoutAmount);
    }

    /**
     * @notice Người góp tự nhận lại tiền khi chiến dịch thất bại (không đạt mục tiêu sau hạn chót).
     * @dev Áp dụng cơ chế Pull Payment; reset số dư về 0 trước khi chuyển tiền để chống double refund.
     * @param campaignId ID của chiến dịch.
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

        // Checks-Effects-Interactions (Reset số dư về 0 trước khi chuyển ETH)
        contributions[campaignId][msg.sender] = 0;

        (bool success, ) = payable(msg.sender).call{value: contributedAmount}("");
        if (!success) {
            revert TransferFailed();
        }

        emit RefundClaimed(campaignId, msg.sender, contributedAmount);
    }

    // ==========================================
    // 7. VIEW / HELPER FUNCTIONS (Hỗ trợ Frontend & Kiểm thử)
    // ==========================================

    /**
     * @notice Lấy tổng số lượng chiến dịch đã được khởi tạo.
     */
    function getCampaignsCount() external view returns (uint256) {
        return campaigns.length;
    }

    /**
     * @notice Lấy thông tin chi tiết của một chiến dịch.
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
     * @notice Xác định trạng thái hiện tại của một chiến dịch.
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
     * @notice Tra cứu số tiền một backer đã đóng góp vào một chiến dịch cụ thể.
     */
    function getContribution(uint256 campaignId, address backer) external view returns (uint256) {
        return contributions[campaignId][backer];
    }
}
