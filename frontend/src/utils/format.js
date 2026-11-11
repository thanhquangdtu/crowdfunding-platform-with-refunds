import { ethers } from 'ethers';

/**
 * Rút gọn địa chỉ ví: 0x1234...5678
 */
export function shortenAddress(address) {
  if (!address) return '';
  return `${address.slice(0, 6)}...${address.slice(-4)}`;
}

/**
 * Định dạng Wei sang ETH gọn gàng
 */
export function formatEth(weiValue) {
  if (!weiValue) return '0';
  try {
    const eth = ethers.utils.formatEther(weiValue);
    // Loại bỏ số 0 thừa sau dấu chấm
    const num = parseFloat(eth);
    if (num === 0) return '0';
    return num.toLocaleString('en-US', { maximumFractionDigits: 6 });
  } catch {
    return '0';
  }
}

/**
 * Định dạng thời gian còn lại (Countdown)
 */
export function formatTimeRemaining(deadlineTimestamp, nowSeconds) {
  const diff = Number(deadlineTimestamp) - Number(nowSeconds);
  if (diff <= 0) {
    return 'Đã kết thúc';
  }

  const days = Math.floor(diff / 86400);
  const hours = Math.floor((diff % 86400) / 3600);
  const minutes = Math.floor((diff % 3600) / 60);
  const seconds = Math.floor(diff % 60);

  const parts = [];
  if (days > 0) parts.push(`${days} ngày`);
  if (hours > 0) parts.push(`${hours} giờ`);
  if (minutes > 0) parts.push(`${minutes} phút`);
  parts.push(`${seconds} giây`);

  return `Còn ${parts.join(' ')}`;
}

/**
 * Giải mã lỗi từ Smart Contract / MetaMask sang tiếng Việt thân thiện
 */
export function parseContractError(error) {
  if (!error) return 'Đã xảy ra lỗi không xác định.';

  if (error.code === 4001 || error.code === 'ACTION_REJECTED') {
    return 'Bạn đã từ chối xác nhận giao dịch trên ví.';
  }

  const raw = JSON.stringify(error) + ' ' + (error.reason || '') + ' ' + (error.message || '');

  if (raw.includes('InvalidGoal') || raw.includes('0x9b60eb4d')) {
    return 'Lỗi: Mục tiêu huy động (Goal) phải lớn hơn 0.';
  }
  if (raw.includes('InvalidDeadline') || raw.includes('0x769d11e4')) {
    return 'Lỗi: Thời hạn chiến dịch phải lớn hơn 0.';
  }
  if (raw.includes('CampaignNotFound') || raw.includes('0x6ff36e16')) {
    return 'Lỗi: Không tìm thấy chiến dịch này.';
  }
  if (raw.includes('CampaignEnded') || raw.includes('0x553ae054')) {
    return 'Lỗi: Chiến dịch đã kết thúc thời gian gây quỹ.';
  }
  if (raw.includes('CampaignNotEnded') || raw.includes('0xcc761153')) {
    return 'Lỗi: Chiến dịch chưa kết thúc hạn chót.';
  }
  if (raw.includes('GoalNotReached') || raw.includes('0x78c754c9')) {
    return 'Lỗi: Chiến dịch chưa đạt mục tiêu đề ra nên không thể rút tiền.';
  }
  if (raw.includes('GoalAlreadyReached') || raw.includes('0x8cb8251e')) {
    return 'Lỗi: Chiến dịch đã đạt mục tiêu thành công, không thuộc diện hoàn tiền.';
  }
  if (raw.includes('NotCreator') || raw.includes('0x93687c0b')) {
    return 'Lỗi: Chỉ người tạo chiến dịch (Creator) mới có quyền rút tiền.';
  }
  if (raw.includes('AlreadyWithdrawn') || raw.includes('0x6507689f')) {
    return 'Lỗi: Quỹ của chiến dịch này đã được rút trước đó.';
  }
  if (raw.includes('NoContributionToRefund') || raw.includes('0xc696cfea')) {
    return 'Lỗi: Bạn không có số dư đóng góp nào để hoàn tiền (hoặc đã nhận hoàn tiền rồi).';
  }
  if (raw.includes('ZeroContribution') || raw.includes('0xab82a248')) {
    return 'Lỗi: Số tiền ETH đóng góp phải lớn hơn 0.';
  }
  if (raw.includes('TransferFailed') || raw.includes('0x90b8ec18')) {
    return 'Lỗi: Chuyển ETH thất bại.';
  }
  if (raw.includes('ReentrancyGuardReentrantCall') || raw.includes('0x3ee5aeb5')) {
    return 'Lỗi bảo mật: Phát hiện gọi lặp Reentrancy.';
  }

  return error.reason || error.data?.message || error.message || 'Giao dịch thất bại.';
}

