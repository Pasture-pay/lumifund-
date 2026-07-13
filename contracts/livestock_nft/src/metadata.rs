use soroban_sdk::{contracttype, String};

/// Health status of the animal, verified by the oracle/vet.
#[contracttype]
#[derive(Clone, Debug, PartialEq)]
pub enum HealthStatus {
    Healthy,
    UnderObservation,
    Quarantined,
}

/// Core metadata stored on-chain for each livestock NFT.
/// The `appraised_value_usdc` is set by the trusted oracle (vet/insurance layer)
/// and represents the animal's value in stroops-equivalent USDC cents (7 decimals).
#[contracttype]
#[derive(Clone, Debug)]
pub struct AnimalMetadata {
    /// e.g. "Angus", "Hereford", "Brahman"
    pub breed: String,
    /// Weight in kilograms
    pub weight_kg: u32,
    /// Appraised value in USDC (7 decimal places, i.e. 1 USDC = 10_000_000)
    pub appraised_value_usdc: i128,
    /// RFID tag identifier from physical world
    pub rfid_tag: String,
    /// Vet-verified health status
    pub health_status: HealthStatus,
    /// Unix timestamp when the animal was minted/verified
    pub minted_at: u64,
}
