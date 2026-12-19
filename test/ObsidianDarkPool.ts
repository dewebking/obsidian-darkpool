import { expect } from "chai";
import { network } from "hardhat";

const { ethers, fhevm } = await network.create();

describe("ObsidianDarkPool", function () {
  async function deployFixture() {
    const [deployer, alice, bob, carol] = await ethers.getSigners();
    const usdc = await ethers.deployContract("MockUSDC");
    const usdcAddress = await usdc.getAddress();
    const pool = await ethers.deployContract("ObsidianDarkPool", [usdcAddress, ethers.ZeroAddress]);
    const poolAddress = await pool.getAddress();

    for (const trader of [alice, bob, carol]) {
      await (await usdc.mint(trader.address, 10_000_000_000n)).wait();
      await (await usdc.connect(trader).approve(poolAddress, 10_000_000_000n)).wait();
    }

    return { deployer, alice, bob, carol, usdc, usdcAddress, pool, poolAddress };
  }

  async function encryptOrder(
    poolAddress: string,
    userAddress: string,
    price: bigint,
    size: bigint,
    isBuy: boolean,
  ) {
    return fhevm.client.encryptValues({
      values: [
        { type: "euint64", value: price },
        { type: "euint64", value: size },
        { type: "ebool", value: isBuy },
      ],
      contractAddress: poolAddress,
      userAddress,
    });
  }

  async function encryptUint(poolAddress: string, userAddress: string, value: bigint) {
    return fhevm.helpers.encryptUint64({ value, contractAddress: poolAddress, userAddress });
  }

  async function decrypt64(handle: string, poolAddress: string, userAddress: string) {
    return fhevm.helpers.decryptUint64({
      euint64: handle,
      contractAddress: poolAddress,
      userAddress,
    });
  }

  async function fundTrader(
    pool: Awaited<ReturnType<typeof deployFixture>>["pool"],
    trader: { address: string },
    usdcAmount: bigint,
    assetAmount: bigint,
  ) {
    const signer = await ethers.getSigner(trader.address);
    if (usdcAmount > 0n) {
      await (await pool.connect(signer).depositUsdc(usdcAmount)).wait();
    }
    if (assetAmount > 0n) {
      await (await pool.connect(signer).creditTestAsset(assetAmount)).wait();
    }
  }

  it("credits encrypted vault balances on public USDC deposit and lets only the owner decrypt", async function () {
    const { alice, bob, pool, poolAddress } = await deployFixture();

    await (await pool.connect(alice).depositUsdc(250_000_000n)).wait();

    const handle = await pool.confidentialUsdcBalance(alice.address);
    expect(handle).to.not.equal(ethers.ZeroHash);

    const clear = await decrypt64(handle, poolAddress, alice.address);
    expect(clear).to.equal(250_000_000n);

    let denied = false;
    try {
      await decrypt64(handle, poolAddress, bob.address);
    } catch {
      denied = true;
    }
    expect(denied).to.equal(true);
  });

  it("withdraws USDC through encrypted request + public decryption finalize", async function () {
    const { alice, pool, poolAddress, usdc } = await deployFixture();
    await (await pool.connect(alice).depositUsdc(100_000_000n)).wait();

    const enc = await encryptUint(poolAddress, alice.address, 40_000_000n);
    const tx = await pool.connect(alice).requestWithdrawUsdc(enc.externalEuint64, enc.inputProof);
    await tx.wait();

    const withdrawId = 1n;
    const amountHandle = await pool.withdrawalAmount(withdrawId);
    const { checkSignaturesArgs } = await fhevm.helpers.decryptPublicUint64WithSignatures({
      euint64: amountHandle,
    });

    const before = await usdc.balanceOf(alice.address);
    await (
      await pool.finalizeWithdrawUsdc(
        withdrawId,
        checkSignaturesArgs.abiEncodedCleartexts,
        checkSignaturesArgs.decryptionProof,
      )
    ).wait();
    const after = await usdc.balanceOf(alice.address);
    expect(after - before).to.equal(40_000_000n);

    const remaining = await decrypt64(await pool.confidentialUsdcBalance(alice.address), poolAddress, alice.address);
    expect(remaining).to.equal(60_000_000n);
  });

  it("matches crossing orders at the encrypted midpoint and updates confidential balances", async function () {
    const { alice, bob, pool, poolAddress } = await deployFixture();
    await fundTrader(pool, alice, 2_000_000_000n, 0n);
    await fundTrader(pool, bob, 0n, 50n);

    const buy = await encryptOrder(poolAddress, alice.address, 100n, 10n, true);
    await (await pool.connect(alice).submitOrder(buy.encryptedValues[0], buy.encryptedValues[1], buy.encryptedValues[2], buy.inputProof)).wait();

    const sell = await encryptOrder(poolAddress, bob.address, 90n, 10n, false);
    await (await pool.connect(bob).submitOrder(sell.encryptedValues[0], sell.encryptedValues[1], sell.encryptedValues[2], sell.inputProof)).wait();

    await (await pool.connect(alice).matchOrders(1, 2)).wait();

    const fill = await decrypt64(await pool.lastFillSize(), poolAddress, alice.address);
    const px = await decrypt64(await pool.lastClearingPrice(), poolAddress, alice.address);
    expect(fill).to.equal(10n);
    expect(px).to.equal(95n);

    expect(await decrypt64(await pool.orderRemaining(1), poolAddress, alice.address)).to.equal(0n);
    expect(await decrypt64(await pool.orderRemaining(2), poolAddress, bob.address)).to.equal(0n);

    // Alice locked 100*10=1000, paid 95*10=950, refund 50. Started 2e9.
    expect(await decrypt64(await pool.confidentialUsdcBalance(alice.address), poolAddress, alice.address)).to.equal(
      2_000_000_000n - 1000n + 50n,
    );
    expect(await decrypt64(await pool.confidentialAssetBalance(alice.address), poolAddress, alice.address)).to.equal(10n);
    expect(await decrypt64(await pool.confidentialUsdcBalance(bob.address), poolAddress, bob.address)).to.equal(950n);
    expect(await decrypt64(await pool.confidentialAssetBalance(bob.address), poolAddress, bob.address)).to.equal(40n);
  });

  it("records a zero fill when prices do not cross, without leaking through public state", async function () {
    const { alice, bob, pool, poolAddress } = await deployFixture();
    await fundTrader(pool, alice, 10_000n, 0n);
    await fundTrader(pool, bob, 0n, 20n);

    const buy = await encryptOrder(poolAddress, alice.address, 90n, 5n, true);
    await (await pool.connect(alice).submitOrder(buy.encryptedValues[0], buy.encryptedValues[1], buy.encryptedValues[2], buy.inputProof)).wait();
    const sell = await encryptOrder(poolAddress, bob.address, 100n, 5n, false);
    await (await pool.connect(bob).submitOrder(sell.encryptedValues[0], sell.encryptedValues[1], sell.encryptedValues[2], sell.inputProof)).wait();

    await (await pool.matchOrders(1, 2)).wait();

    expect(await decrypt64(await pool.lastFillSize(), poolAddress, alice.address)).to.equal(0n);
    expect(await decrypt64(await pool.orderRemaining(1), poolAddress, alice.address)).to.equal(5n);
    expect(await decrypt64(await pool.orderRemaining(2), poolAddress, bob.address)).to.equal(5n);
    expect(await pool.orderActive(1)).to.equal(true);
    expect(await pool.orderActive(2)).to.equal(true);
  });

  it("partially fills the overlapping encrypted size", async function () {
    const { alice, bob, pool, poolAddress } = await deployFixture();
    await fundTrader(pool, alice, 50_000n, 0n);
    await fundTrader(pool, bob, 0n, 20n);

    const buy = await encryptOrder(poolAddress, alice.address, 120n, 10n, true);
    await (await pool.connect(alice).submitOrder(buy.encryptedValues[0], buy.encryptedValues[1], buy.encryptedValues[2], buy.inputProof)).wait();
    const sell = await encryptOrder(poolAddress, bob.address, 100n, 4n, false);
    await (await pool.connect(bob).submitOrder(sell.encryptedValues[0], sell.encryptedValues[1], sell.encryptedValues[2], sell.inputProof)).wait();

    await (await pool.matchOrders(1, 2)).wait();

    expect(await decrypt64(await pool.lastFillSize(), poolAddress, bob.address)).to.equal(4n);
    expect(await decrypt64(await pool.lastClearingPrice(), poolAddress, bob.address)).to.equal(110n);
    expect(await decrypt64(await pool.orderRemaining(1), poolAddress, alice.address)).to.equal(6n);
    expect(await decrypt64(await pool.orderRemaining(2), poolAddress, bob.address)).to.equal(0n);
    expect(await decrypt64(await pool.confidentialAssetBalance(alice.address), poolAddress, alice.address)).to.equal(4n);
    expect(await decrypt64(await pool.confidentialUsdcBalance(bob.address), poolAddress, bob.address)).to.equal(440n);
  });

  it("cancels an order and refunds remaining encrypted collateral", async function () {
    const { alice, pool, poolAddress } = await deployFixture();
    await fundTrader(pool, alice, 10_000n, 0n);

    const buy = await encryptOrder(poolAddress, alice.address, 50n, 8n, true);
    await (await pool.connect(alice).submitOrder(buy.encryptedValues[0], buy.encryptedValues[1], buy.encryptedValues[2], buy.inputProof)).wait();

    expect(await decrypt64(await pool.confidentialUsdcBalance(alice.address), poolAddress, alice.address)).to.equal(10_000n - 400n);

    await (await pool.connect(alice).cancelOrder(1)).wait();
    expect(await pool.orderActive(1)).to.equal(false);
    expect(await decrypt64(await pool.confidentialUsdcBalance(alice.address), poolAddress, alice.address)).to.equal(10_000n);
  });

  it("rejects cancellation from a non-owner", async function () {
    const { alice, bob, pool, poolAddress } = await deployFixture();
    await fundTrader(pool, alice, 10_000n, 0n);
    const buy = await encryptOrder(poolAddress, alice.address, 50n, 2n, true);
    await (await pool.connect(alice).submitOrder(buy.encryptedValues[0], buy.encryptedValues[1], buy.encryptedValues[2], buy.inputProof)).wait();

    await expect(pool.connect(bob).cancelOrder(1)).to.be.revertedWithCustomError(pool, "NotTrader");
  });

  it("settles a blind OTC deal at the encrypted midpoint when prices cross", async function () {
    const { alice, bob, pool, poolAddress } = await deployFixture();
    await fundTrader(pool, alice, 20_000n, 0n);
    await fundTrader(pool, bob, 0n, 12n);

    const create = await fhevm.client.encryptValues({
      values: [
        { type: "euint64", value: 110n },
        { type: "euint64", value: 6n },
      ],
      contractAddress: poolAddress,
      userAddress: alice.address,
    });
    await (await pool.connect(alice).createBlindDeal(create.encryptedValues[0], create.encryptedValues[1], create.inputProof)).wait();

    const counter = await encryptUint(poolAddress, bob.address, 90n);
    await (await pool.connect(bob).submitCounterOffer(1, counter.externalEuint64, counter.inputProof)).wait();
    await (await pool.settleBlindDeal(1)).wait();

    expect(await pool.dealSettled(1)).to.equal(true);
    expect(await decrypt64(await pool.lastOtcClearingPrice(), poolAddress, alice.address)).to.equal(100n);
    expect(
      await fhevm.helpers.decryptBool({
        ebool: await pool.lastOtcMatched(),
        contractAddress: poolAddress,
        userAddress: alice.address,
      }),
    ).to.equal(true);

    expect(await decrypt64(await pool.confidentialAssetBalance(alice.address), poolAddress, alice.address)).to.equal(6n);
    expect(await decrypt64(await pool.confidentialUsdcBalance(bob.address), poolAddress, bob.address)).to.equal(600n);
    // Alice locked 110*6=660, paid 600, refund 60. Started 20_000.
    expect(await decrypt64(await pool.confidentialUsdcBalance(alice.address), poolAddress, alice.address)).to.equal(20_000n - 660n + 60n);
  });

  it("returns OTC collateral with a zero clearing price when walk-away prices do not cross", async function () {
    const { alice, bob, pool, poolAddress } = await deployFixture();
    await fundTrader(pool, alice, 20_000n, 0n);
    await fundTrader(pool, bob, 0n, 12n);

    const create = await fhevm.client.encryptValues({
      values: [
        { type: "euint64", value: 80n },
        { type: "euint64", value: 5n },
      ],
      contractAddress: poolAddress,
      userAddress: alice.address,
    });
    await (await pool.connect(alice).createBlindDeal(create.encryptedValues[0], create.encryptedValues[1], create.inputProof)).wait();

    const counter = await encryptUint(poolAddress, bob.address, 95n);
    await (await pool.connect(bob).submitCounterOffer(1, counter.externalEuint64, counter.inputProof)).wait();
    await (await pool.settleBlindDeal(1)).wait();

    expect(
      await fhevm.helpers.decryptBool({
        ebool: await pool.lastOtcMatched(),
        contractAddress: poolAddress,
        userAddress: bob.address,
      }),
    ).to.equal(false);
    expect(await decrypt64(await pool.lastOtcClearingPrice(), poolAddress, alice.address)).to.equal(0n);
    expect(await decrypt64(await pool.confidentialUsdcBalance(alice.address), poolAddress, alice.address)).to.equal(20_000n);
    expect(await decrypt64(await pool.confidentialAssetBalance(bob.address), poolAddress, bob.address)).to.equal(12n);
    expect(await decrypt64(await pool.confidentialAssetBalance(alice.address), poolAddress, alice.address)).to.equal(0n);
  });

  it("does not let a stranger decrypt another trader's order price", async function () {
    const { alice, carol, pool, poolAddress } = await deployFixture();
    await fundTrader(pool, alice, 10_000n, 0n);
    const buy = await encryptOrder(poolAddress, alice.address, 77n, 3n, true);
    await (await pool.connect(alice).submitOrder(buy.encryptedValues[0], buy.encryptedValues[1], buy.encryptedValues[2], buy.inputProof)).wait();

    const own = await decrypt64(await pool.orderPrice(1), poolAddress, alice.address);
    expect(own).to.equal(77n);

    let denied = false;
    try {
      await decrypt64(await pool.orderPrice(1), poolAddress, carol.address);
    } catch {
      denied = true;
    }
    expect(denied).to.equal(true);
  });
});
