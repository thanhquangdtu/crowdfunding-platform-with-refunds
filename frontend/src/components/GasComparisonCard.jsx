import React from 'react';
import { Card, Tag, Typography } from 'antd';
import { shortenAddress } from '../utils/format';

const { Text } = Typography;
const formatGas = new Intl.NumberFormat('en-US');

const demoTransactions = [
  {
    operation: 'Contribute 1 ETH',
    v1: { gas: 58306, hash: '0xd157a19bffd8b5d7503edc526368a9c313785d32e04d3a3525caa5c5b5ee86da' },
    v2: { gas: 57545, hash: '0xe3cb3063af190800c332578c53c667e95d3d9273ecd5db9ed2cb17b101ea343e' }
  },
  {
    operation: 'Withdraw 3 ETH',
    v1: { gas: 68142, hash: '0x80a29bb746b93b13c8187e1c0b1d7011e2c66971fd4da715f8a57aa10a102588' },
    v2: { gas: 65893, hash: '0x7dfd14f93206ec8b8d5e14cf02ceb83b6f384cee7ca64178cad4a4daba5840a9' }
  }
];

function renderTransaction({ gas, hash }) {
  return (
    <>
      <Text strong>{formatGas.format(gas)}</Text>
      <br />
      <Text code copyable={{ text: hash }}>{shortenAddress(hash)}</Text>
    </>
  );
}

export default function GasComparisonCard() {
  return (
    <Card title="V1 vs V2 Gas Comparison" style={{ marginTop: 20 }}>
      <Text type="secondary">
        Recorded gas usage from the Ganache demo. Copy a transaction hash to find its receipt in Ganache.
      </Text>
      <div className="gas-comparison-scroll" tabIndex={0} role="region" aria-label="Gas comparison">
        <table className="gas-comparison-table">
          <thead>
            <tr>
              <th scope="col">Operation</th>
              <th scope="col">V1 Unoptimized</th>
              <th scope="col">V2 Optimized</th>
              <th scope="col">Gas saved</th>
            </tr>
          </thead>
          <tbody>
            {demoTransactions.map(({ operation, v1, v2 }) => {
              const saved = v1.gas - v2.gas;
              const percentSaved = (100 * saved / v1.gas).toFixed(2);
              return (
                <tr key={operation}>
                  <th scope="row">{operation}</th>
                  <td>{renderTransaction(v1)}</td>
                  <td>{renderTransaction(v2)}</td>
                  <td><Tag color="success">{formatGas.format(saved)} ({percentSaved}%)</Tag></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
