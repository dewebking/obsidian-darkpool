// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {FHE, euint64, ebool, externalEuint64, externalEbool} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaMultiChainConfig} from "@fhevm/solidity/config/ZamaConfig.sol";

interface IERC20 {
    function transferFrom(address from, address to, uint256 amount) external returns (bool);
    function transfer(address to, uint256 amount) external returns (bool);
    function balanceOf(address account) external view returns (uint256);
}

/// @notice ERC-7984 confidential token surface used for optional cUSDC custody.
interface IConfidentialERC20 {
    function confidentialTransferFrom(
        address from,
        address to,
        externalEuint64 encryptedAmount,
        bytes calldata inputProof
    ) external returns (euint64 transferred);

    function confidentialTransfer(address to, externalEuint64 encryptedAmount, bytes calldata inputProof)
        external
        returns (euint64 transferred);

    function confidentialTransfer(address to, euint64 amount) external returns (euint64 transferred);
}

/// @title ObsidianDarkPool
/// @notice Trustless encrypted dark pool and blind OTC clearinghouse.
///         Prices, sizes, sides, vault balances, and fill results stay FHE ciphertexts.
///         Only the entitled trader can decrypt their own handles.
contract ObsidianDarkPool is ZamaMultiChainConfig {
    IERC20 public immutable usdc;
    IConfidentialERC20 public immutable cUsdc;

    uint256 public nextOrderId = 1;
    uint256 public nextDealId = 1;
    uint256 public nextWithdrawId = 1;

    mapping(address => euint64) private _usdcBal;
    mapping(address => euint64) private _assetBal;

    struct Order {
        address trader;
        euint64 price;
        euint64 remaining;
        euint64 locked;
        ebool isBuy;
        bool active;
        bool exists;
    }

    struct BlindDeal {
        address buyer;
        address seller;
        euint64 maxPrice;
        euint64 minPrice;
        euint64 size;
        euint64 lockedUsdc;
        euint64 lockedAsset;
        bool sellerSubmitted;
        bool settled;
        bool exists;
    }

    struct Withdrawal {
        address user;
        euint64 amount;
        bool isUsdc;
        bool finalized;
    }

    mapping(uint256 => Order) private _orders;
    mapping(uint256 => BlindDeal) private _deals;
    mapping(uint256 => Withdrawal) private _withdrawals;

    euint64 private _lastClearingPrice;
    euint64 private _lastFillSize;
    euint64 private _lastOtcClearingPrice;
    ebool private _lastOtcMatched;

    event UsdcDeposited(address indexed trader);
    event AssetCredited(address indexed trader);
    event ConfidentialUsdcDeposited(address indexed trader);
    event WithdrawalRequested(uint256 indexed withdrawId, address indexed trader, bool isUsdc);
    event WithdrawalFinalized(uint256 indexed withdrawId, address indexed trader);
    event OrderSubmitted(uint256 indexed orderId, address indexed trader);
    event OrdersMatched(uint256 indexed buyOrderId, uint256 indexed sellOrderId);
    event OrderCancelled(uint256 indexed orderId, address indexed trader);
    event BlindDealCreated(uint256 indexed dealId, address indexed buyer);
    event BlindDealCountered(uint256 indexed dealId, address indexed seller);
    event BlindDealSettled(uint256 indexed dealId);

    error ZeroAddress();
    error ZeroAmount();
    error AmountOverflow();
    error TransferFailed();
    error UnknownOrder();
    error UnknownDeal();
    error UnknownWithdrawal();
    error NotTrader();
    error OrderInactive();
    error SameTrader();
    error DealClosed();
    error SellerAlreadySet();
    error SellerMissing();
    error AlreadyFinalized();
    error ConfidentialTokenUnset();

    constructor(address usdc_, address cUsdc_) {
        if (usdc_ == address(0)) revert ZeroAddress();
        usdc = IERC20(usdc_);
        cUsdc = IConfidentialERC20(cUsdc_);
    }

    // -------------------------------------------------------------------------
    // Vault
    // -------------------------------------------------------------------------

    /// @notice Public USDC deposit. The ERC-20 amount is visible; the vault handle is not.
    function depositUsdc(uint256 amount) external {
        if (amount == 0) revert ZeroAmount();
        if (amount > type(uint64).max) revert AmountOverflow();
        if (!usdc.transferFrom(msg.sender, address(this), amount)) revert TransferFailed();
        _creditUsdc(msg.sender, FHE.asEuint64(uint64(amount)));
        emit UsdcDeposited(msg.sender);
    }

    /// @notice Optional confidential deposit from cUSDC. Caller must approve this contract as operator.
    function depositConfidentialUsdc(externalEuint64 encryptedAmount, bytes calldata inputProof) external {
        if (address(cUsdc) == address(0)) revert ConfidentialTokenUnset();
        euint64 transferred = cUsdc.confidentialTransferFrom(msg.sender, address(this), encryptedAmount, inputProof);
        _creditUsdc(msg.sender, transferred);
        emit ConfidentialUsdcDeposited(msg.sender);
    }

    /// @notice Testnet inventory faucet. Credits encrypted OBS lots. Amount is public at mint time.
    function creditTestAsset(uint256 amount) external {
        if (amount == 0) revert ZeroAmount();
        if (amount > type(uint64).max) revert AmountOverflow();
        _creditAsset(msg.sender, FHE.asEuint64(uint64(amount)));
        emit AssetCredited(msg.sender);
    }

    /// @notice Request an encrypted USDC withdrawal. Actual paid amount is publicly decrypted later.
    function requestWithdrawUsdc(externalEuint64 encryptedAmount, bytes calldata inputProof)
        external
        returns (uint256 withdrawId)
    {
        euint64 requested = FHE.fromExternal(encryptedAmount, inputProof);
        euint64 bal = _usdcOf(msg.sender);
        euint64 actual = FHE.select(FHE.ge(bal, requested), requested, FHE.asEuint64(0));
        _usdcBal[msg.sender] = FHE.sub(bal, actual);
        _allowUsdc(msg.sender);

        FHE.allowThis(actual);
        FHE.makePubliclyDecryptable(actual);

        withdrawId = nextWithdrawId++;
        _withdrawals[withdrawId] = Withdrawal({user: msg.sender, amount: actual, isUsdc: true, finalized: false});
        emit WithdrawalRequested(withdrawId, msg.sender, true);
    }

    /// @notice Finalize a USDC withdrawal after KMS public decryption.
    function finalizeWithdrawUsdc(uint256 withdrawId, bytes calldata abiEncodedCleartexts, bytes calldata decryptionProof)
        external
    {
        Withdrawal storage w = _withdrawals[withdrawId];
        if (w.user == address(0) || !w.isUsdc) revert UnknownWithdrawal();
        if (w.finalized) revert AlreadyFinalized();

        bytes32[] memory handles = new bytes32[](1);
        handles[0] = FHE.toBytes32(w.amount);
        FHE.checkSignatures(handles, abiEncodedCleartexts, decryptionProof);

        uint64 clearAmount = abi.decode(abiEncodedCleartexts, (uint64));
        w.finalized = true;
        if (clearAmount > 0) {
            if (!usdc.transfer(w.user, clearAmount)) revert TransferFailed();
        }
        emit WithdrawalFinalized(withdrawId, w.user);
    }

    function confidentialUsdcBalance(address trader) external view returns (euint64) {
        return _usdcBal[trader];
    }

    function confidentialAssetBalance(address trader) external view returns (euint64) {
        return _assetBal[trader];
    }

    function withdrawalAmount(uint256 withdrawId) external view returns (euint64) {
        return _withdrawals[withdrawId].amount;
    }

    // -------------------------------------------------------------------------
    // Dark pool
    // -------------------------------------------------------------------------

    /// @notice Seal an encrypted limit order. Side, price, and size never appear in plaintext.
    function submitOrder(
        externalEuint64 encPrice,
        externalEuint64 encSize,
        externalEbool encIsBuy,
        bytes calldata inputProof
    ) external returns (uint256 orderId) {
        euint64 price = FHE.fromExternal(encPrice, inputProof);
        euint64 size = FHE.fromExternal(encSize, inputProof);
        ebool isBuy = FHE.fromExternal(encIsBuy, inputProof);

        euint64 usdcNeed = FHE.mul(price, size);
        euint64 usdcBal = _usdcOf(msg.sender);
        euint64 assetBal = _assetOf(msg.sender);

        ebool buyFunded = FHE.ge(usdcBal, usdcNeed);
        ebool sellFunded = FHE.ge(assetBal, size);
        ebool funded = FHE.select(isBuy, buyFunded, sellFunded);

        euint64 remaining = FHE.select(funded, size, FHE.asEuint64(0));
        euint64 locked = FHE.select(isBuy, FHE.select(funded, usdcNeed, FHE.asEuint64(0)), remaining);

        euint64 usdcDebit = FHE.select(isBuy, locked, FHE.asEuint64(0));
        euint64 assetDebit = FHE.select(isBuy, FHE.asEuint64(0), locked);

        _usdcBal[msg.sender] = FHE.sub(usdcBal, usdcDebit);
        _assetBal[msg.sender] = FHE.sub(assetBal, assetDebit);
        _allowUsdc(msg.sender);
        _allowAsset(msg.sender);

        orderId = nextOrderId++;
        Order storage order = _orders[orderId];
        order.trader = msg.sender;
        order.price = price;
        order.remaining = remaining;
        order.locked = locked;
        order.isBuy = isBuy;
        order.active = true;
        order.exists = true;

        _allowOrder(order, msg.sender);
        emit OrderSubmitted(orderId, msg.sender);
    }

    /// @notice Permissionless FHE match. Fill size is zero unless prices cross and sides oppose.
    function matchOrders(uint256 buyOrderId, uint256 sellOrderId) external {
        Order storage buy = _orders[buyOrderId];
        Order storage sell = _orders[sellOrderId];
        if (!buy.exists || !sell.exists) revert UnknownOrder();
        if (!buy.active || !sell.active) revert OrderInactive();
        if (buy.trader == sell.trader) revert SameTrader();

        ebool crosses = FHE.ge(buy.price, sell.price);
        ebool opposite = FHE.and(buy.isBuy, FHE.not(sell.isBuy));
        ebool canMatch = FHE.and(crosses, opposite);

        euint64 clearingPrice = FHE.div(FHE.add(buy.price, sell.price), 2);
        euint64 rawFill = FHE.min(buy.remaining, sell.remaining);
        euint64 fillSize = FHE.select(canMatch, rawFill, FHE.asEuint64(0));

        euint64 payment = FHE.mul(clearingPrice, fillSize);
        euint64 buyCollateralFreed = FHE.mul(buy.price, fillSize);
        euint64 buyRefund = FHE.sub(buyCollateralFreed, payment);

        buy.remaining = FHE.sub(buy.remaining, fillSize);
        sell.remaining = FHE.sub(sell.remaining, fillSize);
        buy.locked = FHE.sub(buy.locked, buyCollateralFreed);
        sell.locked = FHE.sub(sell.locked, fillSize);

        _creditAsset(buy.trader, fillSize);
        _creditUsdc(sell.trader, payment);
        _creditUsdc(buy.trader, buyRefund);

        _allowOrder(buy, buy.trader);
        _allowOrder(sell, sell.trader);

        _lastClearingPrice = clearingPrice;
        _lastFillSize = fillSize;
        FHE.allowThis(_lastClearingPrice);
        FHE.allowThis(_lastFillSize);
        FHE.allow(_lastClearingPrice, buy.trader);
        FHE.allow(_lastClearingPrice, sell.trader);
        FHE.allow(_lastFillSize, buy.trader);
        FHE.allow(_lastFillSize, sell.trader);

        emit OrdersMatched(buyOrderId, sellOrderId);
    }

    /// @notice Cancel a live order and refund remaining encrypted collateral.
    function cancelOrder(uint256 orderId) external {
        Order storage order = _orders[orderId];
        if (!order.exists) revert UnknownOrder();
        if (order.trader != msg.sender) revert NotTrader();
        if (!order.active) revert OrderInactive();

        euint64 refundUsdc = FHE.select(order.isBuy, order.locked, FHE.asEuint64(0));
        euint64 refundAsset = FHE.select(order.isBuy, FHE.asEuint64(0), order.locked);

        _creditUsdc(msg.sender, refundUsdc);
        _creditAsset(msg.sender, refundAsset);

        order.remaining = FHE.asEuint64(0);
        order.locked = FHE.asEuint64(0);
        order.active = false;
        _allowOrder(order, msg.sender);

        emit OrderCancelled(orderId, msg.sender);
    }

    function orderTrader(uint256 orderId) external view returns (address) {
        return _orders[orderId].trader;
    }

    function orderActive(uint256 orderId) external view returns (bool) {
        return _orders[orderId].active;
    }

    function orderPrice(uint256 orderId) external view returns (euint64) {
        return _orders[orderId].price;
    }

    function orderRemaining(uint256 orderId) external view returns (euint64) {
        return _orders[orderId].remaining;
    }

    function orderIsBuy(uint256 orderId) external view returns (ebool) {
        return _orders[orderId].isBuy;
    }

    function lastClearingPrice() external view returns (euint64) {
        return _lastClearingPrice;
    }

    function lastFillSize() external view returns (euint64) {
        return _lastFillSize;
    }

    // -------------------------------------------------------------------------
    // Blind OTC
    // -------------------------------------------------------------------------

    function createBlindDeal(externalEuint64 encMaxPrice, externalEuint64 encSize, bytes calldata inputProof)
        external
        returns (uint256 dealId)
    {
        euint64 maxPrice = FHE.fromExternal(encMaxPrice, inputProof);
        euint64 size = FHE.fromExternal(encSize, inputProof);
        euint64 need = FHE.mul(maxPrice, size);
        euint64 bal = _usdcOf(msg.sender);
        euint64 locked = FHE.select(FHE.ge(bal, need), need, FHE.asEuint64(0));
        euint64 liveSize = FHE.select(FHE.ge(bal, need), size, FHE.asEuint64(0));

        _usdcBal[msg.sender] = FHE.sub(bal, locked);
        _allowUsdc(msg.sender);

        dealId = nextDealId++;
        BlindDeal storage deal = _deals[dealId];
        deal.buyer = msg.sender;
        deal.maxPrice = maxPrice;
        deal.size = liveSize;
        deal.lockedUsdc = locked;
        deal.exists = true;

        FHE.allowThis(deal.maxPrice);
        FHE.allowThis(deal.size);
        FHE.allowThis(deal.lockedUsdc);
        FHE.allow(deal.maxPrice, msg.sender);
        FHE.allow(deal.size, msg.sender);

        emit BlindDealCreated(dealId, msg.sender);
    }

    function submitCounterOffer(uint256 dealId, externalEuint64 encMinPrice, bytes calldata inputProof) external {
        BlindDeal storage deal = _deals[dealId];
        if (!deal.exists) revert UnknownDeal();
        if (deal.settled) revert DealClosed();
        if (deal.sellerSubmitted) revert SellerAlreadySet();
        if (msg.sender == deal.buyer) revert SameTrader();

        euint64 minPrice = FHE.fromExternal(encMinPrice, inputProof);
        euint64 assetBal = _assetOf(msg.sender);
        euint64 lockedAsset = FHE.select(FHE.ge(assetBal, deal.size), deal.size, FHE.asEuint64(0));

        _assetBal[msg.sender] = FHE.sub(assetBal, lockedAsset);
        _allowAsset(msg.sender);

        deal.seller = msg.sender;
        deal.minPrice = minPrice;
        deal.lockedAsset = lockedAsset;
        deal.sellerSubmitted = true;

        FHE.allowThis(deal.minPrice);
        FHE.allowThis(deal.lockedAsset);
        FHE.allow(deal.minPrice, msg.sender);
        FHE.allow(deal.size, msg.sender);

        emit BlindDealCountered(dealId, msg.sender);
    }

    function settleBlindDeal(uint256 dealId) external {
        BlindDeal storage deal = _deals[dealId];
        if (!deal.exists) revert UnknownDeal();
        if (deal.settled) revert DealClosed();
        if (!deal.sellerSubmitted) revert SellerMissing();

        ebool matched = FHE.and(FHE.ge(deal.maxPrice, deal.minPrice), FHE.gt(deal.lockedAsset, 0));
        euint64 clearing = FHE.div(FHE.add(deal.maxPrice, deal.minPrice), 2);
        euint64 fill = FHE.select(matched, deal.size, FHE.asEuint64(0));
        euint64 payment = FHE.mul(clearing, fill);
        euint64 buyerRefund = FHE.sub(deal.lockedUsdc, payment);

        _creditAsset(deal.buyer, fill);
        _creditUsdc(deal.seller, payment);
        _creditUsdc(deal.buyer, buyerRefund);
        _creditAsset(deal.seller, FHE.sub(deal.lockedAsset, fill));

        deal.settled = true;
        deal.lockedUsdc = FHE.asEuint64(0);
        deal.lockedAsset = FHE.asEuint64(0);

        _lastOtcClearingPrice = FHE.select(matched, clearing, FHE.asEuint64(0));
        _lastOtcMatched = matched;
        FHE.allowThis(_lastOtcClearingPrice);
        FHE.allowThis(_lastOtcMatched);
        FHE.allow(_lastOtcClearingPrice, deal.buyer);
        FHE.allow(_lastOtcClearingPrice, deal.seller);
        FHE.allow(_lastOtcMatched, deal.buyer);
        FHE.allow(_lastOtcMatched, deal.seller);

        emit BlindDealSettled(dealId);
    }

    function dealBuyer(uint256 dealId) external view returns (address) {
        return _deals[dealId].buyer;
    }

    function dealSeller(uint256 dealId) external view returns (address) {
        return _deals[dealId].seller;
    }

    function dealSettled(uint256 dealId) external view returns (bool) {
        return _deals[dealId].settled;
    }

    function dealMaxPrice(uint256 dealId) external view returns (euint64) {
        return _deals[dealId].maxPrice;
    }

    function dealMinPrice(uint256 dealId) external view returns (euint64) {
        return _deals[dealId].minPrice;
    }

    function lastOtcClearingPrice() external view returns (euint64) {
        return _lastOtcClearingPrice;
    }

    function lastOtcMatched() external view returns (ebool) {
        return _lastOtcMatched;
    }

    // -------------------------------------------------------------------------
    // Internal ledger helpers
    // -------------------------------------------------------------------------

    function _usdcOf(address trader) internal returns (euint64) {
        euint64 bal = _usdcBal[trader];
        if (!FHE.isInitialized(bal)) {
            bal = FHE.asEuint64(0);
            _usdcBal[trader] = bal;
            FHE.allowThis(bal);
        }
        return bal;
    }

    function _assetOf(address trader) internal returns (euint64) {
        euint64 bal = _assetBal[trader];
        if (!FHE.isInitialized(bal)) {
            bal = FHE.asEuint64(0);
            _assetBal[trader] = bal;
            FHE.allowThis(bal);
        }
        return bal;
    }

    function _creditUsdc(address trader, euint64 amount) internal {
        _usdcBal[trader] = FHE.add(_usdcOf(trader), amount);
        _allowUsdc(trader);
    }

    function _creditAsset(address trader, euint64 amount) internal {
        _assetBal[trader] = FHE.add(_assetOf(trader), amount);
        _allowAsset(trader);
    }

    function _allowUsdc(address trader) internal {
        FHE.allowThis(_usdcBal[trader]);
        FHE.allow(_usdcBal[trader], trader);
    }

    function _allowAsset(address trader) internal {
        FHE.allowThis(_assetBal[trader]);
        FHE.allow(_assetBal[trader], trader);
    }

    function _allowOrder(Order storage order, address trader) internal {
        FHE.allowThis(order.price);
        FHE.allowThis(order.remaining);
        FHE.allowThis(order.locked);
        FHE.allowThis(order.isBuy);
        FHE.allow(order.price, trader);
        FHE.allow(order.remaining, trader);
        FHE.allow(order.locked, trader);
        FHE.allow(order.isBuy, trader);
    }
}
