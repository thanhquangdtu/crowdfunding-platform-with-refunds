import React, { useState } from 'react';
import { Card, Form, InputNumber, Select, Button, Space, Typography, Row, Col, Alert } from 'antd';
import { PlusOutlined } from '@ant-design/icons';
import { ethers } from 'ethers';

const { Text } = Typography;

export default function CreateCampaignForm({ onCreateCampaign, isSubmitting, disabled }) {
  const [goalEth, setGoalEth] = useState(1);
  const [durationVal, setDurationVal] = useState(5);
  const [durationUnit, setDurationUnit] = useState('60'); // 1=sec, 60=min, 3600=hour, 86400=day
  const [localError, setLocalError] = useState('');

  const handleSubmit = async () => {
    setLocalError('');
    try {
      if (!goalEth || Number(goalEth) <= 0) {
        setLocalError('Funding goal (ETH) must be greater than 0.');
        return;
      }
      if (!durationVal || parseInt(durationVal, 10) <= 0) {
        setLocalError('Campaign duration must be a positive integer.');
        return;
      }

      const goalWei = ethers.utils.parseEther(goalEth.toString());
      const durationInSeconds = parseInt(durationVal, 10) * parseInt(durationUnit, 10);
      await onCreateCampaign(goalWei, durationInSeconds);
    } catch (err) {
      setLocalError(err.message || 'Invalid input values.');
    }
  };

  return (
    <Card
      title="Create New Campaign"
      extra={
        <Space size={8} wrap>
          <Text type="secondary" style={{ fontSize: 12 }}>
            Quick presets:
          </Text>
          <Button
            size="small"
            onClick={() => {
              setGoalEth(1);
              setDurationVal(30);
              setDurationUnit('1');
            }}
          >
            1 ETH / 30s (Success Test)
          </Button>
          <Button
            size="small"
            onClick={() => {
              setGoalEth(10);
              setDurationVal(30);
              setDurationUnit('1');
            }}
          >
            10 ETH / 30s (Refund Test)
          </Button>
        </Space>
      }
      style={{ marginBottom: 20 }}
    >
      <Form layout="vertical" onFinish={handleSubmit}>
        <Row gutter={16} align="bottom">
          <Col xs={24} sm={8}>
            <Form.Item label="Funding Goal (ETH)" style={{ marginBottom: 8 }}>
              <InputNumber
                style={{ width: '100%' }}
                min={0.0001}
                step={0.5}
                value={goalEth}
                onChange={(val) => setGoalEth(val)}
                disabled={disabled || isSubmitting}
                placeholder="e.g. 1.0"
                addonAfter="ETH"
              />
            </Form.Item>
          </Col>

          <Col xs={24} sm={10}>
            <Form.Item label="Duration" style={{ marginBottom: 8 }}>
              <Space.Compact style={{ width: '100%' }}>
                <InputNumber
                  style={{ width: '55%' }}
                  min={1}
                  precision={0}
                  value={durationVal}
                  onChange={(val) => setDurationVal(val)}
                  disabled={disabled || isSubmitting}
                  placeholder="e.g. 5"
                />
                <Select
                  style={{ width: '45%' }}
                  value={durationUnit}
                  onChange={(val) => setDurationUnit(val)}
                  disabled={disabled || isSubmitting}
                  options={[
                    { value: '1', label: 'Seconds' },
                    { value: '60', label: 'Minutes' },
                    { value: '3600', label: 'Hours' },
                    { value: '86400', label: 'Days' }
                  ]}
                />
              </Space.Compact>
            </Form.Item>
          </Col>

          <Col xs={24} sm={6}>
            <Form.Item style={{ marginBottom: 8 }}>
              <Button
                type="primary"
                htmlType="submit"
                icon={<PlusOutlined />}
                loading={isSubmitting}
                disabled={disabled}
                block
              >
                Create Campaign
              </Button>
            </Form.Item>
          </Col>
        </Row>

        {localError && (
          <Alert type="error" message={localError} showIcon style={{ marginTop: 8 }} />
        )}
      </Form>
    </Card>
  );
}
