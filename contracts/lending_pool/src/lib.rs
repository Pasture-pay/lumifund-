#![no_std]

mod math;
pub use math::{
    accrued_interest, max_borrow_amount, repayment_amount, COLLATERAL_FACTOR_BPS, SCALAR,
};

use soroban_sdk::{
    contract, contractimpl, contracttype, log, panic_with_error, token, Address, Env,
};

// ── Storage Key Types ────────────────────────────────────────────────────────

#[contracttype]
#[derive(Clone)]
pub enum DataKey {
    /// USDC token contract address
    UsdcToken,
    /// Livestock NFT contract address
    NftContract,
    /// Admin address
    Admin,
    /// Total USDC deposited by investors (TVL)
    TotalDeposits,
    /// Total lUSDC shares outstanding
    TotalShares,
    /// Investor's lUSDC share balance
    Shares(Address),
    /// Active loan for a given token_id
    Loan(u64),
    /// Whether protocol is paused
    Paused,
}

// ── Data Structures ───────────────────────────────────────────────────────────

/// Represents an active loan secured against a livestock NFT.
#[contracttype]
#[derive(Clone, Debug)]
pub struct Loan {
    /// Farmer who borrowed
    pub farmer: Address,
    /// Principal USDC amount borrowed (7 decimals)
    pub principal: i128,
    /// Ledger timestamp when loan was opened
    pub opened_at: u64,
    /// Loan duration in seconds before liquidation is allowed (default 180 days)
    pub due_in_seconds: u64,
}

// ── Error Codes ───────────────────────────────────────────────────────────────

#[contracttype]
#[derive(Copy, Clone, Debug, PartialEq)]
#[repr(u32)]
pub enum PoolError {
    NotInitialized = 1,
    AlreadyInitialized = 2,
    Unauthorized = 3,
    OverCollateralLimit = 4,
    LoanAlreadyExists = 5,
    LoanNotFound = 6,
    LoanNotYetDue = 7,
    InsufficientLiquidity = 8,
    ZeroAmount = 9,
    Paused = 10,
    MathOverflow = 11,
}

impl soroban_sdk::contracterror::ContractError for PoolError {
    fn into_val(self) -> soroban_sdk::Val {
        soroban_sdk::IntoVal::into_val(&(self as u32), &soroban_sdk::Env::default())
    }
}

// ── NFT Contract Client Interface ────────────────────────────────────────────
// We call into the livestock_nft contract via cross-contract calls.

mod nft_client {
    soroban_sdk::contractimport!(
        file = "../../target/wasm32-unknown-unknown/release/livestock_nft.wasm"
    );
}

// ── Contract ─────────────────────────────────────────────────────────────────

#[contract]
pub struct LendingPool;

#[contractimpl]
impl LendingPool {
    // ── Initialisation ────────────────────────────────────────────────────

    /// Deploy-time initialisation. Sets USDC token and NFT contract addresses.
    pub fn initialize(env: Env, admin: Address, usdc_token: Address, nft_contract: Address) {
        if env.storage().instance().has(&DataKey::Admin) {
            panic_with_error!(&env, PoolError::AlreadyInitialized);
        }
        env.storage().instance().set(&DataKey::Admin, &admin);
        env.storage()
            .instance()
            .set(&DataKey::UsdcToken, &usdc_token);
        env.storage()
            .instance()
            .set(&DataKey::NftContract, &nft_contract);
        env.storage()
            .instance()
            .set(&DataKey::TotalDeposits, &0i128);
        env.storage()
            .instance()
            .set(&DataKey::TotalShares, &0i128);
        env.storage()
            .instance()
            .set(&DataKey::Paused, &false);
        env.storage().instance().extend_ttl(100_000, 100_000);
    }

    // ── Investor Functions ────────────────────────────────────────────────

    /// Investor deposits USDC into the pool and receives lUSDC shares.
    ///
    /// Share price = TotalDeposits / TotalShares (1:1 when pool is empty).
    pub fn deposit(env: Env, investor: Address, amount: i128) -> i128 {
        investor.require_auth();
        Self::assert_not_paused(&env);

        if amount <= 0 {
            panic_with_error!(&env, PoolError::ZeroAmount);
        }

        let usdc = Self::usdc_client(&env);
        // Transfer USDC from investor to this contract
        usdc.transfer(&investor, &env.current_contract_address(), &amount);

        let total_deposits: i128 = env
            .storage()
            .instance()
            .get(&DataKey::TotalDeposits)
            .unwrap_or(0i128);
        let total_shares: i128 = env
            .storage()
            .instance()
            .get(&DataKey::TotalShares)
            .unwrap_or(0i128);

        // Compute shares to mint: if pool empty → 1:1; otherwise proportional
        let shares_to_mint: i128 = if total_shares == 0 || total_deposits == 0 {
            amount
        } else {
            // shares = amount * total_shares / total_deposits
            amount
                .checked_mul(total_shares)
                .and_then(|v| v.checked_div(total_deposits))
                .unwrap_or_else(|| panic_with_error!(&env, PoolError::MathOverflow))
        };

        // Update pool state
        let new_deposits = total_deposits
            .checked_add(amount)
            .unwrap_or_else(|| panic_with_error!(&env, PoolError::MathOverflow));
        let new_shares = total_shares
            .checked_add(shares_to_mint)
            .unwrap_or_else(|| panic_with_error!(&env, PoolError::MathOverflow));

        env.storage()
            .instance()
            .set(&DataKey::TotalDeposits, &new_deposits);
        env.storage()
            .instance()
            .set(&DataKey::TotalShares, &new_shares);

        // Credit investor's share balance
        let prev_shares: i128 = env
            .storage()
            .persistent()
            .get(&DataKey::Shares(investor.clone()))
            .unwrap_or(0i128);
        let new_investor_shares = prev_shares
            .checked_add(shares_to_mint)
            .unwrap_or_else(|| panic_with_error!(&env, PoolError::MathOverflow));
        env.storage()
            .persistent()
            .set(&DataKey::Shares(investor.clone()), &new_investor_shares);
        env.storage()
            .persistent()
            .extend_ttl(&DataKey::Shares(investor.clone()), 500_000, 500_000);
        env.storage().instance().extend_ttl(100_000, 100_000);

        log!(
            &env,
            "Deposit: investor={} amount={} shares_minted={}",
            investor,
            amount,
            shares_to_mint
        );
        shares_to_mint
    }

    /// Investor redeems lUSDC shares for underlying USDC + accrued yield.
    pub fn withdraw(env: Env, investor: Address, shares: i128) -> i128 {
        investor.require_auth();
        Self::assert_not_paused(&env);

        if shares <= 0 {
            panic_with_error!(&env, PoolError::ZeroAmount);
        }

        let total_deposits: i128 = env
            .storage()
            .instance()
            .get(&DataKey::TotalDeposits)
            .unwrap_or(0i128);
        let total_shares: i128 = env
            .storage()
            .instance()
            .get(&DataKey::TotalShares)
            .unwrap_or(0i128);

        if total_shares == 0 {
            panic_with_error!(&env, PoolError::InsufficientLiquidity);
        }

        // usdc_out = shares * total_deposits / total_shares
        let usdc_out = shares
            .checked_mul(total_deposits)
            .and_then(|v| v.checked_div(total_shares))
            .unwrap_or_else(|| panic_with_error!(&env, PoolError::MathOverflow));

        // Debit investor shares
        let prev_shares: i128 = env
            .storage()
            .persistent()
            .get(&DataKey::Shares(investor.clone()))
            .unwrap_or(0i128);
        if prev_shares < shares {
            panic_with_error!(&env, PoolError::InsufficientLiquidity);
        }

        let new_investor_shares = prev_shares
            .checked_sub(shares)
            .unwrap_or_else(|| panic_with_error!(&env, PoolError::MathOverflow));
        env.storage()
            .persistent()
            .set(&DataKey::Shares(investor.clone()), &new_investor_shares);

        // Update pool totals
        let new_deposits = total_deposits
            .checked_sub(usdc_out)
            .unwrap_or_else(|| panic_with_error!(&env, PoolError::MathOverflow));
        let new_shares = total_shares
            .checked_sub(shares)
            .unwrap_or_else(|| panic_with_error!(&env, PoolError::MathOverflow));
        env.storage()
            .instance()
            .set(&DataKey::TotalDeposits, &new_deposits);
        env.storage()
            .instance()
            .set(&DataKey::TotalShares, &new_shares);

        // Send USDC back to investor
        let usdc = Self::usdc_client(&env);
        usdc.transfer(&env.current_contract_address(), &investor, &usdc_out);

        env.storage().instance().extend_ttl(100_000, 100_000);
        log!(
            &env,
            "Withdraw: investor={} shares={} usdc_out={}",
            investor,
            shares,
            usdc_out
        );
        usdc_out
    }

    // ── Farmer / Borrower Functions ───────────────────────────────────────

    /// Farmer uses their Livestock NFT as collateral to borrow USDC.
    ///
    /// Steps:
    /// 1. Farmer transfers the NFT to this contract (requires prior approval).
    /// 2. Checks that `amount` ≤ appraised_value × 60%.
    /// 3. Transfers USDC to the farmer and records the loan.
    pub fn borrow(env: Env, farmer: Address, token_id: u64, amount: i128) {
        farmer.require_auth();
        Self::assert_not_paused(&env);

        if amount <= 0 {
            panic_with_error!(&env, PoolError::ZeroAmount);
        }

        // Cannot open a second loan against the same NFT
        if env
            .storage()
            .persistent()
            .has(&DataKey::Loan(token_id))
        {
            panic_with_error!(&env, PoolError::LoanAlreadyExists);
        }

        // Fetch NFT metadata to validate collateral
        let nft_contract: Address = env
            .storage()
            .instance()
            .get(&DataKey::NftContract)
            .unwrap_or_else(|| panic_with_error!(&env, PoolError::NotInitialized));
        let nft = nft_client::Client::new(&env, &nft_contract);
        let metadata = nft.get_metadata(&token_id);

        // Validate collateral ratio
        let max_borrow = max_borrow_amount(metadata.appraised_value_usdc)
            .unwrap_or_else(|| panic_with_error!(&env, PoolError::MathOverflow));
        if amount > max_borrow {
            panic_with_error!(&env, PoolError::OverCollateralLimit);
        }

        // Verify sufficient liquidity in pool
        let total_deposits: i128 = env
            .storage()
            .instance()
            .get(&DataKey::TotalDeposits)
            .unwrap_or(0i128);
        if amount > total_deposits {
            panic_with_error!(&env, PoolError::InsufficientLiquidity);
        }

        // Transfer NFT from farmer to this contract
        nft.transfer(&farmer, &env.current_contract_address(), &token_id);

        // Reduce pool deposits by the borrowed amount
        let new_deposits = total_deposits
            .checked_sub(amount)
            .unwrap_or_else(|| panic_with_error!(&env, PoolError::MathOverflow));
        env.storage()
            .instance()
            .set(&DataKey::TotalDeposits, &new_deposits);

        // Record the loan
        let loan = Loan {
            farmer: farmer.clone(),
            principal: amount,
            opened_at: env.ledger().timestamp(),
            due_in_seconds: 180 * 24 * 3600, // 180 days
        };
        env.storage()
            .persistent()
            .set(&DataKey::Loan(token_id), &loan);
        env.storage()
            .persistent()
            .extend_ttl(&DataKey::Loan(token_id), 500_000, 500_000);

        // Send USDC to farmer
        let usdc = Self::usdc_client(&env);
        usdc.transfer(&env.current_contract_address(), &farmer, &amount);

        env.storage().instance().extend_ttl(100_000, 100_000);
        log!(
            &env,
            "Borrow: farmer={} token_id={} amount={}",
            farmer,
            token_id,
            amount
        );
    }

    /// Farmer repays principal + accrued interest to retrieve their NFT.
    pub fn repay(env: Env, farmer: Address, token_id: u64) {
        farmer.require_auth();
        Self::assert_not_paused(&env);

        let loan: Loan = env
            .storage()
            .persistent()
            .get(&DataKey::Loan(token_id))
            .unwrap_or_else(|| panic_with_error!(&env, PoolError::LoanNotFound));

        // Verify caller is the original borrower
        if loan.farmer != farmer {
            panic_with_error!(&env, PoolError::Unauthorized);
        }

        let now = env.ledger().timestamp();
        let elapsed = now.saturating_sub(loan.opened_at);

        // Compute total repayment: principal + interest
        let total_due = repayment_amount(loan.principal, elapsed)
            .unwrap_or_else(|| panic_with_error!(&env, PoolError::MathOverflow));

        // Transfer USDC repayment from farmer to pool
        let usdc = Self::usdc_client(&env);
        usdc.transfer(&farmer, &env.current_contract_address(), &total_due);

        // Return the NFT to the farmer
        let nft_contract: Address = env
            .storage()
            .instance()
            .get(&DataKey::NftContract)
            .unwrap_or_else(|| panic_with_error!(&env, PoolError::NotInitialized));
        let nft = nft_client::Client::new(&env, &nft_contract);
        nft.transfer(&env.current_contract_address(), &farmer, &token_id);

        // Add repayment back to pool deposits (principal + interest = yield for investors)
        let total_deposits: i128 = env
            .storage()
            .instance()
            .get(&DataKey::TotalDeposits)
            .unwrap_or(0i128);
        let new_deposits = total_deposits
            .checked_add(total_due)
            .unwrap_or_else(|| panic_with_error!(&env, PoolError::MathOverflow));
        env.storage()
            .instance()
            .set(&DataKey::TotalDeposits, &new_deposits);

        // Remove loan record
        env.storage()
            .persistent()
            .remove(&DataKey::Loan(token_id));

        env.storage().instance().extend_ttl(100_000, 100_000);
        log!(
            &env,
            "Repay: farmer={} token_id={} total_due={}",
            farmer,
            token_id,
            total_due
        );
    }

    /// Liquidate an overdue loan. Seizes the NFT for the protocol.
    ///
    /// Any address may call this after the loan's `due_in_seconds` has elapsed.
    pub fn liquidate(env: Env, token_id: u64) {
        Self::assert_not_paused(&env);

        let loan: Loan = env
            .storage()
            .persistent()
            .get(&DataKey::Loan(token_id))
            .unwrap_or_else(|| panic_with_error!(&env, PoolError::LoanNotFound));

        let now = env.ledger().timestamp();
        let deadline = loan
            .opened_at
            .checked_add(loan.due_in_seconds)
            .unwrap_or(u64::MAX);

        if now < deadline {
            panic_with_error!(&env, PoolError::LoanNotYetDue);
        }

        // Seize the NFT — transfer to admin (protocol treasury) for auction
        let admin: Address = env
            .storage()
            .instance()
            .get(&DataKey::Admin)
            .unwrap_or_else(|| panic_with_error!(&env, PoolError::NotInitialized));
        let nft_contract: Address = env
            .storage()
            .instance()
            .get(&DataKey::NftContract)
            .unwrap_or_else(|| panic_with_error!(&env, PoolError::NotInitialized));
        let nft = nft_client::Client::new(&env, &nft_contract);
        nft.transfer(&env.current_contract_address(), &admin, &token_id);

        // Remove the loan record
        env.storage()
            .persistent()
            .remove(&DataKey::Loan(token_id));

        env.storage().instance().extend_ttl(100_000, 100_000);
        log!(
            &env,
            "Liquidate: token_id={} farmer={} seized by admin={}",
            token_id,
            loan.farmer,
            admin
        );
    }

    // ── Admin Functions ───────────────────────────────────────────────────

    /// Pause the protocol in an emergency.
    pub fn set_paused(env: Env, paused: bool) {
        let admin: Address = env
            .storage()
            .instance()
            .get(&DataKey::Admin)
            .unwrap_or_else(|| panic_with_error!(&env, PoolError::NotInitialized));
        admin.require_auth();
        env.storage().instance().set(&DataKey::Paused, &paused);
    }

    // ── Read-only Queries ─────────────────────────────────────────────────

    /// Returns the current Total Value Locked (USDC, 7 decimals).
    pub fn tvl(env: Env) -> i128 {
        env.storage()
            .instance()
            .get(&DataKey::TotalDeposits)
            .unwrap_or(0i128)
    }

    /// Returns an investor's share balance.
    pub fn shares_of(env: Env, investor: Address) -> i128 {
        env.storage()
            .persistent()
            .get(&DataKey::Shares(investor))
            .unwrap_or(0i128)
    }

    /// Returns the loan details for a given NFT token_id.
    pub fn get_loan(env: Env, token_id: u64) -> Loan {
        env.storage()
            .persistent()
            .get(&DataKey::Loan(token_id))
            .unwrap_or_else(|| panic_with_error!(&env, PoolError::LoanNotFound))
    }

    /// Returns the current USDC value of 1 share (scaled by SCALAR).
    pub fn share_price(env: Env) -> i128 {
        let total_deposits: i128 = env
            .storage()
            .instance()
            .get(&DataKey::TotalDeposits)
            .unwrap_or(0i128);
        let total_shares: i128 = env
            .storage()
            .instance()
            .get(&DataKey::TotalShares)
            .unwrap_or(0i128);
        if total_shares == 0 {
            return SCALAR; // 1:1 when no shares exist
        }
        total_deposits
            .checked_mul(SCALAR)
            .and_then(|v| v.checked_div(total_shares))
            .unwrap_or(SCALAR)
    }

    // ── Internal Helpers ──────────────────────────────────────────────────

    fn usdc_client(env: &Env) -> token::Client {
        let usdc: Address = env
            .storage()
            .instance()
            .get(&DataKey::UsdcToken)
            .unwrap_or_else(|| panic_with_error!(env, PoolError::NotInitialized));
        token::Client::new(env, &usdc)
    }

    fn assert_not_paused(env: &Env) {
        let paused: bool = env
            .storage()
            .instance()
            .get(&DataKey::Paused)
            .unwrap_or(false);
        if paused {
            panic_with_error!(env, PoolError::Paused);
        }
    }
}

mod test;
