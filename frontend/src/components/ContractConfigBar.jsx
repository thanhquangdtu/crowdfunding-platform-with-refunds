import React, { useState, useEffect } from 'react';
import { Card, Space, Typography, Tag, Button, Input, Alert, Segmented } from 'antd';
import {
  RocketOutlined,
  EditOutlined,
  CheckCircleOutlined,
  ExclamationCircleOutlined
} from '@ant-design/icons';
import { ethers } from 'ethers';

const { Text } = Typography;

export default function ContractConfigBar({
  version,
  versionOptions,
  onSelectVersion,
  canSelectVersion,
  contractAddress,
  isContractValid,
  isLoadingContract,
  onSaveContractAddress,
  onDeployContract,
  isDeploying,
  canDeploy
}) {
  const [inputAddr, setInputAddr] = useState(contractAddress || '');
  const [isEditing, setIsEditing] = useState(!contractAddress);
  const [errorMsg, setErrorMsg] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    setInputAddr(contractAddress || '');
    if (contractAddress && isContractValid) {
      setIsEditing(false);
    }
  }, [contractAddress, isContractValid]);

  const handleSave = async () => {
    if (isSaving) return;
    const trimmed = inputAddr.trim();
    if (!ethers.utils.isAddress(trimmed)) {
      setErrorMsg('Invalid contract address (must start with 0x and be 42 characters long).');
      return;
    }
    setErrorMsg('');
    setIsSaving(true);
    try {
      if (await onSaveContractAddress(trimmed)) setIsEditing(false);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Card size="small" style={{ marginBottom: 16 }}>
      <Space wrap style={{ marginBottom: 12 }}>
        <Text strong>Contract version</Text>
        <Segmented
          aria-label="Contract version"
          options={versionOptions}
          value={version}
          onChange={onSelectVersion}
          disabled={!canSelectVersion || isSaving}
        />
      </Space>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 12
        }}
      >
        <Space wrap size={8} align="center">
          <Text strong>Smart Contract:</Text>
          {contractAddress ? (
            <>
              <Text code copyable={{ text: contractAddress }}>
                {contractAddress}
              </Text>
              {isLoadingContract ? (
                <Tag>Checking connection</Tag>
              ) : isContractValid ? (
                <Tag icon={<CheckCircleOutlined />} color="success">
                  Connected
                </Tag>
              ) : (
                <Tag icon={<ExclamationCircleOutlined />} color="error">
                  Not deployed at this address
                </Tag>
              )}
            </>
          ) : (
            <Tag icon={<ExclamationCircleOutlined />} color="warning">
              Not configured
            </Tag>
          )}
        </Space>

        <Space wrap size={8}>
          {canDeploy && (
            <Button
              type={isContractValid ? 'default' : 'primary'}
              icon={<RocketOutlined />}
              onClick={onDeployContract}
              loading={isDeploying}
              disabled={isLoadingContract}
            >
              {isContractValid ? 'Deploy New Contract' : 'Deploy Contract to Ganache'}
            </Button>
          )}
          {!isEditing && (
            <Button icon={<EditOutlined />} onClick={() => setIsEditing(true)}>
              Change Address
            </Button>
          )}
        </Space>
      </div>

      {isEditing && (
        <div style={{ marginTop: 12 }}>
          <Space.Compact style={{ width: '100%' }}>
            <Input
              placeholder="Paste deployed contract address (0x...)"
              value={inputAddr}
              onChange={(e) => setInputAddr(e.target.value)}
              onPressEnter={handleSave}
            />
            <Button type="primary" onClick={handleSave} loading={isSaving}>
              Save &amp; Connect
            </Button>
            {contractAddress && (
              <Button
                onClick={() => {
                  setInputAddr(contractAddress);
                  setErrorMsg('');
                  setIsEditing(false);
                }}
              >
                Cancel
              </Button>
            )}
          </Space.Compact>
          {errorMsg && (
            <Alert type="error" message={errorMsg} showIcon style={{ marginTop: 8 }} />
          )}
        </div>
      )}
    </Card>
  );
}
