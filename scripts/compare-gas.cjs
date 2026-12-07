const fs = require('fs');
const path = require('path');
const { ethers } = require('../frontend/node_modules/ethers');

// Load solc from local npm-cache if not in project node_modules
let solc;
try {
  solc = require('solc');
} catch {
  const cachedSolc =
    'C:\\Users\\THANH QUANG\\AppData\\Local\\npm-cache\\_npx\\cd7d3ad854976e28\\node_modules\\solc';
  solc = require(cachedSolc);
}

const GANACHE_RPC_URL = process.env.GANACHE_RPC_URL || 'http://127.0.0.1:7545';

function compileContract(filePath, contractName, optimizerEnabled) {
  const source = fs.readFileSync(filePath, 'utf8');
  const input = {
    language: 'Solidity',
    sources: { [`${contractName}.sol`]: { content: source } },
    settings: {
      evmVersion: 'paris',
      optimizer: { enabled: optimizerEnabled, runs: 200 },
      outputSelection: {
        '*': { '*': ['abi', 'evm.bytecode.object'] }
      }
    }
  };
  const output = JSON.parse(solc.compile(JSON.stringify(input)));
  if (output.errors) {
    const fatal = output.errors.filter((e) => e.severity === 'error');
    if (fatal.length) throw new Error(JSON.stringify(fatal, null, 2));
  }
  const c = output.contracts[`${contractName}.sol`][contractName];
  return {
    abi: c.abi,
    bytecode: '0x' + c.evm.bytecode.object,
    bytecodeBytes: c.evm.bytecode.object.length / 2
  };
}

async function runOnGanache(provider, creator, backer, compiled) {
  const factory = new ethers.ContractFactory(compiled.abi, compiled.bytecode, creator);
  const contract = await factory.deploy({ gasLimit: 3000000 });
  const deployReceipt = await contract.deployTransaction.wait();

  // 1. createCampaign #0 (goal 1 ETH, duration 60s)
  const txCreate0 = await contract
    .connect(creator)
    .createCampaign(ethers.utils.parseEther('1'), 60, { gasLimit: 300000 });
  const rCreate0 = await txCreate0.wait();

  // 2. contribute #0 (1st time, 0.5 ETH)
  const txContrib1 = await contract
    .connect(backer)
    .contribute(0, { value: ethers.utils.parseEther('0.5'), gasLimit: 300000 });
  const rContrib1 = await txContrib1.wait();

  // 3. contribute #0 (2nd time, 0.5 ETH)
  const txContrib2 = await contract
    .connect(backer)
    .contribute(0, { value: ethers.utils.parseEther('0.5'), gasLimit: 300000 });
  const rContrib2 = await txContrib2.wait();

  // Fast-forward Ganache time past deadline
  await provider.send('evm_increaseTime', [70]);
  await provider.send('evm_mine', []);

  // 4. withdraw #0
  const txWithdraw = await contract.connect(creator).withdraw(0, { gasLimit: 300000 });
  const rWithdraw = await txWithdraw.wait();

  // 5. createCampaign #1 (goal 10 ETH, duration 60s) + contribute 2 ETH + claimRefund
  await (
    await contract.connect(creator).createCampaign(ethers.utils.parseEther('10'), 60, { gasLimit: 300000 })
  ).wait();
  await (
    await contract.connect(backer).contribute(1, { value: ethers.utils.parseEther('2'), gasLimit: 300000 })
  ).wait();

  await provider.send('evm_increaseTime', [70]);
  await provider.send('evm_mine', []);

  const txRefund = await contract.connect(backer).claimRefund(1, { gasLimit: 300000 });
  const rRefund = await txRefund.wait();

  return {
    bytecodeBytes: compiled.bytecodeBytes,
    deployGas: deployReceipt.gasUsed.toNumber(),
    createGas: rCreate0.gasUsed.toNumber(),
    contrib1Gas: rContrib1.gasUsed.toNumber(),
    contrib2Gas: rContrib2.gasUsed.toNumber(),
    withdrawGas: rWithdraw.gasUsed.toNumber(),
    refundGas: rRefund.gasUsed.toNumber(),
    address: contract.address
  };
}

function formatRow(name, v1Val, v2Val, unit = 'gas') {
  const diff = v2Val - v1Val;
  const pct = ((diff / v1Val) * 100).toFixed(2);
  console.log(
    `${name.padEnd(28)} | ${String(v1Val + ' ' + unit).padEnd(16)} | ${String(v2Val + ' ' + unit).padEnd(16)} | ${diff} (${pct}%)`
  );
}

async function main() {
  console.log('==================================================================================');
  console.log('⛽ LIVE 2-VERSION GAS COMPARISON ON GANACHE');
  console.log('==================================================================================');

  const provider = new ethers.providers.JsonRpcProvider(GANACHE_RPC_URL);
  let accounts;
  try {
    accounts = await provider.listAccounts();
  } catch {
    console.error(`❌ Cannot connect to Ganache at ${GANACHE_RPC_URL}. Please start Ganache GUI first!`);
    process.exit(1);
  }

  const creator = provider.getSigner(accounts[0]);
  const backer = provider.getSigner(accounts[1]);

  console.log('▶ Compiling Version 1 (Unoptimized: require strings, no storage cache, optimizer OFF)...');
  const v1Compiled = compileContract(
    path.join(__dirname, '../contracts/CrowdfundingV1_Unoptimized.sol'),
    'CrowdfundingV1_Unoptimized',
    false
  );

  console.log('▶ Compiling Version 2 (Optimized: Custom Errors, storage cache, optimizer ON runs=200)...');
  const v2Compiled = compileContract(
    path.join(__dirname, '../contracts/Crowdfunding.sol'),
    'Crowdfunding',
    true
  );

  console.log('▶ Running full lifecycle on Ganache for Version 1...');
  const v1 = await runOnGanache(provider, creator, backer, v1Compiled);

  console.log('▶ Running full lifecycle on Ganache for Version 2...');
  const v2 = await runOnGanache(provider, creator, backer, v2Compiled);

  console.log('\n==================================================================================');
  console.log(`V1 Contract (Unoptimized): ${v1.address}`);
  console.log(`V2 Contract (Optimized):   ${v2.address}`);
  console.log('==================================================================================');
  console.log(
    `${'Metric / Function'.padEnd(28)} | ${'V1 (Unoptimized)'.padEnd(16)} | ${'V2 (Optimized)'.padEnd(16)} | Delta (Saved)`
  );
  console.log('-'.repeat(82));
  formatRow('Bytecode Size', v1.bytecodeBytes, v2.bytecodeBytes, 'B');
  formatRow('Deploy Contract', v1.deployGas, v2.deployGas);
  formatRow('createCampaign()', v1.createGas, v2.createGas);
  formatRow('contribute() [1st time]', v1.contrib1Gas, v2.contrib1Gas);
  formatRow('contribute() [2nd time]', v1.contrib2Gas, v2.contrib2Gas);
  formatRow('withdraw()', v1.withdrawGas, v2.withdrawGas);
  formatRow('claimRefund()', v1.refundGas, v2.refundGas);
  console.log('==================================================================================\n');
}

main().catch((err) => {
  console.error('❌ Gas comparison failed:', err);
  process.exit(1);
});
