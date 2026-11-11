import React, { useState } from 'react';
import { ethers } from 'ethers';
import { shortenAddress, formatEth, formatTimeRemaining } from '../utils/format';

export default function CampaignCard({
  campaign,
  currentAccount,
  nowSeconds,
  onContribute,
  onWithdraw,
  onClaimRefund,
  busyActionId
}) {
  const [contributeEth, setContributeEth] = useState('0.5');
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

  // Tính % tiến độ
  let progressPercent = 0;
  if (goalBN.gt(0)) {
    progressPercent = fundedBN.mul(10000).div(goalBN).toNumber() / 100;
  }
  const displayPercent = Math.min(progressPercent, 100);

  // Xác định trạng thái chiến dịch theo thời gian thực
  let statusBadge = { text: 'Đang gây quỹ', className: 'status-active' };
  if (withdrawn) {
    statusBadge = { text: 'Đã rút quỹ', className: 'status-withdrawn' };
  } else if (isExpired) {
    if (isGoalMet) {
      statusBadge = { text: 'Thành công - Chờ rút', className: 'status-success' };
    } else {
      statusBadge = { text: 'Thất bại - Hoàn tiền', className: 'status-failed' };
    }
  } else if (isGoalMet) {
    statusBadge = { text: 'Đang chạy (Đã đạt mục tiêu!)', className: 'status-active-met' };
  }

  const isBusy = busyActionId === `campaign-${id}`;

  const handleContributeSubmit = async (e) => {
    e.preventDefault();
    setLocalError('');
    try {
      const val = parseFloat(contributeEth);
      if (isNaN(val) || val <= 0) {
        setLocalError('Số ETH đóng góp phải lớn hơn 0.');
        return;
      }
      const weiAmount = ethers.utils.parseEther(contributeEth.toString());
      await onContribute(id, weiAmount);
    } catch (err) {
      setLocalError(err.message || 'Số ETH không hợp lệ.');
    }
  };

  return (
    <div className={`card campaign-card ${statusBadge.className}-border`}>
      <div className="campaign-card-top">
        <div className="campaign-id-wrap">
          <span className="campaign-id">Chiến dịch #{id}</span>
          {isCreator && <span className="creator-tag">👑 Chiến dịch của bạn</span>}
        </div>
        <span className={`status-pill ${statusBadge.className}`}>
          {statusBadge.text}
        </span>
      </div>

      <div className="campaign-progress-section">
        <div className="progress-stats">
          <div>
            <span className="funded-amount">{formatEth(totalFunded)} ETH</span>
            <span className="goal-amount"> / {formatEth(goal)} ETH mục tiêu</span>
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
          <span className="meta-label">Người tạo (Creator)</span>
          <span className="meta-value" title={creator}>
            {shortenAddress(creator)}
          </span>
        </div>

        <div className="meta-item">
          <span className="meta-label">Thời gian hạn chót</span>
          <span className={`meta-value ${isExpired ? 'text-expired' : 'text-countdown'}`}>
            {formatTimeRemaining(deadline, nowSeconds)}
          </span>
        </div>

        <div className="meta-item meta-full">
          <span className="meta-label">Số tiền bạn đã góp:</span>
          <span className={`meta-value ${hasMyContribution ? 'text-highlight' : ''}`}>
            {formatEth(myContribution)} ETH
          </span>
        </div>
      </div>

      <div className="campaign-actions">
        {/* TRƯỜNG HỢP 1: Chiến dịch chưa hết hạn -> Cho phép góp quỹ */}
        {!isExpired && (
          <form className="contribute-form" onSubmit={handleContributeSubmit}>
            <div className="contribute-input-group">
              <input
                type="number"
                step="any"
                min="0.0001"
                className="input-field"
                placeholder="Số ETH góp..."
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
              {isBusy ? 'Đang gửi...' : '💎 Góp Quỹ'}
            </button>
          </form>
        )}

        {/* TRƯỜNG HỢP 2: Đã hết hạn & Đạt mục tiêu */}
        {isExpired && isGoalMet && (
          <div className="post-deadline-box">
            {withdrawn ? (
              <div className="info-banner banner-withdrawn">
                ✅ Người tạo đã rút toàn bộ <strong>{formatEth(totalFunded)} ETH</strong> về ví thành công.
              </div>
            ) : isCreator ? (
              <button
                type="button"
                className="btn btn-success btn-block"
                onClick={() => onWithdraw(id)}
                disabled={isBusy}
              >
                {isBusy
                  ? 'Đang xử lý rút tiền...'
                  : `💰 Rút Toàn Bộ Quỹ (${formatEth(totalFunded)} ETH)`}
              </button>
            ) : (
              <div className="info-banner banner-success">
                🎉 Chiến dịch đã gây quỹ thành công! Chỉ người tạo ({shortenAddress(creator)}) mới có quyền rút tiền.
              </div>
            )}
          </div>
        )}

        {/* TRƯỜNG HỢP 3: Đã hết hạn & Không đạt mục tiêu (Thất bại -> Hoàn tiền) */}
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
                  ? 'Đang hoàn tiền...'
                  : `🔄 Nhận Hoàn Tiền Về Ví (${formatEth(myContribution)} ETH)`}
              </button>
            ) : (
              <div className="info-banner banner-failed">
                ⚠️ Chiến dịch không đạt mục tiêu khi hết hạn.
                {currentAccount
                  ? ' Bạn không có số dư đóng góp cần hoàn (hoặc đã nhận hoàn tiền).'
                  : ' Hãy kết nối ví để kiểm tra hoàn tiền.'}
              </div>
            )}
          </div>
        )}

        {localError && <div className="form-error">{localError}</div>}
      </div>
    </div>
  );
}

