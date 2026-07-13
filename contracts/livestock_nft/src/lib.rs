#![no_std]

mod metadata;
pub use metadata::{AnimalMetadata, HealthStatus};

use soroban_sdk::{
    contract, contractimpl, contracttype, log, panic_with_error, symbol_short, Address, Env,
    String,
};

// ── Storage Key Types ────────────────────────────────────────────────────────

#[contracttype]
#[derive(Clone)]
pub enum DataKey {
    /// Admin / deployer address
    Admin,
    /// Trusted oracle address (vet/insurance backend)
    Oracle,
    /// Metadata for a given token_id
    Metadata(u64),
    /// Current owner of a given token_id
    Owner(u64),
    /// All token_ids owned by an address (list stored as a Vec<u64>)
    OwnedTokens(Address),
    /// Next token_id counter
    Counter,
}

// ── Error Codes ──────────────────────────────────────────────────────────────

#[contracttype]
#[derive(Copy, Clone, Debug, PartialEq)]
#[repr(u32)]
pub enum NFTError {
    NotInitialized = 1,
    AlreadyInitialized = 2,
    Unauthorized = 3,
    TokenNotFound = 4,
    NotOwner = 5,
    InvalidMetadata = 6,
}

impl soroban_sdk::contracterror::ContractError for NFTError {
    fn into_val(self) -> soroban_sdk::Val {
        soroban_sdk::IntoVal::into_val(&(self as u32), &soroban_sdk::Env::default())
    }
}

// ── Contract ─────────────────────────────────────────────────────────────────

#[contract]
pub struct LivestockNFT;

#[contractimpl]
impl LivestockNFT {
    // ── Admin / Init ──────────────────────────────────────────────────────

    /// Deploy-time initialisation. Can only be called once.
    pub fn initialize(env: Env, admin: Address, oracle_address: Address) {
        if env.storage().instance().has(&DataKey::Admin) {
            panic_with_error!(&env, NFTError::AlreadyInitialized);
        }
        env.storage()
            .instance()
            .set(&DataKey::Admin, &admin);
        env.storage()
            .instance()
            .set(&DataKey::Oracle, &oracle_address);
        env.storage().instance().set(&DataKey::Counter, &0u64);
        env.storage().instance().extend_ttl(100_000, 100_000);
    }

    // ── Core NFT Functions ────────────────────────────────────────────────

    /// Mint a new livestock NFT. **Only callable by the trusted oracle address**.
    /// Returns the newly assigned `token_id`.
    pub fn mint(env: Env, farmer: Address, metadata: AnimalMetadata) -> u64 {
        // Only the oracle may mint
        let oracle: Address = env
            .storage()
            .instance()
            .get(&DataKey::Oracle)
            .unwrap_or_else(|| panic_with_error!(&env, NFTError::NotInitialized));
        oracle.require_auth();

        // Validate metadata
        if metadata.appraised_value_usdc <= 0 {
            panic_with_error!(&env, NFTError::InvalidMetadata);
        }

        // Assign token_id
        let token_id: u64 = env
            .storage()
            .instance()
            .get(&DataKey::Counter)
            .unwrap_or(0u64);
        let next_id = token_id
            .checked_add(1)
            .unwrap_or_else(|| panic_with_error!(&env, NFTError::InvalidMetadata));

        // Persist metadata and ownership
        env.storage()
            .persistent()
            .set(&DataKey::Metadata(token_id), &metadata);
        env.storage()
            .persistent()
            .set(&DataKey::Owner(token_id), &farmer);

        // Update owner's token list
        let mut owned: soroban_sdk::Vec<u64> = env
            .storage()
            .persistent()
            .get(&DataKey::OwnedTokens(farmer.clone()))
            .unwrap_or_else(|| soroban_sdk::Vec::new(&env));
        owned.push_back(token_id);
        env.storage()
            .persistent()
            .set(&DataKey::OwnedTokens(farmer.clone()), &owned);

        // Bump TTL on persistent entries
        env.storage()
            .persistent()
            .extend_ttl(&DataKey::Metadata(token_id), 500_000, 500_000);
        env.storage()
            .persistent()
            .extend_ttl(&DataKey::Owner(token_id), 500_000, 500_000);

        // Advance counter
        env.storage()
            .instance()
            .set(&DataKey::Counter, &next_id);
        env.storage().instance().extend_ttl(100_000, 100_000);

        log!(&env, "Minted NFT token_id={} for farmer={}", token_id, farmer);
        token_id
    }

    /// Transfer an NFT from `from` to `to`. Requires auth from `from`.
    pub fn transfer(env: Env, from: Address, to: Address, token_id: u64) {
        from.require_auth();

        let owner: Address = env
            .storage()
            .persistent()
            .get(&DataKey::Owner(token_id))
            .unwrap_or_else(|| panic_with_error!(&env, NFTError::TokenNotFound));

        if owner != from {
            panic_with_error!(&env, NFTError::NotOwner);
        }

        // Update owner record
        env.storage()
            .persistent()
            .set(&DataKey::Owner(token_id), &to);
        env.storage()
            .persistent()
            .extend_ttl(&DataKey::Owner(token_id), 500_000, 500_000);

        // Remove from sender's list
        Self::remove_from_owned(&env, &from, token_id);

        // Add to recipient's list
        let mut to_owned: soroban_sdk::Vec<u64> = env
            .storage()
            .persistent()
            .get(&DataKey::OwnedTokens(to.clone()))
            .unwrap_or_else(|| soroban_sdk::Vec::new(&env));
        to_owned.push_back(token_id);
        env.storage()
            .persistent()
            .set(&DataKey::OwnedTokens(to.clone()), &to_owned);

        log!(&env, "Transferred token_id={} from={} to={}", token_id, from, to);
    }

    // ── Read-only Queries ─────────────────────────────────────────────────

    /// Returns the current owner of a token.
    pub fn owner_of(env: Env, token_id: u64) -> Address {
        env.storage()
            .persistent()
            .get(&DataKey::Owner(token_id))
            .unwrap_or_else(|| panic_with_error!(&env, NFTError::TokenNotFound))
    }

    /// Returns the full metadata for a token.
    pub fn get_metadata(env: Env, token_id: u64) -> AnimalMetadata {
        env.storage()
            .persistent()
            .get(&DataKey::Metadata(token_id))
            .unwrap_or_else(|| panic_with_error!(&env, NFTError::TokenNotFound))
    }

    /// Returns all token IDs owned by `owner`.
    pub fn tokens_of(env: Env, owner: Address) -> soroban_sdk::Vec<u64> {
        env.storage()
            .persistent()
            .get(&DataKey::OwnedTokens(owner))
            .unwrap_or_else(|| soroban_sdk::Vec::new(&env))
    }

    /// Returns the total number of minted NFTs.
    pub fn total_supply(env: Env) -> u64 {
        env.storage()
            .instance()
            .get(&DataKey::Counter)
            .unwrap_or(0u64)
    }

    /// Returns the oracle address.
    pub fn get_oracle(env: Env) -> Address {
        env.storage()
            .instance()
            .get(&DataKey::Oracle)
            .unwrap_or_else(|| panic_with_error!(&env, NFTError::NotInitialized))
    }

    // ── Internal Helpers ──────────────────────────────────────────────────

    fn remove_from_owned(env: &Env, owner: &Address, token_id: u64) {
        let mut owned: soroban_sdk::Vec<u64> = env
            .storage()
            .persistent()
            .get(&DataKey::OwnedTokens(owner.clone()))
            .unwrap_or_else(|| soroban_sdk::Vec::new(env));

        // Find and remove the token_id
        let mut new_owned: soroban_sdk::Vec<u64> = soroban_sdk::Vec::new(env);
        for i in 0..owned.len() {
            let id = owned.get(i).unwrap();
            if id != token_id {
                new_owned.push_back(id);
            }
        }
        env.storage()
            .persistent()
            .set(&DataKey::OwnedTokens(owner.clone()), &new_owned);
        env.storage()
            .persistent()
            .extend_ttl(&DataKey::OwnedTokens(owner.clone()), 500_000, 500_000);
    }
}

mod test;
