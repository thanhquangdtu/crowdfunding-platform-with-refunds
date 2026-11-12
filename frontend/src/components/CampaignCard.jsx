import React, { useState } from 'react';
import { ethers } from 'ethers';
import { shortenAddress, formatEth, formatTimeRemaining } from '../utils/format';

export default function CampaignCard({
  campaign,
  currentAccount,
  connectionMode,
  nowSeconds,
  onContribute,
  onWithdraw,
  onClaimRefund,
  onFastForward,
  busyActionId
}) {
  const [contributeEth, setContributeEth] = useState('1');
  const [localError, setLocalError] = useState('');

  const {
    id,
    creator,
    goal,
    deadline,
    totalFunded,
    withdrawn,
    myContribution
  } = campaign;

  const isCreator =
    currentAccount &&
    creator &&
    currentAccount.toLowerCase() === creator.toLowerCase();

  const isExpired = Number(nowSeconds) >= Number(deadline);
  const goalBN = ethers.BigNumber.from(goal);
  const fundedBN = ethers.BigNumber.from(totalFunded);
  const myContribBN = ethers.BigNumber.from(myContribution || '0');
  const isGoalMet = fundedBN.gte(goalBN);
  const hasMyContribution = myContribBN.gt(0);

  // Calculate progress percentage
  let progressPercent = 0;
  if (goalBN.gt(0)) {
    progressPercent = fundedBN.mul(10000).div(goalBN).toNumber() / 100;
  }
  const displayPercent = Math.min(progressPercent, 100);

  // Real-time campaign status badge
  let statusBadge = { text: 'Active', className: 'status-active' };
  if (withdrawn) {
    statusBadge = { text: 'Withdrawn', className: 'status-withdrawn' };
  } else if (isExpired) {
    if (isGoalMet) {
      statusBadge = { text: 'Successful - Ready to Withdraw', className: 'status-success' };
    } else {
      statusBadge = { text: 'Failed - Refunds Open', className: 'status-failed' };
    }
  } else if (isGoalMet) {
    statusBadge = { text: 'Active (Goal Reached!)', className: 'status-active-met' };
  }

  const isBusy = busyActionId === `campaign-${id}`;

  const handleContributeSubmit = async (e) => {
    e.preventDefault();
    setLocalError('');
    try {
      const val = parseFloat(contributeEth);
      if (isNaN(val) || val <= 0) {
        setLocalError('Contribution amount must be greater than 0 ETH.');
        return;
      }
      const weiAmount = ethers.utils.parseEther(contributeEth.toString());
      await onContribute(id, weiAmount);
    } catch (err) {
      setLocalError(err.message || 'Invalid ETH amount.');
    }
  };

  return (
    <div className={`card campaign-card ${statusBadge.className}-border`}>
      <div className="campaign-card-top">
        <div className="campaign-id-wrap">
          <span className="campaign-id">Campaign #{id}</span>
          {isCreator && <span className="creator-tag">👑 Your Campaign</span>}
        </div>
        <span className={`status-pill ${statusBadge.className}`}>
          {statusBadge.text}
        </span>
      </div>

      <div className="campaign-progress-section">
        <div className="progress-stats">
          <div>
            <span className="funded-amount">{formatEth(totalFunded)} ETH</span>
            <span className="goal-amount"> / {formatEth(goal)} ETH goal</span>
          </div>
          <span className="progress-percentage">{progressPercent.toFixed(1)}%</span>
        </div>

        <div className="progress-track">
          <div
            className={`progress-fill ${isGoalMet ? 'fill-success' : ''}`}
            style={{ width: `${displayPercent}%` }}
          />
        </div>
      </div>

      <div className="campaign-meta-grid">
        <div className="meta-item">
          <span className="meta-label">Creator</span>
          <span className="meta-value" title={creator}>
            {shortenAddress(creator)}
          </span>
        </div>

        <div className="meta-item">
          <span className="meta-label">Time Remaining</span>
          <span className={`meta-value ${isExpired ? 'text-expired' : 'text-countdown'}`}>
            {formatTimeRemaining(deadline, nowSeconds)}
          </span>
        </div>

        <div className="meta-item meta-full">
          <span className="meta-label">Your Contribution:</span>
          <span className={`meta-value ${hasMyContribution ? 'text-highlight' : ''}`}>
            {formatEth(myContribution)} ETH
          </span>
        </div>
      </div>

      <div className="campaign-actions">
        {/* CASE 1: Campaign is still active -> Allow contributions */}
        {!isExpired && (
          <>
            <form className="contribute-form" onSubmit={handleContributeSubmit}>
              <div className="contribute-input-group">
                <input
                  type="number"
                  step="any"
                  min="0.0001"
                  className="input-field"
                  placeholder="ETH amount..."
                  value={contributeEth}
                  onChange={(e) => setContributeEth(e.target.value)}
                  disabled={isBusy}
                  required
                />
                <span className="unit-suffix">ETH</span>
              </div>
              <button
                type="submit"
                className="btn btn-primary"
                disabled={isBusy || !currentAccount}
              >
                {isBusy ? 'Sending...' : '💎 Contribute'}
              </button>
            </form>

            {onFastForward && (
              <button
                type="button"
                className="btn btn-outline btn-sm btn-block"
                style={{ marginTop: '8px' }}
                onClick={() => onFastForward(id, deadline)}
                disabled={isBusy}
              >
                ⏩ Fast-Forward Deadline Now (Advance Ganache Time for Demo)
              </button>
            )}
          </>
        )}

        {/* CASE 2: Expired & Goal Met -> Creator Withdrawal */}
        {isExpired && isGoalMet && (
          <div className="post-deadline-box">
            {withdrawn ? (
              <div className="info-banner banner-withdrawn">
                ✅ Creator ({shortenAddress(creator)}) has successfully withdrawn{' '}
                <strong>{formatEth(totalFunded)} ETH</strong>.
              </div>
            ) : isCreator || connectionMode === 'ganache' ? (
              <button
                type="button"
                className="btn btn-success btn-block"
                onClick={() => onWithdraw(id)}
                disabled={isBusy}
              >
                {isBusy
                  ? 'Withdrawing funds...'
                  : isCreator
                  ? `💰 Withdraw All Funds (${formatEth(totalFunded)} ETH)`
                  : `💰 Switch to Creator (${shortenAddress(creator)}) & Withdraw ${formatEth(totalFunded)} ETH`}
              </button>
            ) : (
              <div className="info-banner banner-success">
                🎉 Campaign succeeded! Switch to the Creator wallet ({shortenAddress(creator)}) to withdraw funds.
              </div>
            )}
          </div>
        )}

        {/* CASE 3: Expired & Goal Not Met -> Backer Refund */}
        {isExpired && !isGoalMet && (
          <div className="post-deadline-box">
            {hasMyContribution ? (
              <button
                type="button"
                className="btn btn-warning btn-block"
                onClick={() => onClaimRefund(id)}
                disabled={isBusy}
              >
                {isBusy
                  ? 'Claiming refund...'
                  : `🔄 Claim Refund (${formatEth(myContribution)} ETH)`}
              </button>
            ) : (
              <div className="info-banner banner-failed">
                ⚠️ Campaign did not reach its goal by the deadline.
                {currentAccount
                  ? ' The selected wallet has no refundable balance (switch to a Backer wallet that contributed, or refund was already claimed).'
                  : ' Connect your wallet to check for refunds.'}
              </div>
            )}
          </div>
        )}

        {localError && <div className="form-error">{localError}</div>}
      </div>
    </div>
  );
}
