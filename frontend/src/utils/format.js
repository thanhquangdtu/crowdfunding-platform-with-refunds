import { ethers } from 'ethers';

/**
 * Shortens an Ethereum address: 0x1234...5678
 */
export function shortenAddress(address) {
  if (!address) return '';
  return `${address.slice(0, 6)}...${address.slice(-4)}`;
}

/**
 * Formats Wei into a clean ETH string
 */
export function formatEth(weiValue) {
  if (!weiValue) return '0';
  try {
    const eth = ethers.utils.formatEther(weiValue);
    const num = parseFloat(eth);
    if (num === 0) return '0';
    return num.toLocaleString('en-US', { maximumFractionDigits: 6 });
  } catch {
    return '0';
  }
}

/**
 * Formats remaining time until deadline (Countdown)
 */
export function formatTimeRemaining(deadlineTimestamp, nowSeconds) {
  const diff = Number(deadlineTimestamp) - Number(nowSeconds);
  if (diff <= 0) {
    return 'Ended';
  }

  const days = Math.floor(diff / 86400);
  const hours = Math.floor((diff % 86400) / 3600);
  const minutes = Math.floor((diff % 3600) / 60);
  const seconds = Math.floor(diff % 60);

  const parts = [];
  if (days > 0) parts.push(`${days}d`);
  if (hours > 0) parts.push(`${hours}h`);
  if (minutes > 0) parts.push(`${minutes}m`);
  parts.push(`${seconds}s`);

  return `${parts.join(' ')} left`;
}

/**
 * Decodes Smart Contract Custom Errors / MetaMask errors into user-friendly English messages
 */
export function parseContractError(error) {
  if (!error) return 'An unknown error occurred.';

  if (error.code === 4001 || error.code === 'ACTION_REJECTED') {
    return 'Transaction was rejected in your wallet.';
  }

  const raw = JSON.stringify(error) + ' ' + (error.reason || '') + ' ' + (error.message || '');

  if (raw.includes('InvalidGoal') || raw.includes('0x9b60eb4d')) {
    return 'Error: Funding goal must be greater than 0.';
  }
  if (raw.includes('InvalidDeadline') || raw.includes('0x769d11e4')) {
    return 'Error: Campaign duration must be greater than 0.';
  }
  if (raw.includes('CampaignNotFound') || raw.includes('0x6ff36e16')) {
    return 'Error: Campaign does not exist.';
  }
  if (raw.includes('CampaignEnded') || raw.includes('0x553ae054')) {
    return 'Error: Campaign has already ended.';
  }
  if (raw.includes('CampaignNotEnded') || raw.includes('0xcc761153')) {
    return 'Error: Campaign has not reached its deadline yet.';
  }
  if (raw.includes('GoalNotReached') || raw.includes('0x78c754c9')) {
    return 'Error: Funding goal has not been reached; cannot withdraw.';
  }
  if (raw.includes('GoalAlreadyReached') || raw.includes('0x8cb8251e')) {
    return 'Error: Campaign reached its goal; refunds are not applicable.';
  }
  if (raw.includes('NotCreator') || raw.includes('0x93687c0b')) {
    return 'Error: Only the campaign creator is allowed to withdraw funds.';
  }
  if (raw.includes('AlreadyWithdrawn') || raw.includes('0x6507689f')) {
    return 'Error: Campaign funds have already been withdrawn.';
  }
  if (raw.includes('NoContributionToRefund') || raw.includes('0xc696cfea')) {
    return 'Error: You have no contributed balance to refund (or you already claimed your refund).';
  }
  if (raw.includes('ZeroContribution') || raw.includes('0xab82a248')) {
    return 'Error: Contribution amount must be greater than 0 ETH.';
  }
  if (raw.includes('TransferFailed') || raw.includes('0x90b8ec18')) {
    return 'Error: ETH transfer failed.';
  }
  if (raw.includes('ReentrancyGuardReentrantCall') || raw.includes('0x3ee5aeb5')) {
    return 'Security Error: Reentrant call detected and blocked.';
  }

  return error.reason || error.data?.message || error.message || 'Transaction failed.';
}
