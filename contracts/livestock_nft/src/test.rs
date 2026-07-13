#![cfg(test)]

use super::*;
use soroban_sdk::{
    testutils::{Address as _, Ledger},
    Address, Env, String,
};

fn create_env() -> (Env, LivestockNFTClient<'static>) {
    let env = Env::default();
    env.mock_all_auths();
    let contract_id = env.register_contract(None, LivestockNFT);
    let client = LivestockNFTClient::new(&env, &contract_id);
    (env, client)
}

fn sample_metadata(env: &Env) -> AnimalMetadata {
    AnimalMetadata {
        breed: String::from_str(env, "Angus"),
        weight_kg: 450,
        appraised_value_usdc: 500_0000000i128, // 500 USDC (7 decimals)
        rfid_tag: String::from_str(env, "RFID-TX-2025-001"),
        health_status: HealthStatus::Healthy,
        minted_at: 1_700_000_000u64,
    }
}

// ── Test: Happy path — mint, transfer, query ─────────────────────────────────

#[test]
fn test_mint_and_query() {
    let (env, client) = create_env();
    let admin = Address::generate(&env);
    let oracle = Address::generate(&env);
    let farmer = Address::generate(&env);

    client.initialize(&admin, &oracle);

    let metadata = sample_metadata(&env);
    let token_id = client.mint(&farmer, &metadata);

    assert_eq!(token_id, 0u64);
    assert_eq!(client.owner_of(&token_id), farmer);
    assert_eq!(client.total_supply(), 1u64);

    let stored = client.get_metadata(&token_id);
    assert_eq!(stored.weight_kg, 450);
    assert_eq!(stored.appraised_value_usdc, 500_0000000i128);
}

// ── Test: Multiple mints increment counter ───────────────────────────────────

#[test]
fn test_multiple_mints() {
    let (env, client) = create_env();
    let admin = Address::generate(&env);
    let oracle = Address::generate(&env);
    let farmer = Address::generate(&env);

    client.initialize(&admin, &oracle);

    let meta = sample_metadata(&env);
    let id0 = client.mint(&farmer, &meta);
    let id1 = client.mint(&farmer, &meta);
    let id2 = client.mint(&farmer, &meta);

    assert_eq!(id0, 0u64);
    assert_eq!(id1, 1u64);
    assert_eq!(id2, 2u64);
    assert_eq!(client.total_supply(), 3u64);

    let tokens = client.tokens_of(&farmer);
    assert_eq!(tokens.len(), 3);
}

// ── Test: Transfer ownership ─────────────────────────────────────────────────

#[test]
fn test_transfer() {
    let (env, client) = create_env();
    let admin = Address::generate(&env);
    let oracle = Address::generate(&env);
    let farmer = Address::generate(&env);
    let lending_pool = Address::generate(&env);

    client.initialize(&admin, &oracle);
    let token_id = client.mint(&farmer, &sample_metadata(&env));

    // Simulate depositing NFT into lending pool (transfer to pool)
    client.transfer(&farmer, &lending_pool, &token_id);

    assert_eq!(client.owner_of(&token_id), lending_pool);
    assert_eq!(client.tokens_of(&farmer).len(), 0);
    assert_eq!(client.tokens_of(&lending_pool).len(), 1);
}

// ── Test: Cannot initialize twice ────────────────────────────────────────────

#[test]
#[should_panic]
fn test_double_initialize_panics() {
    let (env, client) = create_env();
    let admin = Address::generate(&env);
    let oracle = Address::generate(&env);

    client.initialize(&admin, &oracle);
    client.initialize(&admin, &oracle); // Must panic
}

// ── Test: Transfer by non-owner panics ───────────────────────────────────────

#[test]
#[should_panic]
fn test_transfer_not_owner_panics() {
    let (env, client) = create_env();
    let admin = Address::generate(&env);
    let oracle = Address::generate(&env);
    let farmer = Address::generate(&env);
    let attacker = Address::generate(&env);

    client.initialize(&admin, &oracle);
    let token_id = client.mint(&farmer, &sample_metadata(&env));

    // attacker tries to transfer farmer's NFT
    client.transfer(&attacker, &admin, &token_id);
}

// ── Test: Invalid appraised value panics ─────────────────────────────────────

#[test]
#[should_panic]
fn test_invalid_appraised_value_panics() {
    let (env, client) = create_env();
    let admin = Address::generate(&env);
    let oracle = Address::generate(&env);
    let farmer = Address::generate(&env);

    client.initialize(&admin, &oracle);

    let mut bad_meta = sample_metadata(&env);
    bad_meta.appraised_value_usdc = 0; // Invalid

    client.mint(&farmer, &bad_meta);
}
