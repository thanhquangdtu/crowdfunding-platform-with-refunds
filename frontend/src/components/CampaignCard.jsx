import React, { useState } from 'react';
import {
  Card,
  Tag,
  Progress,
  Descriptions,
  InputNumber,
  Button,
  Space,
  Alert,
  Typography,
  Divider
} from 'antd';
import {
  DollarOutlined,
  RollbackOutlined,
  FastForwardOutlined,
  CheckCircleOutlined,
  ClockCircleOutlined,
  CloseCircleOutlined,
  UserOutlined
} from '@ant-design/icons';
import { ethers } from 'ethers';
import { shortenAddress, formatEth, formatTimeRemaining } from '../utils/format';

const { Text } = Typography;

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
  const [contributeEth, setContributeEth] = useState(1);
  const [localError, setLocalError] = useState('');

  const { id, creator, goal, deadline, totalFunded, withdrawn, myContribution } = campaign;

  const isCreator =
    currentAccount && creator && currentAccount.toLowerCase() === creator.toLowerCase();

  const isExpired = Number(nowSeconds) >= Number(deadline);
  const goalBN = ethers.BigNumber.from(goal);
  const fundedBN = ethers.BigNumber.from(totalFunded);
  const myContribBN = ethers.BigNumber.from(myContribution || '0');
  const isGoalMet = fundedBN.gte(goalBN);
  const hasMyContribution = myContribBN.gt(0);

  let progressPercent = 0;
  if (goalBN.gt(0)) {
    progressPercent = fundedBN.mul(10000).div(goalBN).toNumber() / 100;
  }
  const displayPercent = Math.min(Number(progressPercent.toFixed(1)), 100);

  // Status tag configuration
  let statusTag = { text: 'Active', color: 'processing', icon: <ClockCircleOutlined /> };
  let progressStatus = 'active';

  if (withdrawn) {
    statusTag = { text: 'Withdrawn', color: 'default', icon: <CheckCircleOutlined /> };
    progressStatus = 'success';
  } else if (isExpired) {
    if (isGoalMet) {
      statusTag = { text: 'Successful', color: 'success', icon: <CheckCircleOutlined /> };
      progressStatus = 'success';
    } else {
      statusTag = { text: 'Failed (Refundable)', color: 'error', icon: <CloseCircleOutlined /> };
      progressStatus = 'exception';
    }
  } else if (isGoalMet) {
    statusTag = { text: 'Active (Goal Met)', color: 'cyan', icon: <CheckCircleOutlined /> };
    progressStatus = 'success';
  }

  const isBusy = busyActionId === `campaign-${id}`;

  const handleContributeSubmit = async () => {
    setLocalError('');
    try {
      if (!contributeEth || Number(contributeEth) <= 0) {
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
    <Card
      title={
        <Space size={8}>
          <span>Campaign #{id}</span>
          {isCreator && (
            <Tag icon={<UserOutlined />} color="blue">
              Creator
            </Tag>
          )}
        </Space>
      }
      extra={
        <Tag icon={statusTag.icon} color={statusTag.color} style={{ margin: 0 }}>
          {statusTag.text}
        </Tag>
      }
      style={{ height: '100%', display: 'flex', flexDirection: 'column' }}
      styles={{ body: { flex: 1, display: 'flex', flexDirection: 'column' } }}
    >
      <div style={{ marginBottom: 14 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
          <Text strong style={{ fontSize: 16 }}>
            {formatEth(totalFunded)} ETH
          </Text>
          <Text type="secondary">Goal: {formatEth(goal)} ETH</Text>
        </div>
        <Progress percent={displayPercent} status={progressStatus} />
      </div>

      <Descriptions column={2} size="small" bordered style={{ marginBottom: 16 }}>
        <Descriptions.Item label="Creator">
          <Text copyable={{ text: creator }} style={{ fontFamily: 'monospace', fontSize: 12 }}>
            {shortenAddress(creator)}
          </Text>
        </Descriptions.Item>
        <Descriptions.Item label="Time Left">
          <Text type={isExpired ? 'danger' : undefined} strong={!isExpired}>
            {formatTimeRemaining(deadline, nowSeconds)}
          </Text>
        </Descriptions.Item>
        <Descriptions.Item label="Your Contribution" span={2}>
          <Text strong={hasMyContribution} style={{ color: hasMyContribution ? '#1677ff' : undefined }}>
            {formatEth(myContribution)} ETH
          </Text>
        </Descriptions.Item>
      </Descriptions>

      <Divider style={{ margin: 'auto 0 12px 0' }} />

      {/* CASE 1: Active campaign -> Contribute */}
      {!isExpired && (
        <Space direction="vertical" style={{ width: '100%' }} size={8}>
          <Space.Compact style={{ width: '100%' }}>
            <InputNumber
              style={{ width: '100%' }}
              min={0.0001}
              step={0.5}
              value={contributeEth}
              onChange={(val) => setContributeEth(val)}
              disabled={isBusy}
              addonAfter="ETH"
              placeholder="Amount"
            />
            <Button
              type="primary"
              onClick={handleContributeSubmit}
              loading={isBusy}
              disabled={!currentAccount}
            >
              Contribute
            </Button>
          </Space.Compact>

          {onFastForward && (
            <Button
              size="small"
              type="dashed"
              icon={<FastForwardOutlined />}
              onClick={() => onFastForward(id, deadline)}
              disabled={isBusy}
              block
            >
              Fast-Forward Deadline (Demo)
            </Button>
          )}
        </Space>
      )}

      {/* CASE 2: Expired & Goal Met -> Withdraw */}
      {isExpired && isGoalMet && (
        <div>
          {withdrawn ? (
            <Alert
              type="success"
              showIcon
              message={`Creator (${shortenAddress(creator)}) withdrew ${formatEth(totalFunded)} ETH.`}
            />
          ) : isCreator || connectionMode === 'ganache' ? (
            <Button
              type="primary"
              style={{ backgroundColor: '#52c41a', borderColor: '#52c41a' }}
              icon={<DollarOutlined />}
              onClick={() => onWithdraw(id)}
              loading={isBusy}
              block
            >
              {isCreator
                ? `Withdraw All Funds (${formatEth(totalFunded)} ETH)`
                : `Switch to Creator (${shortenAddress(creator)}) & Withdraw`}
            </Button>
          ) : (
            <Alert
              type="info"
              showIcon
              message={`Goal reached! Only creator (${shortenAddress(creator)}) can withdraw funds.`}
            />
          )}
        </div>
      )}

      {/* CASE 3: Expired & Goal Not Met -> Claim Refund */}
      {isExpired && !isGoalMet && (
        <div>
          {hasMyContribution ? (
            <Button
              type="primary"
              danger
              icon={<RollbackOutlined />}
              onClick={() => onClaimRefund(id)}
              loading={isBusy}
              block
            >
              Claim Refund ({formatEth(myContribution)} ETH)
            </Button>
          ) : (
            <Alert
              type="warning"
              showIcon
              message="Campaign failed. Selected wallet has no refundable balance."
            />
          )}
        </div>
      )}

      {localError && (
        <Alert type="error" message={localError} showIcon style={{ marginTop: 8 }} />
      )}
    </Card>
  );
}
