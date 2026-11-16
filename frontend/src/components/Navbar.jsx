import React from 'react';
import { Layout, Typography, Space, Button, Select, Tag, Tooltip } from 'antd';
import {
  WalletOutlined,
  ReloadOutlined,
  ApiOutlined,
  SwapOutlined,
  CheckCircleOutlined,
  WarningOutlined
} from '@ant-design/icons';
import { shortenAddress } from '../utils/format';

const { Header } = Layout;
const { Title, Text } = Typography;

export default function Navbar({
  account,
  balance,
  chainId,
  connectionMode,
  ganacheAccounts,
  onConnectMetaMask,
  onConnectGanacheDirect,
  onSelectGanacheAccount,
  onSwitchNetwork,
  onRefresh
}) {
  const isGanacheChain = chainId === 1337 || chainId === 5777;

  return (
    <Header className="app-header">
      <Space align="center" size={12}>
        <WalletOutlined style={{ fontSize: 22, color: '#1677ff' }} />
        <div>
          <Title level={4} style={{ margin: 0, lineHeight: 1.2 }}>
            Crowdfund DApp
          </Title>
          <Text type="secondary" style={{ fontSize: 12 }}>
            Decentralized Crowdfunding &amp; Refunds
          </Text>
        </div>
      </Space>

      <Space wrap size={10} align="center">
        {chainId && (
          <Tag
            icon={isGanacheChain ? <CheckCircleOutlined /> : <WarningOutlined />}
            color={isGanacheChain ? 'success' : 'warning'}
            style={{ margin: 0, padding: '4px 10px', fontSize: 13 }}
          >
            {isGanacheChain ? `Ganache (Chain ${chainId})` : `Wrong Network (${chainId})`}
            {!isGanacheChain && connectionMode === 'metamask' && (
              <Button
                type="link"
                size="small"
                onClick={onSwitchNetwork}
                style={{ padding: '0 0 0 6px', height: 'auto' }}
              >
                Switch
              </Button>
            )}
          </Tag>
        )}

        {connectionMode === 'ganache' && ganacheAccounts.length > 0 && (
          <Space size={6}>
            <Text type="secondary" style={{ fontSize: 13 }}>
              Wallet:
            </Text>
            <Select
              value={account || undefined}
              onChange={onSelectGanacheAccount}
              style={{ width: 200 }}
              options={ganacheAccounts.map((addr, idx) => ({
                value: addr,
                label: `Account #${idx} (${shortenAddress(addr)})`
              }))}
            />
          </Space>
        )}

        {account ? (
          <Space size={8} align="center">
            <Tag color="blue" style={{ margin: 0, padding: '4px 10px', fontSize: 13, fontWeight: 500 }}>
              {Number(balance).toFixed(4)} ETH
            </Tag>

            <Tooltip title={account}>
              <Tag style={{ margin: 0, padding: '4px 10px', fontSize: 13, fontFamily: 'monospace' }}>
                {connectionMode === 'metamask' ? 'MetaMask: ' : ''}
                {shortenAddress(account)}
              </Tag>
            </Tooltip>

            <Tooltip title="Refresh blockchain data">
              <Button icon={<ReloadOutlined />} onClick={onRefresh} />
            </Tooltip>
          </Space>
        ) : (
          <Space size={8}>
            <Button type="primary" icon={<WalletOutlined />} onClick={onConnectMetaMask}>
              Connect MetaMask
            </Button>
            <Button icon={<ApiOutlined />} onClick={onConnectGanacheDirect}>
              Connect Ganache (7545)
            </Button>
          </Space>
        )}

        {account && (
          <Button
            type="default"
            size="small"
            icon={<SwapOutlined />}
            onClick={connectionMode === 'metamask' ? onConnectGanacheDirect : onConnectMetaMask}
          >
            {connectionMode === 'metamask' ? 'Use Ganache RPC' : 'Use MetaMask'}
          </Button>
        )}
      </Space>
    </Header>
  );
}
