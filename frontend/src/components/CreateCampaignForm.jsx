import React, { useState } from 'react';
import { ethers } from 'ethers';

export default function CreateCampaignForm({ onCreateCampaign, isSubmitting, disabled }) {
  const [goalEth, setGoalEth] = useState('1');
  const [durationVal, setDurationVal] = useState('30');
  const [durationUnit, setDurationUnit] = useState('1'); // 1=giây, 60=phút, 3600=giờ, 86400=ngày
  const [localError, setLocalError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLocalError('');

    try {
      const parsedGoal = parseFloat(goalEth);
      if (isNaN(parsedGoal) || parsedGoal <= 0) {
        setLocalError('Mục tiêu huy động (ETH) phải lớn hơn 0.');
        return;
      }

      const parsedDuration = parseInt(durationVal, 10);
      if (isNaN(parsedDuration) || parsedDuration <= 0) {
        setLocalError('Thời gian hạn chót phải là số nguyên lớn hơn 0.');
        return;
      }

      const goalWei = ethers.utils.parseEther(goalEth.toString());
      const durationInSeconds = parsedDuration * parseInt(durationUnit, 10);

      await onCreateCampaign(goalWei, durationInSeconds);
    } catch (err) {
      setLocalError(err.message || 'Dữ liệu nhập không hợp lệ.');
    }
  };

  return (
    <section className="card create-campaign-card">
      <div className="card-header">
        <h2>🚀 Mở Chiến Dịch Gây Quỹ Mới</h2>
        <p className="card-desc">
          Thiết lập mục tiêu ETH và thời hạn. Nếu hết hạn đạt mục tiêu, bạn được rút toàn bộ quỹ; nếu không đạt, người góp được hoàn tiền 100%.
        </p>
      </div>

      <form className="create-form" onSubmit={handleSubmit}>
        <div className="form-row">
          <div className="form-group">
            <label htmlFor="goalEth">Mục tiêu huy động (ETH)</label>
            <input
              id="goalEth"
              type="number"
              step="any"
              min="0.0001"
              className="input-field"
              placeholder="VD: 2.5"
              value={goalEth}
              onChange={(e) => setGoalEth(e.target.value)}
              disabled={disabled || isSubmitting}
              required
            />
          </div>

          <div className="form-group">
            <label htmlFor="durationVal">Thời hạn chiến dịch</label>
            <div className="input-with-select">
              <input
                id="durationVal"
                type="number"
                min="1"
                className="input-field"
                placeholder="VD: 30"
                value={durationVal}
                onChange={(e) => setDurationVal(e.target.value)}
                disabled={disabled || isSubmitting}
                required
              />
              <select
                className="select-field"
                value={durationUnit}
                onChange={(e) => setDurationUnit(e.target.value)}
                disabled={disabled || isSubmitting}
              >
                <option value="1">Giây (Test nhanh)</option>
                <option value="60">Phút</option>
                <option value="3600">Giờ</option>
                <option value="86400">Ngày</option>
              </select>
            </div>
          </div>

          <div className="form-group form-submit-group">
            <button
              type="submit"
              className="btn btn-primary btn-block"
              disabled={disabled || isSubmitting}
            >
              {isSubmitting ? 'Đang tạo trên Blockchain...' : '+ Tạo Chiến Dịch'}
            </button>
          </div>
        </div>

        <div className="quick-presets">
          <span>Chọn nhanh để Demo:</span>
          <button
            type="button"
            className="btn-preset"
            onClick={() => {
              setGoalEth('1');
              setDurationVal('30');
              setDurationUnit('1');
            }}
          >
            Mục tiêu 1 ETH - 30 giây (Test Thành công)
          </button>
          <button
            type="button"
            className="btn-preset"
            onClick={() => {
              setGoalEth('10');
              setDurationVal('30');
              setDurationUnit('1');
            }}
          >
            Mục tiêu 10 ETH - 30 giây (Test Hoàn tiền)
          </button>
        </div>

        {localError && <div className="form-error">{localError}</div>}
      </form>
    </section>
  );
}

