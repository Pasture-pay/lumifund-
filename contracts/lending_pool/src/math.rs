/// All amounts use 7 decimal places (Stellar USDC standard).
/// SCALAR = 10_000_000 (1 USDC)
pub const SCALAR: i128 = 10_000_000;

/// Collateral factor: borrowers may borrow up to 60% of appraised value.
/// Stored as basis points (6000 = 60.00%).
pub const COLLATERAL_FACTOR_BPS: i128 = 6_000;
pub const BPS_DENOMINATOR: i128 = 10_000;

/// Annual interest rate: 12% APR, stored as basis points.
pub const ANNUAL_RATE_BPS: i128 = 1_200;

/// Number of seconds in a year (365 days).
pub const SECONDS_PER_YEAR: u64 = 31_536_000;

/// Compute the maximum amount a farmer can borrow against their NFT.
///
/// `max_borrow = appraised_value * COLLATERAL_FACTOR / BPS_DENOMINATOR`
///
/// Returns `None` on overflow.
pub fn max_borrow_amount(appraised_value_usdc: i128) -> Option<i128> {
    appraised_value_usdc
        .checked_mul(COLLATERAL_FACTOR_BPS)?
        .checked_div(BPS_DENOMINATOR)
}

/// Compute simple interest accrued on a loan.
///
/// `interest = principal * annual_rate * elapsed_seconds / (BPS_DENOMINATOR * SECONDS_PER_YEAR)`
///
/// Returns `None` on overflow.
pub fn accrued_interest(principal: i128, elapsed_seconds: u64) -> Option<i128> {
    // principal * ANNUAL_RATE_BPS * elapsed_seconds
    let numerator = principal
        .checked_mul(ANNUAL_RATE_BPS)?
        .checked_mul(elapsed_seconds as i128)?;
    // / (BPS_DENOMINATOR * SECONDS_PER_YEAR)
    let denominator = BPS_DENOMINATOR
        .checked_mul(SECONDS_PER_YEAR as i128)?;
    numerator.checked_div(denominator)
}

/// Compute the total repayment amount (principal + interest).
///
/// Returns `None` on overflow.
pub fn repayment_amount(principal: i128, elapsed_seconds: u64) -> Option<i128> {
    let interest = accrued_interest(principal, elapsed_seconds)?;
    principal.checked_add(interest)
}

// ── Unit Tests ────────────────────────────────────────────────────────────────

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_max_borrow_60_percent() {
        // 500 USDC appraised → max borrow = 300 USDC
        let appraised = 500 * SCALAR;
        let max = max_borrow_amount(appraised).unwrap();
        assert_eq!(max, 300 * SCALAR);
    }

    #[test]
    fn test_accrued_interest_one_year() {
        // 300 USDC borrowed for 1 year at 12% → 36 USDC interest
        let principal = 300 * SCALAR;
        let interest = accrued_interest(principal, SECONDS_PER_YEAR).unwrap();
        assert_eq!(interest, 36 * SCALAR);
    }

    #[test]
    fn test_repayment_one_year() {
        // 300 USDC + 36 USDC = 336 USDC
        let principal = 300 * SCALAR;
        let repayment = repayment_amount(principal, SECONDS_PER_YEAR).unwrap();
        assert_eq!(repayment, 336 * SCALAR);
    }

    #[test]
    fn test_accrued_interest_half_year() {
        // 300 USDC for 6 months → 18 USDC interest
        let principal = 300 * SCALAR;
        let half_year = SECONDS_PER_YEAR / 2;
        let interest = accrued_interest(principal, half_year).unwrap();
        assert_eq!(interest, 18 * SCALAR);
    }
}
