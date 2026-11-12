import React, { useState } from 'react';
import { ethers } from 'ethers';

export default function CreateCampaignForm({ onCreateCampaign, isSubmitting, disabled }) {
  const [goalEth, setGoalEth] = useState('1');
  const [durationVal, setDurationVal] = useState('30');
  const [durationUnit, setDurationUnit] = useState('1'); // 1=seconds, 60=minutes, 3600=hours, 86400=days
  const [localError, setLocalError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLocalError('');

    try {
      const parsedGoal = parseFloat(goalEth);
      if (isNaN(parsedGoal) || parsedGoal <= 0) {
        setLocalError('Funding goal (ETH) must be greater than 0.');
        return;
      }

      const parsedDuration = parseInt(durationVal, 10);
      if (isNaN(parsedDuration) || parsedDuration <= 0) {
        setLocalError('Campaign duration must be a positive integer.');
        return;
      }

      const goalWei = ethers.utils.parseEther(goalEth.toString());
      const durationInSeconds = parsedDuration * parseInt(durationUnit, 10);

      await onCreateCampaign(goalWei, durationInSeconds);
    } catch (err) {
      setLocalError(err.message || 'Invalid input values.');
    }
  };

  return (
    <section className="card create-campaign-card">
      <div className="card-header">
        <h2>🚀 Create New Crowdfunding Campaign</h2>
        <p className="card-desc">
          Set an ETH funding goal and duration. If the goal is met by the deadline, the creator can withdraw all funds; otherwise, backers can claim a 100% refund.
        </p>
      </div>

      <form className="create-form" onSubmit={handleSubmit}>
        <div className="form-row">
          <div className="form-group">
            <label htmlFor="goalEth">Funding Goal (ETH)</label>
            <input
              id="goalEth"
              type="number"
              step="any"
              min="0.0001"
              className="input-field"
              placeholder="e.g. 2.5"
              value={goalEth}
              onChange={(e) => setGoalEth(e.target.value)}
              disabled={disabled || isSubmitting}
              required
            />
          </div>

          <div className="form-group">
            <label htmlFor="durationVal">Campaign Duration</label>
            <div className="input-with-select">
              <input
                id="durationVal"
                type="number"
                min="1"
                className="input-field"
                placeholder="e.g. 30"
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
                <option value="1">Seconds (Quick Demo)</option>
                <option value="60">Minutes</option>
                <option value="3600">Hours</option>
                <option value="86400">Days</option>
              </select>
            </div>
          </div>

          <div className="form-group form-submit-group">
            <button
              type="submit"
              className="btn btn-primary btn-block"
              disabled={disabled || isSubmitting}
            >
              {isSubmitting ? 'Creating on Blockchain...' : '+ Create Campaign'}
            </button>
          </div>
        </div>

        <div className="quick-presets">
          <span>Quick Demo Presets:</span>
          <button
            type="button"
            className="btn-preset"
            onClick={() => {
              setGoalEth('1');
              setDurationVal('30');
              setDurationUnit('1');
            }}
          >
            Goal 1 ETH - 30s (Test Successful Withdraw)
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
            Goal 10 ETH - 30s (Test Failed Refund)
          </button>
        </div>

        {localError && <div className="form-error">{localError}</div>}
      </form>
    </section>
  );
}
